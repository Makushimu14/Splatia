from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from splatia_cloud.domain.messages import Locale
from splatia_cloud.domain.models import GeoPoint, Job, Photo, Project, Quality


class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class HealthOut(ApiModel):
    status: str
    version: str


class ProjectCreate(ApiModel):
    name: str = Field(min_length=1, max_length=120)
    client_id: str | None = None


class JobOut(ApiModel):
    id: str
    project_id: str
    status: str
    progress: float
    error: str | None = None
    quality: Quality = Quality.FINAL

    @classmethod
    def build(cls, job: Job, locale: Locale = "en") -> JobOut:
        return cls(
            id=job.id,
            project_id=job.project_id,
            status=job.status.value,
            progress=job.progress,
            error=None if job.error is None else job.error.render(locale),
            quality=job.quality,
        )


class ProjectOut(ApiModel):
    id: str
    name: str
    created_at: datetime
    photo_count: int
    model_available: bool
    client_id: str | None = None
    # Spares one request per project to the apps that show the generation status.
    latest_job: JobOut | None = None

    @classmethod
    def build(
        cls,
        project: Project,
        photo_count: int,
        model_available: bool,
        latest_job: Job | None = None,
        locale: Locale = "en",
    ) -> ProjectOut:
        return cls(
            id=project.id,
            name=project.name,
            created_at=project.created_at,
            photo_count=photo_count,
            model_available=model_available,
            client_id=project.client_id,
            latest_job=None if latest_job is None else JobOut.build(latest_job, locale),
        )


class GeoPointOut(ApiModel):
    latitude: float
    longitude: float
    altitude: float | None = None

    @classmethod
    def build(cls, point: GeoPoint) -> GeoPointOut:
        return cls(latitude=point.latitude, longitude=point.longitude, altitude=point.altitude)


class PhotoOut(ApiModel):
    id: str
    project_id: str
    filename: str
    location: GeoPointOut | None = None
    client_id: str | None = None

    @classmethod
    def build(cls, photo: Photo) -> PhotoOut:
        return cls(
            id=photo.id,
            project_id=photo.project_id,
            filename=photo.filename,
            location=GeoPointOut.build(photo.location) if photo.location else None,
            client_id=photo.client_id,
        )


class JobCreate(ApiModel):
    quality: Quality = Quality.FINAL
