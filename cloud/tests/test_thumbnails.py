import io
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from splatia_cloud.adapters.thumbnails import THUMBNAIL_SIZE, PillowThumbnailMaker
from splatia_cloud.application.ports import ThumbnailUnavailableError
from splatia_cloud.domain.errors import NotFoundError
from tests.conftest import Env


def _jpeg(width: int, height: int, orientation: int | None = None) -> bytes:
    image = Image.new("RGB", (width, height), "red")
    # Mark the stored top-left corner, to see where it ends up.
    image.paste((0, 0, 255), (0, 0, width // 4, height // 4))
    exif = Image.Exif()
    if orientation is not None:
        exif[0x0112] = orientation
    out = io.BytesIO()
    image.save(out, "JPEG", exif=exif)
    return out.getvalue()


def _open(path: Path) -> Image.Image:
    image = Image.open(path)
    image.load()
    return image


def test_makes_a_small_jpeg_keeping_the_proportions(tmp_path: Path) -> None:
    source = tmp_path / "a.jpg"
    source.write_bytes(_jpeg(4000, 3000))
    target = tmp_path / "thumbs" / "a.jpg.jpg"
    PillowThumbnailMaker().make(source, target)
    thumb = _open(target)
    assert thumb.format == "JPEG"
    assert thumb.size == (THUMBNAIL_SIZE, THUMBNAIL_SIZE * 3 // 4)
    assert target.stat().st_size < 30_000
    assert not list(target.parent.glob("*.partial"))


def test_turns_a_portrait_photo_stored_on_its_side_upright(tmp_path: Path) -> None:
    # What an iPhone does: landscape pixels, EXIF 6 ("turn 90 degrees clockwise").
    source = tmp_path / "p.jpg"
    source.write_bytes(_jpeg(4000, 3000, orientation=6))
    target = tmp_path / "p.jpg.jpg"
    PillowThumbnailMaker().make(source, target)
    thumb = _open(target)
    assert thumb.size == (THUMBNAIL_SIZE * 3 // 4, THUMBNAIL_SIZE)
    # The stored top-left (blue) corner is now at the top right.
    r, g, b = thumb.getpixel((thumb.width - 5, 5))  # type: ignore[misc]
    assert b > 200 and r < 60


def test_converts_a_png_with_transparency(tmp_path: Path) -> None:
    source = tmp_path / "a.png"
    Image.new("RGBA", (800, 400), (0, 255, 0, 128)).save(source)
    target = tmp_path / "a.png.jpg"
    PillowThumbnailMaker(size=100).make(source, target)
    thumb = _open(target)
    assert (thumb.format, thumb.mode, thumb.size) == ("JPEG", "RGB", (100, 50))


def test_leaves_a_small_photo_at_its_size(tmp_path: Path) -> None:
    source = tmp_path / "s.jpg"
    source.write_bytes(_jpeg(200, 100))
    target = tmp_path / "s.jpg.jpg"
    PillowThumbnailMaker().make(source, target)
    assert _open(target).size == (200, 100)


@pytest.mark.parametrize("content", [b"", b"not an image", _jpeg(400, 300)[:200]])
def test_refuses_what_is_not_a_readable_image(tmp_path: Path, content: bytes) -> None:
    source = tmp_path / "bad.jpg"
    source.write_bytes(content)
    target = tmp_path / "bad.jpg.jpg"
    with pytest.raises(ThumbnailUnavailableError, match="bad.jpg"):
        PillowThumbnailMaker().make(source, target)
    assert not target.exists()
    assert not list(tmp_path.glob("*.partial"))


class CountingMaker(PillowThumbnailMaker):
    def __init__(self) -> None:
        super().__init__()
        self.calls = 0

    def make(self, source: Path, target: Path) -> None:
        self.calls += 1
        super().make(source, target)


def test_a_thumbnail_is_made_once_then_reused(env: Env) -> None:
    maker = CountingMaker()
    env.projects._thumbnails = maker  # noqa: SLF001 - swap in a counting double
    project, _ = env.projects.create("P")
    photo, _ = env.projects.add_photo(project.id, "a.jpg", _jpeg(1000, 800))
    first = env.projects.photo_thumbnail(project.id, photo.id)
    second = env.projects.photo_thumbnail(project.id, photo.id)
    assert first == second
    assert maker.calls == 1
    # Stored in the project's folder, so deleting the project removes it.
    assert first.parent.name == "thumbnails"
    assert first.name == "a.jpg.jpg"


def test_a_thumbnail_older_than_its_photo_is_made_again(env: Env) -> None:
    maker = CountingMaker()
    env.projects._thumbnails = maker  # noqa: SLF001
    project, _ = env.projects.create("P")
    photo, _ = env.projects.add_photo(project.id, "a.jpg", _jpeg(1000, 800))
    thumb = env.projects.photo_thumbnail(project.id, photo.id)
    old = thumb.stat().st_mtime - 60
    os.utime(thumb, (old, old))
    env.projects.photo_thumbnail(project.id, photo.id)
    assert maker.calls == 2


def test_unreadable_photo_or_unknown_photo_has_no_thumbnail(env: Env) -> None:
    project, _ = env.projects.create("P")
    photo, _ = env.projects.add_photo(project.id, "a.jpg", b"damaged")
    with pytest.raises(NotFoundError, match="no thumbnail"):
        env.projects.photo_thumbnail(project.id, photo.id)
    with pytest.raises(NotFoundError):
        env.projects.photo_thumbnail(project.id, "nope")


def _project_with_photo(client: TestClient, content: bytes) -> tuple[str, str]:
    pid = str(client.post("/projects", json={"name": "P"}).json()["id"])
    files = {"file": ("IMG_1.jpg", content, "image/jpeg")}
    photo = client.post(f"/projects/{pid}/photos", files=files).json()
    return pid, str(photo["id"])


def test_api_serves_the_thumbnail(client: TestClient) -> None:
    pid, photo = _project_with_photo(client, _jpeg(3000, 2000, orientation=6))
    response = client.get(f"/projects/{pid}/photos/{photo}/thumbnail")
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/jpeg"
    assert "max-age" in response.headers["cache-control"]
    assert Image.open(io.BytesIO(response.content)).size == (256, THUMBNAIL_SIZE)


def test_api_thumbnail_needs_the_token_and_a_readable_photo(client: TestClient) -> None:
    pid, photo = _project_with_photo(client, b"damaged")
    url = f"/projects/{pid}/photos/{photo}/thumbnail"
    assert client.get(url, headers={"Authorization": ""}).status_code == 401
    assert client.get(url).status_code == 404
    assert client.get(f"/projects/{pid}/photos/nope/thumbnail").status_code == 404
