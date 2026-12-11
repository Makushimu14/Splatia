import math
import struct
from pathlib import Path

import pytest

from splatia_cloud.adapters.fake_pipeline import PLY_PROPERTIES, FakePipeline, demo_scene_ply


def _parse(data: bytes) -> tuple[list[str], int, bytes]:
    header, _, body = data.partition(b"end_header\n")
    lines = header.decode("ascii").splitlines()
    count = next(int(line.split()[2]) for line in lines if line.startswith("element vertex"))
    return lines, count, body


def test_demo_scene_is_a_binary_inria_ply() -> None:
    lines, count, body = _parse(demo_scene_ply())
    assert lines[:2] == ["ply", "format binary_little_endian 1.0"]
    properties = [line.split()[2] for line in lines if line.startswith("property")]
    assert tuple(properties) == PLY_PROPERTIES
    assert all(line.startswith("property float ") for line in lines if line.startswith("property"))
    assert count > 10_000
    assert len(body) == count * 4 * len(PLY_PROPERTIES)


def test_demo_scene_values_are_sane() -> None:
    _, count, body = _parse(demo_scene_ply())
    record = struct.Struct(f"<{len(PLY_PROPERTIES)}f")
    xs, ys = [], []
    for values in record.iter_unpack(body):
        assert all(math.isfinite(v) for v in values)
        assert values[PLY_PROPERTIES.index("rot_0")] == 1.0
        xs.append(values[0])
        ys.append(values[1])
    # Room of 6 m with the floor 1.6 m below the origin (Y is flipped: COLMAP convention).
    assert min(xs) == pytest.approx(-3.0)
    assert max(xs) == pytest.approx(3.0)
    assert max(ys) == pytest.approx(1.6)


def test_pipeline_writes_the_demo_scene_and_reports_progress(tmp_path: Path) -> None:
    progress: list[float] = []
    output = tmp_path / "models" / "model.ply"
    FakePipeline().run([], tmp_path, output, progress.append)
    assert output.read_bytes() == demo_scene_ply()
    assert progress == [0.5, 1.0]
