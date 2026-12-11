"""Step 2 of a real reconstruction: the Inria code trains the gaussian splats."""

from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from splatia_cloud.adapters.reconstruction.colmap import ReconstructionError
from splatia_cloud.adapters.reconstruction.commands import CommandRunner

_PROGRESS = re.compile(r"Training progress:\s*(\d{1,3})%")


@dataclass(frozen=True)
class GaussianSplattingTrainer:
    """Runs `train.py` from the graphdeco-inria/gaussian-splatting repository."""

    python: Path  # the Python of the conda environment where the Inria code is installed
    repository: Path
    runner: CommandRunner
    iterations: int = 30_000

    def train(
        self,
        dataset: Path,
        output_dir: Path,
        on_progress: Callable[[float], None],
        iterations: int | None = None,
    ) -> Path:
        """Returns the trained model (point_cloud.ply)."""
        # train.py runs from the repository folder: relative paths would point inside it.
        dataset = dataset.resolve()
        output_dir = output_dir.resolve()
        log = output_dir.parent / "training.log"
        last_percent = -1

        def follow(line: str) -> None:
            nonlocal last_percent
            match = _PROGRESS.search(line)
            # The bar updates every 10 iterations: only report whole percents.
            if match and int(match.group(1)) > last_percent:
                last_percent = int(match.group(1))
                on_progress(min(last_percent, 100) / 100)

        n = str(self.iterations if iterations is None else iterations)
        code = self.runner.run(
            [
                str(self.python),
                str(self.repository / "train.py"),
                "-s",
                str(dataset),
                "-m",
                str(output_dir),
                "--iterations",
                n,
                "--save_iterations",
                n,
                "--test_iterations",
                n,
                # No network viewer, and photos kept in RAM: the 8 GB card is for the splats.
                "--disable_viewer",
                "--data_device",
                "cpu",
            ],  # fmt: skip
            log,
            cwd=self.repository,
            on_output=follow,
        )
        if code != 0:
            raise ReconstructionError(self._failure(code, log))
        model = output_dir / "point_cloud" / f"iteration_{n}" / "point_cloud.ply"
        if not model.is_file():
            raise ReconstructionError(f"Training ended without a model; details in {log}")
        on_progress(1.0)
        return model

    @staticmethod
    def _failure(code: int, log: Path) -> str:
        try:
            tail = log.read_text(encoding="utf-8", errors="replace")[-4000:]
        except OSError:
            tail = ""
        if "out of memory" in tail.lower():
            return (
                "The graphics card ran out of memory during training: try with fewer photos "
                f"or lower SPLATIA_GS_ITERATIONS; details in {log}"
            )
        return f"Training failed (exit code {code}); details in {log}"
