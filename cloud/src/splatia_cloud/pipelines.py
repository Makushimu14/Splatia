"""Chooses the reconstruction pipeline from the settings."""

from __future__ import annotations

from splatia_cloud.adapters.fake_pipeline import FakePipeline
from splatia_cloud.adapters.reconstruction.colmap import ColmapPreparer
from splatia_cloud.adapters.reconstruction.commands import CommandRunner, SubprocessRunner
from splatia_cloud.adapters.reconstruction.pipeline import GaussianSplattingPipeline
from splatia_cloud.adapters.reconstruction.training import GaussianSplattingTrainer
from splatia_cloud.application.ports import ReconstructionPipeline
from splatia_cloud.config import Settings


def build_pipeline(
    settings: Settings, runner: CommandRunner | None = None
) -> ReconstructionPipeline:
    tools = settings.gaussian_splatting
    if tools is None:
        return FakePipeline()
    runner = runner or SubprocessRunner()
    return GaussianSplattingPipeline(
        preparer=ColmapPreparer(colmap=tools.colmap, runner=runner),
        trainer=GaussianSplattingTrainer(
            python=tools.python,
            repository=tools.repository,
            runner=runner,
            iterations=tools.iterations,
        ),
    )
