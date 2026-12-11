from fastapi.testclient import TestClient

from tests.conftest import Env
from tests.test_thumbnails import _jpeg


def _project_with_photos(client: TestClient, count: int = 2) -> tuple[str, list[str]]:
    pid = str(client.post("/projects", json={"name": "P"}).json()["id"])
    ids = []
    for i in range(count):
        files = {"file": (f"IMG_{i}.jpg", _jpeg(400, 300), "image/jpeg")}
        ids.append(str(client.post(f"/projects/{pid}/photos", files=files).json()["id"]))
    return pid, ids


def test_a_deleted_photo_leaves_the_project(client: TestClient) -> None:
    pid, (first, second) = _project_with_photos(client)
    assert client.delete(f"/projects/{pid}/photos/{first}").status_code == 204
    assert [p["id"] for p in client.get(f"/projects/{pid}/photos").json()] == [second]
    assert client.get(f"/projects/{pid}/photos/{first}/file").status_code == 404
    assert client.get(f"/projects/{pid}/photos/{first}/thumbnail").status_code == 404
    assert client.get(f"/projects/{pid}").json()["photoCount"] == 1


def test_deleting_twice_or_elsewhere_is_not_found(client: TestClient) -> None:
    pid, (photo, _) = _project_with_photos(client)
    other, _ = _project_with_photos(client, 0)
    assert client.delete(f"/projects/{other}/photos/{photo}").status_code == 404
    assert client.delete(f"/projects/{pid}/photos/{photo}").status_code == 204
    assert client.delete(f"/projects/{pid}/photos/{photo}").status_code == 404
    assert client.delete(f"/projects/nope/photos/{photo}").status_code == 404
    assert (
        client.delete(f"/projects/{pid}/photos/x", headers={"Authorization": ""}).status_code == 401
    )


def test_the_photo_file_and_its_thumbnail_are_removed(env: Env) -> None:
    project, _ = env.projects.create("P")
    photo, _ = env.projects.add_photo(project.id, "a.jpg", _jpeg(800, 600))
    file = env.projects.photo_file(project.id, photo.id)
    thumbnail = env.projects.photo_thumbnail(project.id, photo.id)
    env.projects.delete_photo(project.id, photo.id)
    assert not file.exists()
    assert not thumbnail.exists()


def test_a_photo_whose_file_is_already_gone_can_still_be_deleted(env: Env) -> None:
    project, _ = env.projects.create("P")
    photo, _ = env.projects.add_photo(project.id, "a.jpg", b"x")
    env.projects.photo_file(project.id, photo.id).unlink()
    env.projects.delete_photo(project.id, photo.id)
    assert env.projects.photos(project.id) == []


def test_the_same_photo_can_be_sent_again_after_being_deleted(client: TestClient) -> None:
    pid = str(client.post("/projects", json={"name": "P"}).json()["id"])
    files = {"file": ("IMG_1.jpg", _jpeg(400, 300), "image/jpeg")}
    first = client.post(f"/projects/{pid}/photos", files=files, data={"clientId": "c1"})
    client.delete(f"/projects/{pid}/photos/{first.json()['id']}")
    again = client.post(f"/projects/{pid}/photos", files=files, data={"clientId": "c1"})
    assert again.status_code == 201
    assert again.json()["id"] != first.json()["id"]
