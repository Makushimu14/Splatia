import struct
from pathlib import Path

import pytest

from splatia_cloud.adapters.reconstruction.image_size import read_image_size


def _segment(marker: int, payload: bytes) -> bytes:
    return bytes([0xFF, marker]) + struct.pack(">H", len(payload) + 2) + payload


def _jpeg(width: int, height: int, sof: int = 0xC0) -> bytes:
    exif = _segment(0xE1, b"Exif\x00\x00" + b"\x00" * 40)  # like a phone's EXIF block
    table = _segment(0xC4, b"\x00" * 20)  # DHT: same marker range, must be skipped
    frame = _segment(sof, struct.pack(">BHHB", 8, height, width, 3) + b"\x00" * 9)
    return b"\xff\xd8" + exif + table + frame + b"\xff\xda" + b"\x00" * 10


def _png(width: int, height: int) -> bytes:
    return (
        b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + b"IHDR" + struct.pack(">II", width, height)
    )


@pytest.mark.parametrize("sof", [0xC0, 0xC2])  # baseline and progressive JPEG
def test_jpeg_size(tmp_path: Path, sof: int) -> None:
    path = tmp_path / "a.jpg"
    path.write_bytes(_jpeg(4032, 3024, sof))
    assert read_image_size(path) == (4032, 3024)


def test_png_size(tmp_path: Path) -> None:
    path = tmp_path / "a.png"
    path.write_bytes(_png(800, 600))
    assert read_image_size(path) == (800, 600)


@pytest.mark.parametrize(
    "content",
    [b"", b"not an image", b"\xff\xd8\xff\xe1\x00", b"\xff\xd8" + b"\x00" * 10],
)
def test_unreadable_files(tmp_path: Path, content: bytes) -> None:
    path = tmp_path / "x.jpg"
    path.write_bytes(content)
    assert read_image_size(path) is None
