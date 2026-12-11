import struct
from collections.abc import Sequence
from pathlib import Path

import pytest

from splatia_cloud.adapters.reconstruction.colmap import ColmapPreparer, ReconstructionError
from splatia_cloud.domain.models import Photo
from tests.test_image_size import _jpeg


class FakeColmap:
    """Creates the files the real COLMAP would, and records every call."""

    def __init__(self, models: dict[str, int] | None = None, fail: str | None = None) -> None:
        self.calls: list[list[str]] = []
        self.models = {"0": 5} if models is None else models
        self.fail = fail

    def run(self, args: Sequence[str], log_path: Path, cwd: Path | None = None) -> int:
        self.calls.append(list(args))
        command = args[1]
        if command == self.fail:
            return 3
        option = {args[i]: args[i + 1] for i in range(2, len(args) - 1, 2)}
        if command == "mapper":
            for name, placed in self.models.items():
                model = Path(option["--output_path"]) / name
                model.mkdir(parents=True)
                (model / "images.bin").write_bytes(struct.pack("<Q", placed))
        if command == "image_undistorter":
            out = Path(option["--output_path"])
            (out / "images").mkdir(parents=True)
            (out / "sparse").mkdir()
            for name in ("cameras.bin", "images.bin", "points3D.bin"):
                (out / "sparse" / name).write_bytes(b"x")
        return 0


def _photos(tmp_path: Path) -> tuple[list[Photo], Path]:
    photos_dir = tmp_path / "photos"
    photos_dir.mkdir()
    photos = []
    sizes = [(4032, 3024), (4032, 3024), (3024, 4032)]  # two landscape, one portrait
    for i, (w, h) in enumerate(sizes):
        name = f"IMG_{i}.jpg"
        (photos_dir / name).write_bytes(_jpeg(w, h))
        photos.append(Photo(id=str(i), project_id="p", filename=name))
    (photos_dir / "odd.jpg").write_bytes(b"not a jpeg")
    photos.append(Photo(id="9", project_id="p", filename="odd.jpg"))
    return photos, photos_dir


def _prepare(tmp_path: Path, colmap: FakeColmap, progress: list[float] | None = None) -> Path:
    photos, photos_dir = _photos(tmp_path)
    preparer = ColmapPreparer(colmap=Path("C:/colmap/COLMAP.bat"), runner=colmap)
    sink = progress if progress is not None else []
    return preparer.prepare(photos, photos_dir, tmp_path / "work", sink.append)


def test_builds_a_dataset_for_the_training_script(tmp_path: Path) -> None:
    dataset = _prepare(tmp_path, FakeColmap())
    assert (dataset / "images").is_dir()
    assert sorted(p.name for p in (dataset / "sparse" / "0").iterdir()) == [
        "cameras.bin",
        "images.bin",
        "points3D.bin",
    ]
    assert [p.name for p in (dataset / "sparse").iterdir()] == ["0"]


def test_groups_photos_by_size_so_each_camera_is_solved_once(tmp_path: Path) -> None:
    _prepare(tmp_path, FakeColmap())
    images = tmp_path / "work" / "input"
    assert sorted(p.name for p in images.iterdir()) == ["3024x4032", "4032x3024", "other"]
    assert sorted(p.name for p in (images / "4032x3024").iterdir()) == ["IMG_0.jpg", "IMG_1.jpg"]


def test_runs_the_colmap_4_commands_with_their_current_option_names(tmp_path: Path) -> None:
    colmap = FakeColmap()
    _prepare(tmp_path, colmap)
    assert [call[1] for call in colmap.calls] == [
        "feature_extractor",
        "exhaustive_matcher",
        "mapper",
        "image_undistorter",
    ]
    assert all(call[0] == str(Path("C:/colmap/COLMAP.bat")) for call in colmap.calls)
    extract = colmap.calls[0]
    assert extract[extract.index("--ImageReader.single_camera_per_folder") + 1] == "1"
    assert extract[extract.index("--ImageReader.camera_model") + 1] == "OPENCV"
    undistort = colmap.calls[3]
    assert undistort[undistort.index("--max_image_size") + 1] == "1600"
    assert undistort[undistort.index("--input_path") + 1].endswith("0")


def test_reports_progress_up_to_the_end_of_the_step(tmp_path: Path) -> None:
    progress: list[float] = []
    _prepare(tmp_path, FakeColmap(), progress)
    assert progress == sorted(progress)
    assert progress[-1] == 1.0
    assert len(progress) == 4


def test_uses_the_model_with_the_most_placed_photos(tmp_path: Path) -> None:
    colmap = FakeColmap(models={"0": 4, "1": 30, "2": 7})
    _prepare(tmp_path, colmap)
    undistort = colmap.calls[3]
    assert Path(undistort[undistort.index("--input_path") + 1]).name == "1"


@pytest.mark.parametrize("models", [{}, {"0": 2}])
def test_explains_when_photos_could_not_be_placed(tmp_path: Path, models: dict[str, int]) -> None:
    with pytest.raises(ReconstructionError, match=r"could only place \d of 4 photos.*overlap"):
        _prepare(tmp_path, FakeColmap(models=models))


def test_reports_a_failing_command_and_where_its_log_is(tmp_path: Path) -> None:
    with pytest.raises(
        ReconstructionError, match=r"exhaustive_matcher failed \(exit code 3\).*colmap\.log"
    ):
        _prepare(tmp_path, FakeColmap(fail="exhaustive_matcher"))


def test_starts_from_a_clean_workspace(tmp_path: Path) -> None:
    leftover = tmp_path / "work" / "input" / "old" / "stale.jpg"
    leftover.parent.mkdir(parents=True)
    leftover.write_bytes(b"x")
    _prepare(tmp_path, FakeColmap())
    assert not leftover.exists()
