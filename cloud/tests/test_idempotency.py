import sqlite3
from contextlib import closing
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from splatia_cloud.adapters.sqlite_repositories import SqliteDatabase, SqliteProjectRepository
from splatia_cloud.domain.errors import NotFoundError, ValidationError
from tests.conftest import Env


def _project(client: TestClient, **extra: str) -> str:
    return str(client.post("/projects", json={"name": "P", **extra}).json()["id"])


def _upload(client: TestClient, pid: str, content: bytes = b"x", **data: str):  # type: ignore[no-untyped-def]
    return client.post(
        f"/projects/{pid}/photos",
        files={"file": ("IMG_1.jpg", content, "image/jpeg")},
        data=data,
    )


def test_same_client_id_creates_one_project(client: TestClient) -> None:
    first = client.post("/projects", json={"name": "P", "clientId": "abc"})
    again = client.post("/projects", json={"name": "P", "clientId": "abc"})
    assert (first.status_code, again.status_code) == (201, 200)
    assert again.json()["id"] == first.json()["id"]
    assert again.json()["clientId"] == "abc"
    assert len(client.get("/projects").json()) == 1


def test_projects_without_client_id_are_all_distinct(client: TestClient) -> None:
    _project(client)
    _project(client)
    assert len(client.get("/projects").json()) == 2


def test_resent_photo_is_not_duplicated(client: TestClient) -> None:
    pid = _project(client)
    first = _upload(client, pid, clientId="photo-1")
    again = _upload(client, pid, clientId="photo-1")
    assert (first.status_code, again.status_code) == (201, 200)
    assert again.json()["id"] == first.json()["id"]
    assert client.get(f"/projects/{pid}").json()["photoCount"] == 1


def test_same_photo_client_id_is_allowed_in_another_project(client: TestClient) -> None:
    assert _upload(client, _project(client), clientId="c").status_code == 201
    assert _upload(client, _project(client), clientId="c").status_code == 201


@pytest.mark.parametrize("bad", ["a b", "../x", "x" * 65])
def test_invalid_client_id_is_rejected(client: TestClient, bad: str) -> None:
    assert client.post("/projects", json={"name": "P", "clientId": bad}).status_code == 422
    pid = _project(client)
    assert _upload(client, pid, clientId=bad).status_code == 422
    assert client.get(f"/projects/{pid}/photos").json() == []


def test_two_photos_with_the_same_name_are_both_kept(client: TestClient) -> None:
    pid = _project(client)
    first = _upload(client, pid, b"first").json()
    second = _upload(client, pid, b"second").json()
    assert (first["filename"], second["filename"]) == ("IMG_1.jpg", "IMG_1-2.jpg")
    for photo, content in ((first, b"first"), (second, b"second")):
        response = client.get(f"/projects/{pid}/photos/{photo['id']}/file")
        assert response.content == content
        assert response.headers["content-type"] == "image/jpeg"


def test_list_photos_returns_client_id_and_gps(client: TestClient) -> None:
    pid = _project(client)
    _upload(client, pid, clientId="c1", latitude="48.5", longitude="2.5")
    [photo] = client.get(f"/projects/{pid}/photos").json()
    assert photo["clientId"] == "c1"
    assert photo["location"]["latitude"] == 48.5


def test_photo_routes_require_token_and_existing_items(client: TestClient) -> None:
    pid = _project(client)
    photo = _upload(client, pid).json()
    url = f"/projects/{pid}/photos/{photo['id']}/file"
    assert client.get(url, headers={"Authorization": ""}).status_code == 401
    assert client.get("/projects/nope/photos").status_code == 404
    assert client.get(f"/projects/{pid}/photos/nope/file").status_code == 404
    # A photo is only reachable through its own project.
    other = _project(client)
    assert client.get(f"/projects/{other}/photos/{photo['id']}/file").status_code == 404


def test_photo_file_missing_on_disk(env: Env) -> None:
    project, _ = env.projects.create("P")
    photo, _ = env.projects.add_photo(project.id, "a.jpg", b"x")
    env.projects.photo_file(project.id, photo.id).unlink()
    with pytest.raises(NotFoundError):
        env.projects.photo_file(project.id, photo.id)


def test_service_rejects_invalid_client_id_before_saving(env: Env) -> None:
    project, _ = env.projects.create("P")
    with pytest.raises(ValidationError):
        env.projects.add_photo(project.id, "a.jpg", b"x", client_id="bad id")
    assert env.projects.photos(project.id) == []


_OLD_SCHEMA = """
CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE photos (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, filename TEXT NOT NULL,
    latitude REAL, longitude REAL, altitude REAL);
INSERT INTO projects VALUES ('old', 'Before', '2026-11-01T00:00:00+00:00');
"""


def test_existing_database_is_migrated_once_and_keeps_data(tmp_path: Path) -> None:
    path = tmp_path / "old.db"
    with closing(sqlite3.connect(path)) as conn:
        conn.executescript(_OLD_SCHEMA)
    SqliteDatabase(path)
    repo = SqliteProjectRepository(SqliteDatabase(path))  # second start: nothing to redo
    project = repo.get("old")
    assert project is not None
    assert (project.name, project.client_id) == ("Before", None)
