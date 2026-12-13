from fastapi.testclient import TestClient

JPG = ("a.jpg", b"jpegdata", "image/jpeg")


def _project(client: TestClient, name: str = "Train") -> str:
    return str(client.post("/projects", json={"name": name}).json()["id"])


def test_health_is_public(client: TestClient) -> None:
    response = client.get("/health", headers={"Authorization": ""})
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_projects_require_token(client: TestClient) -> None:
    assert client.get("/projects", headers={"Authorization": "Bearer wrong"}).status_code == 401
    assert client.get("/projects", headers={"Authorization": ""}).status_code == 401


def test_create_and_list_projects(client: TestClient) -> None:
    created = client.post("/projects", json={"name": "Train"})
    assert created.status_code == 201
    body = created.json()
    assert body["name"] == "Train"
    assert body["photoCount"] == 0
    assert body["modelAvailable"] is False
    assert [p["id"] for p in client.get("/projects").json()] == [body["id"]]


def test_create_project_rejects_empty_name(client: TestClient) -> None:
    assert client.post("/projects", json={"name": ""}).status_code == 422


def test_unknown_project_is_404(client: TestClient) -> None:
    assert client.get("/projects/nope").status_code == 404


def test_delete_project(client: TestClient) -> None:
    pid = _project(client)
    assert client.delete(f"/projects/{pid}").status_code == 204
    assert client.get(f"/projects/{pid}").status_code == 404


def test_upload_photo_with_and_without_gps(client: TestClient) -> None:
    pid = _project(client)
    with_gps = client.post(
        f"/projects/{pid}/photos",
        files={"file": JPG},
        data={"latitude": "48.85", "longitude": "2.35"},
    )
    assert with_gps.status_code == 201
    assert with_gps.json()["location"]["latitude"] == 48.85
    without_gps = client.post(
        f"/projects/{pid}/photos", files={"file": ("b.jpg", b"x", "image/jpeg")}
    )
    assert without_gps.status_code == 201
    assert without_gps.json()["location"] is None
    assert client.get(f"/projects/{pid}").json()["photoCount"] == 2


def test_upload_photo_rejects_half_gps(client: TestClient) -> None:
    pid = _project(client)
    response = client.post(
        f"/projects/{pid}/photos", files={"file": JPG}, data={"latitude": "48.85"}
    )
    assert response.status_code == 422


def test_upload_photo_rejects_bad_extension(client: TestClient) -> None:
    pid = _project(client)
    response = client.post(f"/projects/{pid}/photos", files={"file": ("a.exe", b"x")})
    assert response.status_code == 422


def test_job_flow_end_to_end(client: TestClient) -> None:
    pid = _project(client)
    for i in range(3):
        client.post(f"/projects/{pid}/photos", files={"file": (f"{i}.jpg", b"x", "image/jpeg")})
    assert client.get(f"/projects/{pid}/model").status_code == 404
    started = client.post(f"/projects/{pid}/job")
    assert started.status_code == 202
    assert started.json()["status"] == "queued"
    assert client.get(f"/projects/{pid}/job").json()["status"] == "queued"
    assert client.app.state.worker.run_once() is True  # type: ignore[attr-defined]
    job = client.get(f"/projects/{pid}/job").json()
    assert job["status"] == "succeeded"
    assert job["progress"] == 1.0
    model = client.get(f"/projects/{pid}/model")
    assert model.status_code == 200
    assert model.content == b"ply"
    assert client.get(f"/projects/{pid}").json()["modelAvailable"] is True


def test_projects_carry_their_latest_generation(client: TestClient) -> None:
    pid = _project(client)
    assert client.get("/projects").json()[0]["latestJob"] is None
    assert client.get(f"/projects/{pid}").json()["latestJob"] is None
    for i in range(3):
        client.post(f"/projects/{pid}/photos", files={"file": (f"{i}.jpg", b"x", "image/jpeg")})
    started = client.post(f"/projects/{pid}/job", json={"quality": "fast"}).json()
    listed = client.get("/projects").json()[0]["latestJob"]
    assert listed == started
    assert client.app.state.worker.run_once() is True  # type: ignore[attr-defined]
    latest = client.get(f"/projects/{pid}").json()["latestJob"]
    assert latest["status"] == "succeeded"
    assert latest == client.get(f"/projects/{pid}/job").json()


def test_job_refused_without_enough_photos(client: TestClient) -> None:
    pid = _project(client)
    assert client.post(f"/projects/{pid}/job").status_code == 409
