"""Turning a COLMAP model so that the real "up" of the scene is COLMAP's up (-Y).

COLMAP picks its axes from the first photos it places, so a scene can come out tilted or
on its side. The photographer, though, holds the phone upright: averaging the "up"
direction of every photo (corrected by its EXIF orientation) gives the scene's real up.
"""

from __future__ import annotations

import math
import struct
from pathlib import Path

Vector = tuple[float, float, float]
Matrix = tuple[Vector, Vector, Vector]
Quaternion = tuple[float, float, float, float]  # w, x, y, z

# COLMAP camera axes: x right, y down, z forward. So "up" in COLMAP's world is -Y,
# which the studio already turns upright.
TARGET_UP: Vector = (0.0, -1.0, 0.0)

# Where the top of the scene lies in the stored pixels, for each EXIF orientation.
_UP_IN_STORED_IMAGE: dict[int, Vector] = {
    1: (0.0, -1.0, 0.0),
    2: (0.0, -1.0, 0.0),
    3: (0.0, 1.0, 0.0),
    4: (0.0, 1.0, 0.0),
    5: (-1.0, 0.0, 0.0),
    6: (-1.0, 0.0, 0.0),  # the usual portrait photo: its top is the stored left edge
    7: (1.0, 0.0, 0.0),
    8: (1.0, 0.0, 0.0),
}

# Below this agreement between photos, the average says nothing reliable: leave as is.
MIN_AGREEMENT = 0.3


def read_camera_rotations(images_bin: Path) -> dict[str, Matrix]:
    """Image name -> world-to-camera rotation, from COLMAP's images.bin."""
    rotations: dict[str, Matrix] = {}
    data = images_bin.read_bytes()
    (count,) = struct.unpack_from("<Q", data, 0)
    i = 8
    for _ in range(count):
        qw, qx, qy, qz = struct.unpack_from("<4d", data, i + 4)
        i += 4 + 32 + 24 + 4  # image id, rotation, translation, camera id
        end = data.index(b"\x00", i)
        name = data[i:end].decode("utf-8")
        i = end + 1
        (points,) = struct.unpack_from("<Q", data, i)
        i += 8 + 24 * points
        rotations[name] = quaternion_to_matrix((qw, qx, qy, qz))
    return rotations


def scene_up(rotations: dict[str, Matrix], orientations: dict[str, int]) -> Vector | None:
    """Average real up direction of the photos in world axes, or None if they disagree."""
    total = [0.0, 0.0, 0.0]
    for name, rotation in rotations.items():
        up = _UP_IN_STORED_IMAGE.get(orientations.get(name, 1), TARGET_UP)
        # World direction of a camera-axes vector: transpose of world-to-camera rotation.
        for row in range(3):
            total[row] += sum(rotation[col][row] * up[col] for col in range(3))
    if not rotations:
        return None
    mean = [v / len(rotations) for v in total]
    norm = math.sqrt(sum(v * v for v in mean))
    if norm < MIN_AGREEMENT:
        return None
    return (mean[0] / norm, mean[1] / norm, mean[2] / norm)


def rotation_between(a: Vector, b: Vector) -> Quaternion:
    """Smallest rotation taking unit vector a onto unit vector b."""
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    if dot < -0.999999:  # opposite: half-turn around any axis perpendicular to a
        axis = (1.0, 0.0, 0.0) if abs(a[0]) < 0.9 else (0.0, 0.0, 1.0)
        perp = _cross(a, axis)
        n = math.sqrt(sum(v * v for v in perp))
        return (0.0, perp[0] / n, perp[1] / n, perp[2] / n)
    c = _cross(a, b)
    q = (1.0 + dot, c[0], c[1], c[2])
    n = math.sqrt(sum(v * v for v in q))
    return (q[0] / n, q[1] / n, q[2] / n, q[3] / n)


def quaternion_to_matrix(q: Quaternion) -> Matrix:
    w, x, y, z = q
    return (
        (1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)),
        (2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)),
        (2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)),
    )


def similarity_file_text(rotation: Quaternion) -> str:
    """COLMAP's similarity transform file: scale, then rotation (w x y z), then translation."""
    w, x, y, z = rotation
    return f"1 {w!r} {x!r} {y!r} {z!r} 0 0 0\n"


def _cross(a: Vector, b: Vector) -> Vector:
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
