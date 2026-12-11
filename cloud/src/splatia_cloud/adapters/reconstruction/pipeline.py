"""The real reconstruction: COLMAP, then gaussian splatting training."""

from __future__ import annotations

import shutil
from dataclasses import dataclass
from pathlib import Path

from splatia_cloud.adapters.reconstruction.colmap import ColmapPreparer
from splatia_cloud.adapters.reconstruction.training import GaussianSplattingTrainer
from splatia_cloud.application.ports import ProgressCallback
from splatia_cloud.domain.models import Photo

# Share of the job's progress bar given to COLMAP; training takes the rest.
COLMAP_SHARE = 0.2


@dataclass(frozen=True)
class GaussianSplattingPipeline:
    preparer: ColmapPreparer
    trainer: GaussianSplattingTrainer

    def run(
        self,
        photos: list[Photo],
        photos_dir: Path,
        output_path: Path,
        on_progress: ProgressCallback,
    ) -> None:
        # Working files live next to the model, so deleting the project removes them.
        work = output_path.parent / "work"
        dataset = self.preparer.prepare(
            photos, photos_dir, work / "colmap", lambda p: on_progress(COLMAP_SHARE * p)
        )
        training = work / "training"
        if training.exists():
            shutil.rmtree(training)
        model = self.trainer.train(
            dataset, training, lambda p: on_progress(COLMAP_SHARE + (1 - COLMAP_SHARE) * p)
        )
        # Replace the model in one step: the studio never downloads a half-written file.
        partial = output_path.with_suffix(".ply.partial")
        shutil.copyfile(model, partial)
        partial.replace(output_path)
        # The trained copy is big (hundreds of MB) and now duplicated: drop it, keep the logs.
        shutil.rmtree(training / "point_cloud", ignore_errors=True)
