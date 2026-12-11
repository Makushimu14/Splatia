from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Protocol

from splatia_cloud.domain.models import Job, Photo, Project, Quality

ProgressCallback = Callable[[float], None]


class ProjectRepository(Protocol):
    def add(self, project: Project) -> None: ...
    def get(self, project_id: str) -> Project | None: ...
    def find_by_client_id(self, client_id: str) -> Project | None: ...
    def list(self) -> list[Project]: ...
    def delete(self, project_id: str) -> None: ...


class PhotoRepository(Protocol):
    def add(self, photo: Photo) -> None: ...
    def get(self, project_id: str, photo_id: str) -> Photo | None: ...
    def find_by_client_id(self, project_id: str, client_id: str) -> Photo | None: ...
    def list_for_project(self, project_id: str) -> list[Photo]: ...
    def delete(self, project_id: str, photo_id: str) -> None: ...


class JobRepository(Protocol):
    def save(self, job: Job) -> None: ...
    def get_latest_for_project(self, project_id: str) -> Job | None: ...

    def claim_next(self) -> Job | None:
        """Atomically takes the oldest queued job and marks it running."""
        ...

    def requeue_running(self) -> int:
        """Puts interrupted (running) jobs back in the queue; returns how many."""
        ...


class FileStorage(Protocol):
    def save_photo(self, project_id: str, filename: str, content: bytes) -> Path:
        """Never overwrites: returns the path actually used, whose name may differ."""
        ...

    def photo_path(self, project_id: str, filename: str) -> Path: ...
    def photos_dir(self, project_id: str) -> Path: ...
    def model_path(self, project_id: str) -> Path: ...
    def thumbnail_path(self, project_id: str, photo_filename: str) -> Path: ...
    def delete_photo(self, project_id: str, photo_filename: str) -> None:
        """Removes the photo and its thumbnail; does nothing for files already gone."""
        ...

    def delete_project(self, project_id: str) -> None: ...


class ThumbnailUnavailableError(Exception):
    """The photo cannot be read as an image (damaged file, unsupported format)."""


class ThumbnailMaker(Protocol):
    def make(self, source: Path, target: Path) -> None:
        """Writes a small upright JPEG of `source` to `target`, all at once.

        Raises ThumbnailUnavailableError when the photo cannot be read.
        """
        ...


class ReconstructionPipeline(Protocol):
    """Turns a folder of photos into a 3D model file."""

    def run(
        self,
        photos: list[Photo],
        photos_dir: Path,
        output_path: Path,
        on_progress: ProgressCallback,
        quality: Quality = Quality.FINAL,
    ) -> None: ...
