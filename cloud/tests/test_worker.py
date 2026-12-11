import threading
import time

from splatia_cloud.adapters.sqlite_repositories import (
    SqliteDatabase,
    SqliteJobRepository,
    SqliteProjectRepository,
)
from splatia_cloud.application.worker import JobWorker
from splatia_cloud.domain.models import Job, JobStatus, Project
from tests.conftest import Env


def _repos(tmp_path):  # type: ignore[no-untyped-def]
    db = SqliteDatabase(tmp_path / "w.db")
    projects, jobs = SqliteProjectRepository(db), SqliteJobRepository(db)
    for pid in ("p1", "p2"):
        projects.add(Project(id=pid, name=pid))
    return jobs


def test_claim_next_returns_oldest_queued_first(tmp_path) -> None:  # type: ignore[no-untyped-def]
    jobs = _repos(tmp_path)
    jobs.save(Job(id="a", project_id="p1"))
    jobs.save(Job(id="b", project_id="p2"))
    first = jobs.claim_next()
    assert first is not None
    assert (first.id, first.status) == ("a", JobStatus.RUNNING)
    second = jobs.claim_next()
    assert second is not None
    assert second.id == "b"
    assert jobs.claim_next() is None


def test_claim_next_persists_running_status(tmp_path) -> None:  # type: ignore[no-untyped-def]
    jobs = _repos(tmp_path)
    jobs.save(Job(id="a", project_id="p1"))
    jobs.claim_next()
    latest = jobs.get_latest_for_project("p1")
    assert latest is not None
    assert latest.status is JobStatus.RUNNING


def test_requeue_running_only_touches_running_jobs(tmp_path) -> None:  # type: ignore[no-untyped-def]
    jobs = _repos(tmp_path)
    jobs.save(Job(id="a", project_id="p1").start().with_progress(0.7))
    jobs.save(Job(id="b", project_id="p2").start().succeed())
    assert jobs.requeue_running() == 1
    requeued = jobs.get_latest_for_project("p1")
    assert requeued is not None
    assert (requeued.status, requeued.progress) == (JobStatus.QUEUED, 0.0)
    done = jobs.get_latest_for_project("p2")
    assert done is not None
    assert done.status is JobStatus.SUCCEEDED


def _queue_job(env: Env) -> str:
    project = env.projects.create("P")[0]
    for i in range(3):
        env.projects.add_photo(project.id, f"{i}.jpg", b"x")
    env.reconstruction.request(project.id)
    return project.id


def test_process_next_is_idle_without_jobs(env: Env) -> None:
    assert env.reconstruction.process_next() is None


def test_process_next_runs_queued_job(env: Env) -> None:
    project_id = _queue_job(env)
    job = env.reconstruction.process_next()
    assert job is not None
    assert job.status is JobStatus.SUCCEEDED
    assert env.projects.model_available(project_id)
    assert env.reconstruction.process_next() is None


def test_recover_interrupted_replays_the_job(env: Env) -> None:
    project_id = _queue_job(env)
    # Simulate a crash mid-job: the job was claimed (running) but never finished.
    assert env.reconstruction._jobs.claim_next() is not None  # noqa: SLF001
    assert env.reconstruction.recover_interrupted() == 1
    assert env.reconstruction.latest(project_id).status is JobStatus.QUEUED
    assert env.reconstruction.process_next() is not None
    assert env.pipeline.calls == 1


def test_worker_run_once_reports_activity(env: Env) -> None:
    worker = JobWorker(env.reconstruction)
    assert worker.run_once() is False
    _queue_job(env)
    assert worker.run_once() is True
    assert worker.run_once() is False


class _ExplodingProcessor:
    def process_next(self) -> object | None:
        raise RuntimeError("database is locked")


def test_worker_survives_processor_errors() -> None:
    assert JobWorker(_ExplodingProcessor()).run_once() is False


def test_worker_thread_processes_jobs_then_stops(env: Env) -> None:
    project_id = _queue_job(env)
    worker = JobWorker(env.reconstruction, poll_interval=0.01)
    worker.start()
    try:
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            if env.reconstruction.latest(project_id).status is JobStatus.SUCCEEDED:
                break
            time.sleep(0.01)
        assert env.reconstruction.latest(project_id).status is JobStatus.SUCCEEDED
    finally:
        worker.stop()
    assert not any(t.name == "job-worker" and t.is_alive() for t in threading.enumerate())
