import math
import struct
from pathlib import Path

import pytest

from splatia_cloud.adapters.reconstruction.image_size import read_exif_orientation
from splatia_cloud.adapters.reconstruction.upright import (
    TARGET_UP,
    quaternion_to_matrix,
    read_camera_rotations,
    rotation_between,
    scene_up,
    similarity_file_text,
)
from tests.test_colmap import write_images_bin

Vec = tuple[float, float, float]


def _apply(q: tuple[float, float, float, float], v: Vec) -> Vec:
    m = quaternion_to_matrix(q)
    return (
        sum(m[0][i] * v[i] for i in range(3)),
        sum(m[1][i] * v[i] for i in range(3)),
        sum(m[2][i] * v[i] for i in range(3)),
    )


def _close(a: Vec, b: Vec) -> bool:
    return all(abs(x - y) < 1e-9 for x, y in zip(a, b, strict=True))


def _about(axis: Vec, degrees: float) -> tuple[float, float, float, float]:
    s = math.sin(math.radians(degrees) / 2)
    return (math.cos(math.radians(degrees) / 2), axis[0] * s, axis[1] * s, axis[2] * s)


def _jpeg_with_orientation(value: int, big_endian: bool = False) -> bytes:
    order = ">" if big_endian else "<"
    tiff = (b"MM" if big_endian else b"II") + struct.pack(order + "HI", 42, 8)
    tiff += struct.pack(order + "H", 2)
    tiff += struct.pack(order + "HHIHH", 0x010F, 2, 4, 0, 0)  # Make: another tag first
    tiff += struct.pack(order + "HHIHH", 0x0112, 3, 1, value, 0)
    tiff += struct.pack(order + "I", 0)
    app1 = b"Exif\x00\x00" + tiff
    return b"\xff\xd8\xff\xe1" + struct.pack(">H", len(app1) + 2) + app1 + b"\xff\xda\x00\x02"


@pytest.mark.parametrize("value", [1, 3, 6, 8])
@pytest.mark.parametrize("big_endian", [False, True])
def test_reads_the_exif_orientation(tmp_path: Path, value: int, big_endian: bool) -> None:
    path = tmp_path / "a.jpg"
    path.write_bytes(_jpeg_with_orientation(value, big_endian))
    assert read_exif_orientation(path) == value


@pytest.mark.parametrize("content", [b"", b"plain", b"\xff\xd8\xff\xda\x00\x02", b"\xff\xd8\xff"])
def test_no_or_unreadable_exif_means_upright(tmp_path: Path, content: bytes) -> None:
    path = tmp_path / "a.jpg"
    path.write_bytes(content)
    assert read_exif_orientation(path) == 1


def test_reads_camera_rotations_from_images_bin(tmp_path: Path) -> None:
    q = _about((0.0, 0.0, 1.0), 90)
    write_images_bin(tmp_path / "images.bin", [("a/IMG_1.jpg", q), ("b/IMG_2.jpg", (1, 0, 0, 0))])
    rotations = read_camera_rotations(tmp_path / "images.bin")
    assert list(rotations) == ["a/IMG_1.jpg", "b/IMG_2.jpg"]
    flat = [v for row in rotations["a/IMG_1.jpg"] for v in row]
    assert flat == pytest.approx([v for row in quaternion_to_matrix(q) for v in row])


def test_level_cameras_with_upright_photos_already_point_up() -> None:
    rotations = {
        "a": quaternion_to_matrix((1, 0, 0, 0)),
        "b": quaternion_to_matrix(_about((0, 1, 0), 120)),
    }
    up = scene_up(rotations, {})
    assert up is not None and _close(up, TARGET_UP)


def test_portrait_photos_stored_on_their_side_are_corrected() -> None:
    # Level cameras all around the scene, phone held in portrait, pixels stored lying (EXIF 6).
    roll = _about((0, 0, 1), -90)
    rotations = {
        f"{a}": quaternion_to_matrix(_compose(roll, _about((0, 1, 0), a)))
        for a in range(0, 360, 45)
    }
    up = scene_up(rotations, dict.fromkeys(rotations, 6))
    assert up is not None and _close(up, TARGET_UP)
    # Ignoring the EXIF, the "ups" point sideways all around and cancel out.
    assert scene_up(rotations, {}) is None


def test_finds_the_real_up_of_a_tilted_world() -> None:
    # COLMAP's world turned 70 degrees around X compared to reality.
    world = _about((1, 0, 0), 70)
    rotations = {
        f"{a}": quaternion_to_matrix(_compose(_about((0, 1, 0), a), world))
        for a in range(0, 360, 30)
    }
    up = scene_up(rotations, {})
    assert up is not None
    turned = _apply(rotation_between(up, TARGET_UP), up)
    assert _close(turned, TARGET_UP)
    assert _close(up, _apply(_conjugate(world), TARGET_UP))


def test_orientation_6_puts_up_on_the_stored_left_edge() -> None:
    # A camera rolled -90 degrees (phone in portrait), pixels stored landscape, EXIF 6.
    camera = quaternion_to_matrix(_about((0, 0, 1), -90))
    up = scene_up({"p": camera}, {"p": 6})
    assert up is not None and _close(up, TARGET_UP)
    sideways = scene_up({"p": camera}, {"p": 1})
    assert sideways is not None and abs(sideways[1]) < 1e-9


def test_photos_that_disagree_give_no_answer() -> None:
    rotations = {
        "a": quaternion_to_matrix((1, 0, 0, 0)),
        "b": quaternion_to_matrix(_about((0, 0, 1), 180)),
    }
    assert scene_up(rotations, {}) is None
    assert scene_up({}, {}) is None


@pytest.mark.parametrize(
    "start", [(1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, -1.0), (0.6, -0.8, 0.0)]
)
def test_rotation_between_lands_on_the_target(start: Vec) -> None:
    assert _close(_apply(rotation_between(start, TARGET_UP), start), TARGET_UP)


def test_transform_file_holds_scale_rotation_and_translation() -> None:
    assert similarity_file_text((1.0, 0.0, 0.0, 0.0)).split() == [
        "1",
        "1.0",
        "0.0",
        "0.0",
        "0.0",
        "0",
        "0",
        "0",
    ]


def _compose(
    a: tuple[float, float, float, float], b: tuple[float, float, float, float]
) -> tuple[float, float, float, float]:
    aw, ax, ay, az = a
    bw, bx, by, bz = b
    return (
        aw * bw - ax * bx - ay * by - az * bz,
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
    )


def _conjugate(q: tuple[float, float, float, float]) -> tuple[float, float, float, float]:
    return (q[0], -q[1], -q[2], -q[3])
