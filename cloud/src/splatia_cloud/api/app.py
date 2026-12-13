from __future__ import annotations

import secrets
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import Annotated

from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Request,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from splatia_cloud import __version__
from splatia_cloud.adapters.fake_pipeline import FakePipeline
from splatia_cloud.adapters.filesystem_storage import LocalFileStorage
from splatia_cloud.adapters.sqlite_repositories import (
    SqliteDatabase,
    SqliteJobRepository,
    SqlitePhotoRepository,
    SqliteProjectRepository,
)
from splatia_cloud.adapters.thumbnails import PillowThumbnailMaker
from splatia_cloud.api.schemas import (
    HealthOut,
    JobCreate,
    JobOut,
    PhotoOut,
    ProjectCreate,
    ProjectOut,
)
from splatia_cloud.application.ports import ReconstructionPipeline
from splatia_cloud.application.services import ProjectService, ReconstructionService
from splatia_cloud.application.worker import JobWorker
from splatia_cloud.config import Settings
from splatia_cloud.domain.errors import (
    ConflictError,
    DomainError,
    NotFoundError,
    ValidationError,
)
from splatia_cloud.domain.messages import Locale, message, pick_locale
from splatia_cloud.domain.models import GeoPoint, Quality

_bearer = HTTPBearer(auto_error=False)


def locale_of(request: Request) -> Locale:
    """The app's language (sent as Accept-Language) for the messages of this answer."""
    return pick_locale(request.headers.get("accept-language"))


AskedLocale = Annotated[Locale, Depends(locale_of)]


def explained(request: Request, exc: DomainError, code: int) -> JSONResponse:
    return JSONResponse({"detail": exc.message.render(locale_of(request))}, code)


@dataclass(frozen=True)
class Services:
    projects: ProjectService
    reconstruction: ReconstructionService


def create_app(
    settings: Settings,
    pipeline: ReconstructionPipeline | None = None,
    *,
    start_worker: bool = True,
) -> FastAPI:
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    db = SqliteDatabase(settings.data_dir / "splatia.db")
    project_repo = SqliteProjectRepository(db)
    photo_repo = SqlitePhotoRepository(db)
    job_repo = SqliteJobRepository(db)
    storage = LocalFileStorage(settings.data_dir / "projects")
    services = Services(
        projects=ProjectService(project_repo, photo_repo, storage, PillowThumbnailMaker()),
        reconstruction=ReconstructionService(
            project_repo, photo_repo, job_repo, storage, pipeline or FakePipeline()
        ),
    )

    def require_token(
        request: Request,
        credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    ) -> None:
        provided = credentials.credentials if credentials else ""
        if not secrets.compare_digest(provided.encode(), settings.api_token.encode()):
            raise HTTPException(
                status.HTTP_401_UNAUTHORIZED,
                message("invalid_token").render(locale_of(request)),
            )

    worker = JobWorker(services.reconstruction)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        # Jobs interrupted by a crash or restart are replayed from the start.
        services.reconstruction.recover_interrupted()
        if start_worker:
            worker.start()
        try:
            yield
        finally:
            worker.stop()

    app = FastAPI(title="Splatia Cloud API", version=__version__, lifespan=lifespan)
    app.state.worker = worker
    auth = [Depends(require_token)]

    @app.exception_handler(NotFoundError)
    async def _not_found(request: Request, exc: NotFoundError) -> JSONResponse:
        return explained(request, exc, status.HTTP_404_NOT_FOUND)

    @app.exception_handler(ConflictError)
    async def _conflict(request: Request, exc: ConflictError) -> JSONResponse:
        return explained(request, exc, status.HTTP_409_CONFLICT)

    @app.exception_handler(ValidationError)
    async def _invalid(request: Request, exc: ValidationError) -> JSONResponse:
        return explained(request, exc, 422)

    def project_out(project_id: str, locale: Locale) -> ProjectOut:
        project = services.projects.get(project_id)
        return ProjectOut.build(
            project,
            services.projects.photo_count(project_id),
            services.projects.model_available(project_id),
            services.reconstruction.latest_or_none(project_id),
            locale,
        )

    @app.get("/health", response_model=HealthOut, response_model_by_alias=True)
    def health() -> HealthOut:
        return HealthOut(status="ok", version=__version__)

    @app.get("/projects", dependencies=auth, response_model=list[ProjectOut])
    def list_projects(locale: AskedLocale) -> list[ProjectOut]:
        return [project_out(p.id, locale) for p in services.projects.list()]

    @app.post(
        "/projects",
        dependencies=auth,
        response_model=ProjectOut,
        status_code=status.HTTP_201_CREATED,
    )
    def create_project(body: ProjectCreate, response: Response, locale: AskedLocale) -> ProjectOut:
        project, created = services.projects.create(body.name, body.client_id)
        if not created:
            response.status_code = status.HTTP_200_OK
        return project_out(project.id, locale)

    @app.get("/projects/{project_id}", dependencies=auth, response_model=ProjectOut)
    def get_project(project_id: str, locale: AskedLocale) -> ProjectOut:
        return project_out(project_id, locale)

    @app.delete(
        "/projects/{project_id}",
        dependencies=auth,
        status_code=status.HTTP_204_NO_CONTENT,
    )
    def delete_project(project_id: str) -> Response:
        services.projects.delete(project_id)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @app.post(
        "/projects/{project_id}/photos",
        dependencies=auth,
        response_model=PhotoOut,
        status_code=status.HTTP_201_CREATED,
    )
    async def upload_photo(
        project_id: str,
        response: Response,
        file: Annotated[UploadFile, File()],
        latitude: Annotated[float | None, Form()] = None,
        longitude: Annotated[float | None, Form()] = None,
        altitude: Annotated[float | None, Form()] = None,
        client_id: Annotated[str | None, Form(alias="clientId")] = None,
    ) -> PhotoOut:
        if (latitude is None) != (longitude is None):
            raise ValidationError("coordinates_together")
        location = (
            GeoPoint(latitude, longitude, altitude)
            if latitude is not None and longitude is not None
            else None
        )
        photo, added = services.projects.add_photo(
            project_id, file.filename or "", await file.read(), location, client_id
        )
        if not added:
            response.status_code = status.HTTP_200_OK
        return PhotoOut.build(photo)

    @app.get("/projects/{project_id}/photos", dependencies=auth, response_model=list[PhotoOut])
    def list_photos(project_id: str) -> list[PhotoOut]:
        return [PhotoOut.build(p) for p in services.projects.photos(project_id)]

    @app.get("/projects/{project_id}/photos/{photo_id}/file", dependencies=auth)
    def download_photo(project_id: str, photo_id: str) -> FileResponse:
        # The media type follows the stored extension (.jpg / .png).
        return FileResponse(services.projects.photo_file(project_id, photo_id))

    @app.delete(
        "/projects/{project_id}/photos/{photo_id}",
        dependencies=auth,
        status_code=status.HTTP_204_NO_CONTENT,
    )
    def delete_photo(project_id: str, photo_id: str) -> Response:
        services.projects.delete_photo(project_id, photo_id)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @app.get("/projects/{project_id}/photos/{photo_id}/thumbnail", dependencies=auth)
    def download_thumbnail(project_id: str, photo_id: str) -> FileResponse:
        return FileResponse(
            services.projects.photo_thumbnail(project_id, photo_id),
            media_type="image/jpeg",
            # A stored photo never changes: the phone can keep its thumbnail for a day.
            headers={"Cache-Control": "private, max-age=86400"},
        )

    @app.post(
        "/projects/{project_id}/job",
        dependencies=auth,
        response_model=JobOut,
        status_code=status.HTTP_202_ACCEPTED,
    )
    def start_job(project_id: str, locale: AskedLocale, body: JobCreate | None = None) -> JobOut:
        # The job is only queued here; the worker picks it up. No body: final quality.
        quality = body.quality if body is not None else Quality.FINAL
        return JobOut.build(services.reconstruction.request(project_id, quality), locale)

    @app.get("/projects/{project_id}/job", dependencies=auth, response_model=JobOut)
    def get_job(project_id: str, locale: AskedLocale) -> JobOut:
        return JobOut.build(services.reconstruction.latest(project_id), locale)

    @app.get("/projects/{project_id}/model", dependencies=auth)
    def download_model(project_id: str) -> FileResponse:
        path = services.projects.model_file(project_id)
        return FileResponse(path, media_type="application/octet-stream", filename="model.ply")

    return app
