import type { LocalPhoto, LocalProject, LocalStore, PhotoSyncStatus } from '@splatia/core';
import type { SqlDatabase } from './sqlDatabase';

interface ProjectRow {
  local_id: string;
  name: string;
  remote_id: string | null;
  created_at: string;
}

interface PhotoRow {
  local_id: string;
  project_local_id: string;
  file_name: string;
  mime_type: string;
  local_uri: string | null;
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  status: PhotoSyncStatus;
  remote_id: string | null;
  error: string | null;
  created_at: string;
  source_key: string | null;
}

function toProject(row: ProjectRow): LocalProject {
  return { localId: row.local_id, name: row.name, remoteId: row.remote_id, createdAt: row.created_at };
}

function toPhoto(row: PhotoRow): LocalPhoto {
  return {
    localId: row.local_id,
    projectLocalId: row.project_local_id,
    fileName: row.file_name,
    mimeType: row.mime_type,
    localUri: row.local_uri,
    location:
      row.latitude !== null && row.longitude !== null
        ? { latitude: row.latitude, longitude: row.longitude, altitude: row.altitude }
        : null,
    status: row.status,
    remoteId: row.remote_id,
    error: row.error,
    createdAt: row.created_at,
    sourceKey: row.source_key,
  };
}

/** The phone's database, written in plain SQL (no ORM). */
export class SqliteLocalStore implements LocalStore {
  constructor(private readonly db: SqlDatabase) {}

  async listProjects(): Promise<LocalProject[]> {
    const rows = await this.db.getAllAsync<ProjectRow>(
      'SELECT * FROM projects ORDER BY created_at DESC',
      [],
    );
    return rows.map(toProject);
  }

  async getProject(localId: string): Promise<LocalProject | null> {
    const row = await this.db.getFirstAsync<ProjectRow>(
      'SELECT * FROM projects WHERE local_id = ?',
      [localId],
    );
    return row ? toProject(row) : null;
  }

  async saveProject(project: LocalProject): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO projects (local_id, name, remote_id, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (local_id) DO UPDATE SET name = excluded.name, remote_id = excluded.remote_id`,
      [project.localId, project.name, project.remoteId, project.createdAt],
    );
  }

  async deleteProject(localId: string): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync('DELETE FROM photos WHERE project_local_id = ?', [localId]);
      await this.db.runAsync('DELETE FROM projects WHERE local_id = ?', [localId]);
    });
  }

  async listPhotos(projectLocalId: string): Promise<LocalPhoto[]> {
    const rows = await this.db.getAllAsync<PhotoRow>(
      'SELECT * FROM photos WHERE project_local_id = ? ORDER BY created_at, local_id',
      [projectLocalId],
    );
    return rows.map(toPhoto);
  }

  async savePhoto(photo: LocalPhoto): Promise<void> {
    const loc = photo.location;
    await this.db.runAsync(
      `INSERT INTO photos (local_id, project_local_id, file_name, mime_type, local_uri,
         latitude, longitude, altitude, status, remote_id, error, created_at, source_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (local_id) DO UPDATE SET
         local_uri = excluded.local_uri, status = excluded.status,
         remote_id = excluded.remote_id, error = excluded.error`,
      [
        photo.localId,
        photo.projectLocalId,
        photo.fileName,
        photo.mimeType,
        photo.localUri,
        loc?.latitude ?? null,
        loc?.longitude ?? null,
        loc?.altitude ?? null,
        photo.status,
        photo.remoteId,
        photo.error,
        photo.createdAt,
        photo.sourceKey ?? null,
      ],
    );
  }

  async deletePhoto(localId: string): Promise<void> {
    await this.db.runAsync('DELETE FROM photos WHERE local_id = ?', [localId]);
  }
}
