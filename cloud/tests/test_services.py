import pytest

from splatia_cloud.application.services import sanitize_filename
from splatia_cloud.domain.errors import ConflictError, NotFoundError, ValidationError
from splatia_cloud.domain.models import GeoPoint, JobStatus
from tests.conftest import Env


def _add_photos(env: Env, project_id: str, count: int = 3) -> None:
    for i in range(count):
        env.projects.add_photo(project_id, f"img{i}.jpg", b"data")


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("a.jpg", "a.jpg"), ("../../etc/x.PNG", "x.PNG"), ("C:\\dir\\my photo.jpeg", "my_photo.jpeg")],
)
def test_sanitize_filename(raw: str, expected: str) -> None:
    assert sanitize_filename(raw) == expected


@pytest.mark.parametrize("raw", ["a.exe", "noext", ""])
def test_sanitize_filename_rejects_unsupported(raw: str) -> None:
    with pytest.raises(ValidationError):
        sanitize_filename(raw)


def test_photo_without_gps_is_accepted(env: Env) -> None:
    project = env.projects.create("Indoor")[0]
    photo, _ = env.projects.add_photo(project.id, "a.jpg", b"x")
    assert photo.location is None


def test_photo_keeps_gps(env: Env) -> None:
    project = env.projects.create("Outdoor")[0]
    photo, _ = env.projects.add_photo(project.id, "a.jpg", b"x", GeoPoint(48.8, 2.3, 35.0))
    assert photo.location == GeoPoint(48.8, 2.3, 35.0)


def test_add_photo_to_unknown_project(env: Env) -> None:
    with pytest.raises(NotFoundError):
        env.projects.add_photo("nope", "a.jpg", b"x")


def test_empty_photo_is_rejected(env: Env) -> None:
    project = env.projects.create("P")[0]
    with pytest.raises(ValidationError):
        env.projects.add_photo(project.id, "a.jpg", b"")


def test_delete_project_removes_it(env: Env) -> None:
    project = env.projects.create("P")[0]
    env.projects.delete(project.id)
    with pytest.raises(NotFoundError):
        env.projects.get(project.id)


def test_job_requires_enough_photos(env: Env) -> None:
    project = env.projects.create("P")[0]
    _add_photos(env, project.id, 2)
    with pytest.raises(ConflictError):
        env.reconstruction.request(project.id)


def test_job_success_produces_model(env: Env) -> None:
    project = env.projects.create("P")[0]
    _add_photos(env, project.id)
    job = env.reconstruction.execute(env.reconstruction.request(project.id))
    assert job.status is JobStatus.SUCCEEDED
    assert env.projects.model_available(project.id)
    assert env.reconstruction.latest(project.id).status is JobStatus.SUCCEEDED


def test_job_failure_is_recorded(env: Env) -> None:
    env.pipeline.error = "cuda out of memory"
    project = env.projects.create("P")[0]
    _add_photos(env, project.id)
    job = env.reconstruction.execute(env.reconstruction.request(project.id))
    assert job.status is JobStatus.FAILED
    # An unexpected failure keeps its own words, introduced in the app's language.
    assert job.error is not None
    assert job.error.render() == "Generation failed: cuda out of memory"


def test_second_job_refused_while_active(env: Env) -> None:
    project = env.projects.create("P")[0]
    _add_photos(env, project.id)
    env.reconstruction.request(project.id)
    with pytest.raises(ConflictError):
        env.reconstruction.request(project.id)


def test_new_job_allowed_after_completion(env: Env) -> None:
    project = env.projects.create("P")[0]
    _add_photos(env, project.id)
    env.reconstruction.execute(env.reconstruction.request(project.id))
    assert env.reconstruction.request(project.id).status is JobStatus.QUEUED


def test_model_file_not_found_before_generation(env: Env) -> None:
    project = env.projects.create("P")[0]
    with pytest.raises(NotFoundError):
        env.projects.model_file(project.id)
