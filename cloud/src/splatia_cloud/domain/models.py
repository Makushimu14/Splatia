from __future__ import annotations

import re
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from enum import StrEnum

from splatia_cloud.domain.errors import ValidationError

MAX_PROJECT_NAME_LENGTH = 120
_CLIENT_ID = re.compile(r"[A-Za-z0-9_-]{1,64}")


def validate_client_id(client_id: str | None) -> None:
    """Identifier chosen by the app so that a retry does not create a duplicate."""
    if client_id is not None and _CLIENT_ID.fullmatch(client_id) is None:
        raise ValidationError("clientId must be 1 to 64 letters, digits, '-' or '_'")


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
    client_id: str | None = None

    def __post_init__(self) -> None:
        validate_client_id(self.client_id)


@dataclass(frozen=True)
class Project:
    id: str
    name: str
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))
    client_id: str | None = None

    def __post_init__(self) -> None:
        validate_client_id(self.client_id)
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


class Quality(StrEnum):
    """How long the model is trained: a quick look, or the best the method gives."""

    FAST = "fast"
    FINAL = "final"


@dataclass(frozen=True)
class Job:
    id: str
    project_id: str
    status: JobStatus = JobStatus.QUEUED
    progress: float = 0.0
    error: str | None = None
    quality: Quality = Quality.FINAL

    def start(self) -> Job:
        return replace(self, status=JobStatus.RUNNING, progress=0.0)

    def with_progress(self, progress: float) -> Job:
        return replace(self, progress=min(1.0, max(0.0, progress)))

    def succeed(self) -> Job:
        return replace(self, status=JobStatus.SUCCEEDED, progress=1.0, error=None)

    def fail(self, error: str) -> Job:
        return replace(self, status=JobStatus.FAILED, error=error)
