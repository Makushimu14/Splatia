from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from splatia_cloud.adapters.filesystem_storage import LocalFileStorage
from splatia_cloud.adapters.sqlite_repositories import (
    SqliteDatabase,
    SqliteJobRepository,
    SqlitePhotoRepository,
    SqliteProjectRepository,
)
from splatia_cloud.adapters.thumbnails import PillowThumbnailMaker
from splatia_cloud.api.app import create_app
from splatia_cloud.application.ports import ProgressCallback
from splatia_cloud.application.services import ProjectService, ReconstructionService
from splatia_cloud.config import Settings
from splatia_cloud.domain.models import Photo, Quality

TOKEN = "test-token"


class RecordingPipeline:
    """Test double: writes a model, or raises when `error` is set."""

    def __init__(self, error: str | None = None) -> None:
        self.error = error
        self.calls = 0
        self.qualities: list[Quality] = []

    def run(
        self,
        photos: list[Photo],
        photos_dir: Path,
        output_path: Path,
        on_progress: ProgressCallback,
        quality: Quality = Quality.FINAL,
    ) -> None:
        self.calls += 1
        self.qualities.append(quality)
        if self.error:
            raise RuntimeError(self.error)
        on_progress(0.5)
        output_path.write_bytes(b"ply")


@dataclass
class Env:
    projects: ProjectService
    reconstruction: ReconstructionService
    pipeline: RecordingPipeline


@pytest.fixture
def env(tmp_path: Path) -> Env:
    db = SqliteDatabase(tmp_path / "t.db")
    projects, photos, jobs = (
        SqliteProjectRepository(db),
        SqlitePhotoRepository(db),
        SqliteJobRepository(db),
    )
    storage = LocalFileStorage(tmp_path / "files")
    pipeline = RecordingPipeline()
    return Env(
        projects=ProjectService(projects, photos, storage, PillowThumbnailMaker()),
        reconstruction=ReconstructionService(projects, photos, jobs, storage, pipeline),
        pipeline=pipeline,
    )


@pytest.fixture
def client(tmp_path: Path) -> Iterator[TestClient]:
    # The worker thread is off: tests drive it explicitly with `app.state.worker.run_once()`.
    app = create_app(
        Settings(api_token=TOKEN, data_dir=tmp_path / "data"),
        RecordingPipeline(),
        start_worker=False,
    )
    with TestClient(app, headers={"Authorization": f"Bearer {TOKEN}"}) as c:
        yield c
