import pytest

from splatia_cloud.domain.errors import ValidationError
from splatia_cloud.domain.messages import message
from splatia_cloud.domain.models import GeoPoint, Job, JobStatus, Project


def test_project_name_is_trimmed() -> None:
    assert Project(id="1", name="  Train  ").name == "Train"


@pytest.mark.parametrize("name", ["", "   ", "x" * 121])
def test_project_rejects_invalid_name(name: str) -> None:
    with pytest.raises(ValidationError):
        Project(id="1", name=name)


@pytest.mark.parametrize(("lat", "lon"), [(91, 0), (-91, 0), (0, 181), (0, -181)])
def test_geopoint_rejects_out_of_range(lat: float, lon: float) -> None:
    with pytest.raises(ValidationError):
        GeoPoint(lat, lon)


def test_job_lifecycle_success() -> None:
    job = Job(id="j", project_id="p")
    assert job.status is JobStatus.QUEUED
    running = job.start().with_progress(0.4)
    assert running.status is JobStatus.RUNNING
    assert running.progress == 0.4
    done = running.succeed()
    assert (done.status, done.progress) == (JobStatus.SUCCEEDED, 1.0)


def test_job_progress_is_clamped() -> None:
    job = Job(id="j", project_id="p")
    assert job.with_progress(3).progress == 1.0
    assert job.with_progress(-1).progress == 0.0


def test_job_failure_keeps_error() -> None:
    failed = Job(id="j", project_id="p").start().fail(message("empty_photo"))
    assert failed.status is JobStatus.FAILED
    assert failed.error == message("empty_photo")


def test_active_statuses() -> None:
    assert JobStatus.QUEUED.is_active and JobStatus.RUNNING.is_active
    assert not JobStatus.SUCCEEDED.is_active and not JobStatus.FAILED.is_active
