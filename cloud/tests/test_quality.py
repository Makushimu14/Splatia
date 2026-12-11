import sqlite3
from contextlib import closing
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from splatia_cloud.adapters.reconstruction.colmap import ColmapPreparer
from splatia_cloud.adapters.reconstruction.pipeline import (
    FAST_ITERATIONS,
    GaussianSplattingPipeline,
)
from splatia_cloud.adapters.reconstruction.training import GaussianSplattingTrainer
from splatia_cloud.adapters.sqlite_repositories import SqliteDatabase, SqliteJobRepository
from splatia_cloud.domain.models import Job, JobStatus, Quality
from tests.conftest import Env
from tests.test_colmap import _photos
from tests.test_reconstruction_pipeline import FakeTools


def _ready_project(client: TestClient) -> str:
    pid = str(client.post("/projects", json={"name": "P"}).json()["id"])
    for i in range(3):
        client.post(f"/projects/{pid}/photos", files={"file": (f"{i}.jpg", b"x", "image/jpeg")})
    return pid


def test_the_phone_can_ask_for_a_quick_generation(client: TestClient) -> None:
    pid = _ready_project(client)
    started = client.post(f"/projects/{pid}/job", json={"quality": "fast"})
    assert started.status_code == 202
    assert started.json()["quality"] == "fast"
    assert client.get(f"/projects/{pid}/job").json()["quality"] == "fast"


def test_without_a_choice_the_generation_is_final(client: TestClient) -> None:
    pid = _ready_project(client)
    assert client.post(f"/projects/{pid}/job").json()["quality"] == "final"


def test_an_unknown_quality_is_refused(client: TestClient) -> None:
    pid = _ready_project(client)
    assert client.post(f"/projects/{pid}/job", json={"quality": "ultra"}).status_code == 422
    assert client.get(f"/projects/{pid}/job").status_code == 404  # nothing was queued


def test_the_worker_hands_the_quality_to_the_pipeline(env: Env) -> None:
    project = env.projects.create("P")[0]
    for i in range(3):
        env.projects.add_photo(project.id, f"img{i}.jpg", b"data")
    job = env.reconstruction.request(project.id, Quality.FAST)
    assert env.reconstruction.latest(project.id).quality is Quality.FAST
    done = env.reconstruction.execute(job)
    assert done.status is JobStatus.SUCCEEDED
    assert done.quality is Quality.FAST
    assert env.pipeline.qualities == [Quality.FAST]


def test_a_job_put_back_in_the_queue_keeps_its_quality(tmp_path: Path) -> None:
    db = SqliteDatabase(tmp_path / "t.db")
    with closing(db.connect()) as conn, conn:
        conn.execute("INSERT INTO projects (id, name, created_at) VALUES ('p', 'P', '2026-12-11')")
    repo = SqliteJobRepository(db)
    repo.save(Job(id="j", project_id="p", quality=Quality.FAST))
    claimed = repo.claim_next()
    assert claimed is not None and claimed.quality is Quality.FAST
    repo.requeue_running()
    again = repo.claim_next()
    assert again is not None and again.quality is Quality.FAST


def test_jobs_from_before_the_choice_count_as_final(tmp_path: Path) -> None:
    path = tmp_path / "old.db"
    with closing(sqlite3.connect(path)) as conn:
        conn.executescript(
            """
            CREATE TABLE jobs (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, status TEXT NOT NULL,
                progress REAL NOT NULL, error TEXT, seq INTEGER NOT NULL DEFAULT 0);
            INSERT INTO jobs VALUES ('j', 'p', 'succeeded', 1.0, NULL, 1);
            """
        )
    job = SqliteJobRepository(SqliteDatabase(path)).get_latest_for_project("p")
    assert job is not None and job.quality is Quality.FINAL


def _pipeline(tools: FakeTools, iterations: int) -> GaussianSplattingPipeline:
    return GaussianSplattingPipeline(
        preparer=ColmapPreparer(colmap=Path("colmap"), runner=tools),
        trainer=GaussianSplattingTrainer(
            python=Path("python"), repository=Path("repo"), runner=tools, iterations=iterations
        ),
    )


@pytest.mark.parametrize(
    ("configured", "quality", "expected"),
    [
        (30_000, Quality.FINAL, 30_000),
        (30_000, Quality.FAST, FAST_ITERATIONS),
        (3_000, Quality.FAST, 3_000),  # a shorter configured length is never made longer
        (3_000, Quality.FINAL, 3_000),
    ],
)
def test_training_length_follows_the_quality(
    tmp_path: Path, configured: int, quality: Quality, expected: int
) -> None:
    tools = FakeTools()
    photos, photos_dir = _photos(tmp_path)
    output = tmp_path / "project" / "model.ply"
    output.parent.mkdir()
    _pipeline(tools, configured).run(photos, photos_dir, output, lambda _p: None, quality)
    args, _cwd = tools.training.calls[0]
    assert args[args.index("--iterations") + 1] == str(expected)
    assert output.is_file()
