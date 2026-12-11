from __future__ import annotations

import sqlite3
from contextlib import closing
from dataclasses import replace
from datetime import datetime
from pathlib import Path

from splatia_cloud.domain.messages import Message
from splatia_cloud.domain.models import GeoPoint, Job, JobStatus, Photo, Project, Quality

_SCHEMA = """
CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS photos (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    altitude REAL
);
CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    progress REAL NOT NULL,
    error TEXT,
    seq INTEGER NOT NULL DEFAULT 0
);
"""


# Applied in order; PRAGMA user_version records how many have run. Never edit a released one.
_MIGRATIONS = (
    """
    ALTER TABLE projects ADD COLUMN client_id TEXT;
    ALTER TABLE photos ADD COLUMN client_id TEXT;
    CREATE UNIQUE INDEX projects_client_id ON projects(client_id);
    CREATE UNIQUE INDEX photos_client_id ON photos(project_id, client_id);
    """,
    """
    ALTER TABLE jobs ADD COLUMN quality TEXT NOT NULL DEFAULT 'final';
    """,
)


class SqliteDatabase:
    """Opens short-lived connections to one SQLite file (safe across threads)."""

    def __init__(self, path: Path | str) -> None:
        self._path = str(path)
        with closing(self.connect()) as conn:
            conn.executescript(_SCHEMA)
            self._migrate(conn)

    @staticmethod
    def _migrate(conn: sqlite3.Connection) -> None:
        applied = conn.execute("PRAGMA user_version").fetchone()[0]
        for version, script in enumerate(_MIGRATIONS[applied:], start=applied + 1):
            # One transaction per migration: a failure leaves the database as it was.
            conn.executescript(f"BEGIN;{script}PRAGMA user_version = {version};COMMIT;")

    def connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self._path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn


class SqliteProjectRepository:
    def __init__(self, db: SqliteDatabase) -> None:
        self._db = db

    def add(self, project: Project) -> None:
        with closing(self._db.connect()) as conn, conn:
            conn.execute(
                "INSERT INTO projects (id, name, created_at, client_id) VALUES (?, ?, ?, ?)",
                (project.id, project.name, project.created_at.isoformat(), project.client_id),
            )

    def find_by_client_id(self, client_id: str) -> Project | None:
        with closing(self._db.connect()) as conn:
            row = conn.execute(
                "SELECT * FROM projects WHERE client_id = ?", (client_id,)
            ).fetchone()
        return self._to_project(row) if row else None

    def get(self, project_id: str) -> Project | None:
        with closing(self._db.connect()) as conn:
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        return self._to_project(row) if row else None

    def list(self) -> list[Project]:
        with closing(self._db.connect()) as conn:
            rows = conn.execute("SELECT * FROM projects ORDER BY created_at DESC").fetchall()
        return [self._to_project(row) for row in rows]

    def delete(self, project_id: str) -> None:
        with closing(self._db.connect()) as conn, conn:
            conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))

    @staticmethod
    def _to_project(row: sqlite3.Row) -> Project:
        return Project(
            id=row["id"],
            name=row["name"],
            created_at=datetime.fromisoformat(row["created_at"]),
            client_id=row["client_id"],
        )


class SqlitePhotoRepository:
    def __init__(self, db: SqliteDatabase) -> None:
        self._db = db

    def add(self, photo: Photo) -> None:
        loc = photo.location
        with closing(self._db.connect()) as conn, conn:
            conn.execute(
                "INSERT INTO photos"
                " (id, project_id, filename, latitude, longitude, altitude, client_id)"
                " VALUES (?, ?, ?, ?, ?, ?, ?)",
                (
                    photo.id,
                    photo.project_id,
                    photo.filename,
                    loc.latitude if loc else None,
                    loc.longitude if loc else None,
                    loc.altitude if loc else None,
                    photo.client_id,
                ),
            )

    def get(self, project_id: str, photo_id: str) -> Photo | None:
        return self._find(
            "SELECT * FROM photos WHERE project_id = ? AND id = ?", (project_id, photo_id)
        )

    def find_by_client_id(self, project_id: str, client_id: str) -> Photo | None:
        return self._find(
            "SELECT * FROM photos WHERE project_id = ? AND client_id = ?", (project_id, client_id)
        )

    def _find(self, query: str, params: tuple[str, str]) -> Photo | None:
        with closing(self._db.connect()) as conn:
            row = conn.execute(query, params).fetchone()
        return self._to_photo(row) if row else None

    def list_for_project(self, project_id: str) -> list[Photo]:
        with closing(self._db.connect()) as conn:
            rows = conn.execute(
                "SELECT * FROM photos WHERE project_id = ? ORDER BY filename", (project_id,)
            ).fetchall()
        return [self._to_photo(row) for row in rows]

    def delete(self, project_id: str, photo_id: str) -> None:
        with closing(self._db.connect()) as conn, conn:
            conn.execute(
                "DELETE FROM photos WHERE project_id = ? AND id = ?", (project_id, photo_id)
            )

    @staticmethod
    def _to_photo(row: sqlite3.Row) -> Photo:
        location = None
        if row["latitude"] is not None and row["longitude"] is not None:
            location = GeoPoint(row["latitude"], row["longitude"], row["altitude"])
        return Photo(
            id=row["id"],
            project_id=row["project_id"],
            filename=row["filename"],
            location=location,
            client_id=row["client_id"],
        )


class SqliteJobRepository:
    def __init__(self, db: SqliteDatabase) -> None:
        self._db = db

    def save(self, job: Job) -> None:
        with closing(self._db.connect()) as conn, conn:
            existing = conn.execute("SELECT seq FROM jobs WHERE id = ?", (job.id,)).fetchone()
            if existing:
                conn.execute(
                    "UPDATE jobs SET status = ?, progress = ?, error = ? WHERE id = ?",
                    (job.status.value, job.progress, _stored(job.error), job.id),
                )
                return
            next_seq = conn.execute("SELECT COALESCE(MAX(seq), 0) + 1 FROM jobs").fetchone()[0]
            conn.execute(
                "INSERT INTO jobs (id, project_id, status, progress, error, seq, quality)"
                " VALUES (?, ?, ?, ?, ?, ?, ?)",
                (
                    job.id,
                    job.project_id,
                    job.status.value,
                    job.progress,
                    _stored(job.error),
                    next_seq,
                    job.quality.value,
                ),
            )

    def get_latest_for_project(self, project_id: str) -> Job | None:
        with closing(self._db.connect()) as conn:
            row = conn.execute(
                "SELECT * FROM jobs WHERE project_id = ? ORDER BY seq DESC LIMIT 1",
                (project_id,),
            ).fetchone()
        return self._to_job(row) if row else None

    def claim_next(self) -> Job | None:
        with closing(self._db.connect()) as conn:
            # IMMEDIATE takes the write lock now, so two workers cannot claim the same job.
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT * FROM jobs WHERE status = ? ORDER BY seq ASC LIMIT 1",
                (JobStatus.QUEUED.value,),
            ).fetchone()
            if row is None:
                conn.execute("COMMIT")
                return None
            conn.execute(
                "UPDATE jobs SET status = ?, progress = 0, error = NULL WHERE id = ?",
                (JobStatus.RUNNING.value, row["id"]),
            )
            conn.execute("COMMIT")
        return replace(self._to_job(row), status=JobStatus.RUNNING, progress=0.0, error=None)

    def requeue_running(self) -> int:
        with closing(self._db.connect()) as conn, conn:
            cursor = conn.execute(
                "UPDATE jobs SET status = ?, progress = 0 WHERE status = ?",
                (JobStatus.QUEUED.value, JobStatus.RUNNING.value),
            )
            return cursor.rowcount

    @staticmethod
    def _to_job(row: sqlite3.Row) -> Job:
        return Job(
            id=row["id"],
            project_id=row["project_id"],
            status=JobStatus(row["status"]),
            progress=row["progress"],
            error=None if row["error"] is None else Message.from_stored(row["error"]),
            quality=Quality(row["quality"]),
        )


def _stored(error: Message | None) -> str | None:
    return None if error is None else error.to_stored()
