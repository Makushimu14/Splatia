from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from enum import StrEnum

from splatia_cloud.domain.errors import ValidationError

MAX_PROJECT_NAME_LENGTH = 120


@dataclass(frozen=True)
class GeoPoint:
    """GPS position of a photo. Always optional on a photo."""

    latitude: float
    longitude: float
    altitude: float | None = None

    def __post_init__(self) -> None:
        if not -90 <= self.latitude <= 90:
            raise ValidationError("latitude must be between -90 and 90")
        if not -180 <= self.longitude <= 180:
            raise ValidationError("longitude must be between -180 and 180")


@dataclass(frozen=True)
class Photo:
    id: str
    project_id: str
    filename: str
    location: GeoPoint | None = None


@dataclass(frozen=True)
class Project:
    id: str
    name: str
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    def __post_init__(self) -> None:
        name = self.name.strip()
        if not name:
            raise ValidationError("project name must not be empty")
        if len(name) > MAX_PROJECT_NAME_LENGTH:
            raise ValidationError(f"project name is longer than {MAX_PROJECT_NAME_LENGTH}")
        object.__setattr__(self, "name", name)


class JobStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"

    @property
    def is_active(self) -> bool:
        return self in (JobStatus.QUEUED, JobStatus.RUNNING)


@dataclass(frozen=True)
class Job:
    id: str
    project_id: str
    status: JobStatus = JobStatus.QUEUED
    progress: float = 0.0
    error: str | None = None

    def start(self) -> Job:
        return replace(self, status=JobStatus.RUNNING, progress=0.0)

    def with_progress(self, progress: float) -> Job:
        return replace(self, progress=min(1.0, max(0.0, progress)))

    def succeed(self) -> Job:
        return replace(self, status=JobStatus.SUCCEEDED, progress=1.0, error=None)

    def fail(self, error: str) -> Job:
        return replace(self, status=JobStatus.FAILED, error=error)
