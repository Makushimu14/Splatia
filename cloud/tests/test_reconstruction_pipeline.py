from collections.abc import Callable, Sequence
from pathlib import Path

import pytest

from splatia_cloud.adapters.reconstruction.colmap import ColmapPreparer, ReconstructionError
from splatia_cloud.adapters.reconstruction.pipeline import COLMAP_SHARE, GaussianSplattingPipeline
from splatia_cloud.adapters.reconstruction.training import GaussianSplattingTrainer
from tests.test_colmap import FakeColmap, _photos
from tests.test_training import FakeTraining


class FakeTools:
    """One runner for both programs, like the real SubprocessRunner."""

    def __init__(
        self, colmap: FakeColmap | None = None, training: FakeTraining | None = None
    ) -> None:
        self.colmap = colmap or FakeColmap()
        self.training = training or FakeTraining()

    def run(
        self,
        args: Sequence[str],
        log_path: Path,
        cwd: Path | None = None,
        on_output: Callable[[str], None] | None = None,
    ) -> int:
        tool = self.training if args[1].endswith("train.py") else self.colmap
        return tool.run(args, log_path, cwd, on_output)


def _pipeline(tools: FakeTools) -> GaussianSplattingPipeline:
    return GaussianSplattingPipeline(
        preparer=ColmapPreparer(colmap=Path("colmap"), runner=tools),
        trainer=GaussianSplattingTrainer(
            python=Path("python"), repository=Path("repo"), runner=tools, iterations=100
        ),
    )


def test_photos_become_a_model_next_to_its_working_files(tmp_path: Path) -> None:
    photos, photos_dir = _photos(tmp_path)
    output = tmp_path / "project" / "model.ply"
    output.parent.mkdir()
    progress: list[float] = []
    _pipeline(FakeTools()).run(photos, photos_dir, output, progress.append)

    assert output.read_bytes() == b"ply\n"
    assert not output.with_suffix(".ply.partial").exists()
    work = tmp_path / "project" / "work"
    assert (work / "colmap" / "dataset" / "sparse" / "0").is_dir()
    # The trained copy is removed once copied; the logs stay for troubleshooting.
    assert not (work / "training" / "point_cloud").exists()
    assert (work / "training.log").exists()
    assert progress == sorted(progress)
    assert progress[0] > 0
    assert progress[3] == pytest.approx(COLMAP_SHARE)
    assert progress[-1] == 1.0


def test_a_failure_keeps_the_previous_model(tmp_path: Path) -> None:
    photos, photos_dir = _photos(tmp_path)
    output = tmp_path / "project" / "model.ply"
    output.parent.mkdir()
    output.write_bytes(b"previous model")
    with pytest.raises(ReconstructionError):
        _pipeline(FakeTools(training=FakeTraining(code=1))).run(
            photos, photos_dir, output, lambda _p: None
        )
    assert output.read_bytes() == b"previous model"


def test_a_new_run_starts_training_from_scratch(tmp_path: Path) -> None:
    photos, photos_dir = _photos(tmp_path)
    output = tmp_path / "project" / "model.ply"
    output.parent.mkdir()
    stale = tmp_path / "project" / "work" / "training" / "chkpnt.pth"
    stale.parent.mkdir(parents=True)
    stale.write_bytes(b"old")
    _pipeline(FakeTools()).run(photos, photos_dir, output, lambda _p: None)
    assert not stale.exists()
