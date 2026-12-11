from __future__ import annotations

import math
import struct
from collections.abc import Iterator
from functools import cache
from pathlib import Path

from splatia_cloud.application.ports import ProgressCallback
from splatia_cloud.domain.models import Photo, Quality

# Same layout as the PLY files written by the Inria gaussian-splatting code (SH degree 0).
PLY_PROPERTIES = (
    "x", "y", "z", "nx", "ny", "nz",
    "f_dc_0", "f_dc_1", "f_dc_2",
    "opacity",
    "scale_0", "scale_1", "scale_2",
    "rot_0", "rot_1", "rot_2", "rot_3",
)  # fmt: skip
_RECORD = struct.Struct(f"<{len(PLY_PROPERTIES)}f")
_SH_C0 = 0.28209479177387814  # zero-order spherical harmonic constant
_SPACING = 0.08
_HALF_WIDTH = 3.0
_FLOOR_Y = -1.6  # the viewer starts at the origin: eye height above the floor
_CEILING_Y = 1.4

Color = tuple[float, float, float]
Point = tuple[float, float, float]


def _steps(start: float, stop: float) -> Iterator[float]:
    count = round((stop - start) / _SPACING)
    for i in range(count + 1):
        yield start + i * _SPACING


def _room() -> Iterator[tuple[Point, Color]]:
    """A small room (Y up): checkered floor, coloured walls and a striped ball."""
    w = _HALF_WIDTH
    for x in _steps(-w, w):
        for z in _steps(-w, w):
            light = (math.floor(x * 2) + math.floor(z * 2)) % 2 == 0
            yield (x, _FLOOR_Y, z), (0.85, 0.85, 0.8) if light else (0.25, 0.25, 0.3)
            yield (x, _CEILING_Y, z), (0.95, 0.95, 0.95)
    walls: list[tuple[Color, bool, float]] = [
        ((0.85, 0.35, 0.3), True, -w),  # x = -w: red
        ((0.3, 0.6, 0.85), True, w),  # x = +w: blue
        ((0.35, 0.75, 0.4), False, -w),  # z = -w: green (in front of the viewer)
        ((0.9, 0.8, 0.3), False, w),  # z = +w: yellow (behind)
    ]
    for color, along_x, fixed in walls:
        for u in _steps(-w, w):
            for y in _steps(_FLOOR_Y, _CEILING_Y):
                yield ((fixed, y, u) if along_x else (u, y, fixed)), color
    radius, center = 0.5, (0.0, -1.1, -1.5)
    rings = 24
    for i in range(rings + 1):
        theta = math.pi * i / rings
        segments = max(1, round(2 * rings * math.sin(theta)))
        for j in range(segments):
            phi = 2 * math.pi * j / segments
            point = (
                center[0] + radius * math.sin(theta) * math.cos(phi),
                center[1] + radius * math.cos(theta),
                center[2] + radius * math.sin(theta) * math.sin(phi),
            )
            yield point, (0.95, 0.5, 0.1) if i % 4 < 2 else (0.95, 0.95, 0.95)


@cache
def demo_scene_ply() -> bytes:
    """Binary PLY of the demo room, in the COLMAP convention (Y down, Z forward)."""
    scale = math.log(_SPACING * 0.6)
    records = [
        _RECORD.pack(
            x,
            -y,
            -z,  # COLMAP / Inria axes: the viewer turns the scene back up
            0.0,
            0.0,
            0.0,
            *((c - 0.5) / _SH_C0 for c in color),
            4.0,  # logit: about 98% opaque
            scale,
            scale,
            scale,
            1.0,
            0.0,
            0.0,
            0.0,
        )  # fmt: skip
        for (x, y, z), color in _room()
    ]
    header = (
        "ply\nformat binary_little_endian 1.0\n"
        f"element vertex {len(records)}\n"
        + "".join(f"property float {name}\n" for name in PLY_PROPERTIES)
        + "end_header\n"
    )
    return header.encode("ascii") + b"".join(records)


class FakePipeline:
    """Writes a demo room instead of reconstructing the photos.

    Used in tests and until the real pipeline is wired, so the studio has something to show.
    """

    def run(
        self,
        photos: list[Photo],
        photos_dir: Path,
        output_path: Path,
        on_progress: ProgressCallback,
        quality: Quality = Quality.FINAL,
    ) -> None:
        # The demo room is the same whatever the quality.
        on_progress(0.5)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_bytes(demo_scene_ply())
        on_progress(1.0)
