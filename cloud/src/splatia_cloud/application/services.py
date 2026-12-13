from __future__ import annotations

import builtins
import re
import uuid
from pathlib import Path, PurePath

from splatia_cloud.application.ports import (
    FileStorage,
    JobRepository,
    PhotoRepository,
    ProjectRepository,
    ReconstructionPipeline,
    ThumbnailMaker,
    ThumbnailUnavailableError,
)
from splatia_cloud.domain.errors import ConflictError, NotFoundError, ValidationError
from splatia_cloud.domain.messages import ExplainedError, message
from splatia_cloud.domain.models import (
    GeoPoint,
    Job,
    Photo,
    Project,
    Quality,
    validate_client_id,
)

MIN_PHOTOS_FOR_RECONSTRUCTION = 3
_ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
_UNSAFE_CHARS = re.compile(r"[^A-Za-z0-9._-]")


def _new_id() -> str:
    return uuid.uuid4().hex


def sanitize_filename(filename: str) -> str:
    """Keeps only the base name and safe characters; rejects unsupported extensions."""
    base = PurePath(filename.replace("\\", "/")).name
    cleaned = _UNSAFE_CHARS.sub("_", base)
    if PurePath(cleaned).suffix.lower() not in _ALLOWED_EXTENSIONS:
        raise ValidationError("unsupported_photo")
    return cleaned


class ProjectService:
    def __init__(
        self,
        projects: ProjectRepository,
        photos: PhotoRepository,
        storage: FileStorage,
        thumbnails: ThumbnailMaker,
    ) -> None:
        self._projects = projects
        self._photos = photos
        self._storage = storage
        self._thumbnails = thumbnails

    def create(self, name: str, client_id: str | None = None) -> tuple[Project, bool]:
        """Returns the project and whether it was created (False: already known client_id)."""
        if client_id is not None:
            existing = self._projects.find_by_client_id(client_id)
            if existing is not None:
                return existing, False
        project = Project(id=_new_id(), name=name, client_id=client_id)
        self._projects.add(project)
        return project, True

    def get(self, project_id: str) -> Project:
        project = self._projects.get(project_id)
        if project is None:
            raise NotFoundError("project_not_found", project_id=project_id)
        return project

    def list(self) -> list[Project]:
        return self._projects.list()

    def delete(self, project_id: str) -> None:
        self.get(project_id)
        self._projects.delete(project_id)
        self._storage.delete_project(project_id)

    def photo_count(self, project_id: str) -> int:
        return len(self._photos.list_for_project(project_id))

    def model_available(self, project_id: str) -> bool:
        return self._storage.model_path(project_id).is_file()

    def model_file(self, project_id: str) -> Path:
        """Path of the generated model; raises NotFoundError if not generated yet."""
        self.get(project_id)
        path = self._storage.model_path(project_id)
        if not path.is_file():
            raise NotFoundError("model_not_ready")
        return path

    def photos(self, project_id: str) -> builtins.list[Photo]:
        self.get(project_id)
        return self._photos.list_for_project(project_id)

    def photo_file(self, project_id: str, photo_id: str) -> Path:
        photo = self._photos.get(project_id, photo_id)
        if photo is None:
            raise NotFoundError("photo_not_found", photo_id=photo_id)
        path = self._storage.photo_path(project_id, photo.filename)
        if not path.is_file():
            raise NotFoundError("photo_file_missing")
        return path

    def delete_photo(self, project_id: str, photo_id: str) -> None:
        """Removes a photo from the project; the next generation goes without it."""
        self.get(project_id)
        photo = self._photos.get(project_id, photo_id)
        if photo is None:
            raise NotFoundError("photo_not_found", photo_id=photo_id)
        self._photos.delete(project_id, photo_id)
        self._storage.delete_photo(project_id, photo.filename)

    def photo_thumbnail(self, project_id: str, photo_id: str) -> Path:
        """A small version of the photo, made on first request then kept on disk."""
        source = self.photo_file(project_id, photo_id)
        target = self._storage.thumbnail_path(project_id, source.name)
        if not target.is_file() or target.stat().st_mtime < source.stat().st_mtime:
            try:
                self._thumbnails.make(source, target)
            except ThumbnailUnavailableError as exc:
                raise NotFoundError("no_thumbnail", photo_id=photo_id) from exc
        return target

    def add_photo(
        self,
        project_id: str,
        filename: str,
        content: bytes,
        location: GeoPoint | None = None,
        client_id: str | None = None,
    ) -> tuple[Photo, bool]:
        """Returns the photo and whether it was added (False: already received)."""
        self.get(project_id)
        validate_client_id(client_id)
        if client_id is not None:
            existing = self._photos.find_by_client_id(project_id, client_id)
            if existing is not None:
                return existing, False
        if not content:
            raise ValidationError("empty_photo")
        safe_name = sanitize_filename(filename)
        stored = self._storage.save_photo(project_id, safe_name, content)
        photo = Photo(
            id=_new_id(),
            project_id=project_id,
            filename=stored.name,
            location=location,
            client_id=client_id,
        )
        self._photos.add(photo)
        return photo, True


class ReconstructionService:
    def __init__(
        self,
        projects: ProjectRepository,
        photos: PhotoRepository,
        jobs: JobRepository,
        storage: FileStorage,
        pipeline: ReconstructionPipeline,
    ) -> None:
        self._projects = projects
        self._photos = photos
        self._jobs = jobs
        self._storage = storage
        self._pipeline = pipeline

    def request(self, project_id: str, quality: Quality = Quality.FINAL) -> Job:
        if self._projects.get(project_id) is None:
            raise NotFoundError("project_not_found", project_id=project_id)
        latest = self._jobs.get_latest_for_project(project_id)
        if latest is not None and latest.status.is_active:
            raise ConflictError("job_in_progress")
        if len(self._photos.list_for_project(project_id)) < MIN_PHOTOS_FOR_RECONSTRUCTION:
            raise ConflictError("too_few_photos", count=MIN_PHOTOS_FOR_RECONSTRUCTION)
        job = Job(id=_new_id(), project_id=project_id, quality=quality)
        self._jobs.save(job)
        return job

    def latest(self, project_id: str) -> Job:
        job = self.latest_or_none(project_id)
        if job is None:
            raise NotFoundError("no_job", project_id=project_id)
        return job

    def latest_or_none(self, project_id: str) -> Job | None:
        """The project's latest generation, or None if it never had one."""
        return self._jobs.get_latest_for_project(project_id)

    def recover_interrupted(self) -> int:
        """At startup: jobs left 'running' by a crash or restart go back to the queue."""
        return self._jobs.requeue_running()

    def process_next(self) -> Job | None:
        """Runs the oldest queued job, if any. Returns the finished job, or None if idle."""
        job = self._jobs.claim_next()
        if job is None:
            return None
        return self.execute(job)

    def execute(self, job: Job) -> Job:
        """Runs the pipeline for a job and persists each state change."""
        job = job.start()
        self._jobs.save(job)

        def on_progress(value: float) -> None:
            nonlocal job
            job = job.with_progress(value)
            self._jobs.save(job)

        try:
            self._pipeline.run(
                photos=self._photos.list_for_project(job.project_id),
                photos_dir=self._storage.photos_dir(job.project_id),
                output_path=self._storage.model_path(job.project_id),
                on_progress=on_progress,
                quality=job.quality,
            )
        except ExplainedError as exc:
            job = job.fail(exc.message)
        except Exception as exc:  # noqa: BLE001 - any pipeline failure must be reported
            job = job.fail(message("generation_failed", detail=str(exc)))
        else:
            job = job.succeed()
        self._jobs.save(job)
        return job
