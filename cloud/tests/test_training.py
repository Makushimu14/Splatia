from collections.abc import Callable, Sequence
from pathlib import Path

import pytest

from splatia_cloud.adapters.reconstruction.colmap import ReconstructionError
from splatia_cloud.adapters.reconstruction.training import GaussianSplattingTrainer


class FakeTraining:
    """Behaves like train.py: prints a progress bar and writes the model."""

    def __init__(self, code: int = 0, log_text: str = "", write_model: bool = True) -> None:
        self.code = code
        self.log_text = log_text
        self.write_model = write_model
        self.calls: list[tuple[list[str], Path | None]] = []

    def run(
        self,
        args: Sequence[str],
        log_path: Path,
        cwd: Path | None = None,
        on_output: Callable[[str], None] | None = None,
    ) -> int:
        self.calls.append((list(args), cwd))
        log_path.parent.mkdir(parents=True, exist_ok=True)
        log_path.write_text(self.log_text, encoding="utf-8")
        for line in ("Optimizing", "Training progress:   0%|", "Training progress:  45%|####",
                     "Training progress:  45%|####", "Training progress: 100%|#####"):  # fmt: skip
            if on_output:
                on_output(line)
        option = {args[i]: args[i + 1] for i in range(2, len(args) - 1)}
        if self.write_model and self.code == 0:
            model = Path(option["-m"]) / "point_cloud" / f"iteration_{option['--iterations']}"
            model.mkdir(parents=True)
            (model / "point_cloud.ply").write_bytes(b"ply\n")
        return self.code


def _trainer(runner: FakeTraining, iterations: int = 7000) -> GaussianSplattingTrainer:
    return GaussianSplattingTrainer(
        python=Path("C:/envs/splatia-gs/python.exe"),
        repository=Path("D:/tools/gaussian-splatting"),
        runner=runner,
        iterations=iterations,
    )


def test_trains_and_returns_the_model(tmp_path: Path) -> None:
    runner = FakeTraining()
    progress: list[float] = []
    model = _trainer(runner).train(tmp_path / "dataset", tmp_path / "out", progress.append)
    assert model == tmp_path / "out" / "point_cloud" / "iteration_7000" / "point_cloud.ply"
    # Each whole percent once, then the end.
    assert progress == [0.0, 0.45, 1.0, 1.0]


def test_runs_train_py_from_the_repository_without_the_network_viewer(tmp_path: Path) -> None:
    runner = FakeTraining()
    _trainer(runner, iterations=30000).train(tmp_path / "d", tmp_path / "out", lambda _p: None)
    args, cwd = runner.calls[0]
    assert args[:2] == [
        str(Path("C:/envs/splatia-gs/python.exe")),
        str(Path("D:/tools/gaussian-splatting/train.py")),
    ]
    assert cwd == Path("D:/tools/gaussian-splatting")
    for option in ("--iterations", "--save_iterations", "--test_iterations"):
        assert args[args.index(option) + 1] == "30000"
    assert "--disable_viewer" in args
    assert args[args.index("--data_device") + 1] == "cpu"


def test_explains_a_full_graphics_card(tmp_path: Path) -> None:
    runner = FakeTraining(code=1, log_text="RuntimeError: CUDA out of memory. Tried to allocate")
    with pytest.raises(ReconstructionError, match="ran out of memory.*fewer photos"):
        _trainer(runner).train(tmp_path / "d", tmp_path / "out", lambda _p: None)


def test_reports_other_failures_with_the_log(tmp_path: Path) -> None:
    with pytest.raises(
        ReconstructionError, match=r"Training failed \(exit code 2\).*training\.log"
    ):
        _trainer(FakeTraining(code=2)).train(tmp_path / "d", tmp_path / "out", lambda _p: None)


def test_fails_when_no_model_was_written(tmp_path: Path) -> None:
    with pytest.raises(ReconstructionError, match="without a model"):
        _trainer(FakeTraining(write_model=False)).train(
            tmp_path / "d", tmp_path / "out", lambda _p: None
        )


def test_gives_train_py_absolute_paths_since_it_runs_from_its_own_folder(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    runner = FakeTraining()
    model = _trainer(runner).train(
        Path("data/dataset"), Path("data/work/training"), lambda _p: None
    )
    args, _cwd = runner.calls[0]
    assert args[args.index("-s") + 1] == str(tmp_path / "data" / "dataset")
    assert args[args.index("-m") + 1] == str(tmp_path / "data" / "work" / "training")
    assert model.is_absolute()
