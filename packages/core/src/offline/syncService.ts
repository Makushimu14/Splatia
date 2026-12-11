import { ApiError, type ApiClient } from '../apiClient';
import type { Photo, Project } from '../types';
import type { LocalPhoto, LocalProject, LocalStore, PhotoFileStore } from './model';

export type SyncApi = Pick<
  ApiClient,
  'createProject' | 'deleteProject' | 'deletePhoto' | 'listProjects' | 'listPhotos' | 'uploadPhoto'
>;

/** Returns the API client, or null while the server is not configured. */
export type ApiProvider = () => SyncApi | null;

export interface UploadSummary {
  uploaded: number;
  failed: number;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Id given to an item that only exists on the server (no clientId), e.g. after a reinstall. */
function serverOnlyId(remoteId: string): string {
  return `srv-${remoteId}`;
}

/**
 * Keeps the phone's database and the server in step. The phone is the source of truth for
 * what has not been sent yet; the server is the source of truth for what has.
 */
export class SyncService {
  constructor(
    private readonly store: LocalStore,
    private readonly files: PhotoFileStore,
    private readonly api: ApiProvider,
  ) {}

  /** Creates the project on the server if needed and returns its server id. */
  async ensureRemoteProject(project: LocalProject): Promise<string> {
    if (project.remoteId !== null) return project.remoteId;
    const remote = await this.requireApi().createProject(project.name, project.localId);
    await this.store.saveProject({ ...project, remoteId: remote.id });
    return remote.id;
  }

  /**
   * Sends every photo not yet on the server, one at a time (mobile connections are fragile).
   * A failure is recorded on the photo and the next one is tried.
   */
  async uploadPending(
    projectLocalId: string,
    onProgress: () => void = () => undefined,
  ): Promise<UploadSummary> {
    const project = await this.store.getProject(projectLocalId);
    if (project === null) throw new ApiError('Project not found on this phone');
    const api = this.requireApi();
    const remoteProjectId = await this.ensureRemoteProject(project);

    const summary: UploadSummary = { uploaded: 0, failed: 0 };
    const todo = (await this.store.listPhotos(projectLocalId)).filter((p) => p.status !== 'uploaded');
    for (const photo of todo) {
      const ok = await this.uploadOne(api, remoteProjectId, photo);
      summary[ok ? 'uploaded' : 'failed']++;
      onProgress();
    }
    return summary;
  }

  /** Adds to the phone what the server has and the phone does not (projects and photos). */
  async pullFromServer(): Promise<void> {
    const api = this.requireApi();
    const local = await this.store.listProjects();
    for (const remote of await api.listProjects()) {
      const project = await this.mergeProject(local, remote);
      await this.pullPhotos(api, project);
    }
  }

  /** Pulls the photos of one project (to see what was already sent). */
  async pullProjectPhotos(projectLocalId: string): Promise<void> {
    const project = await this.store.getProject(projectLocalId);
    if (project === null || project.remoteId === null) return;
    await this.pullPhotos(this.requireApi(), project);
  }

  /** Deletes on the server first (when it exists there), then on the phone. */
  async deleteProject(projectLocalId: string): Promise<void> {
    const project = await this.store.getProject(projectLocalId);
    if (project === null) return;
    if (project.remoteId !== null) {
      await this.requireApi().deleteProject(project.remoteId);
    }
    for (const photo of await this.store.listPhotos(projectLocalId)) {
      if (photo.localUri !== null) await this.files.remove(photo.localUri);
    }
    await this.store.deleteProject(projectLocalId);
  }

  /**
   * Removes one photo. A photo already sent is deleted on the server first, which needs the
   * network; one still waiting only lives on the phone.
   */
  async deletePhoto(projectLocalId: string, photoLocalId: string): Promise<void> {
    const photo = (await this.store.listPhotos(projectLocalId)).find((p) => p.localId === photoLocalId);
    if (photo === undefined) return;
    const project = await this.store.getProject(projectLocalId);
    if (photo.remoteId !== null && project?.remoteId != null) {
      try {
        await this.requireApi().deletePhoto(project.remoteId, photo.remoteId);
      } catch (error) {
        // Already gone on the server (deleted from another phone): finish here.
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    }
    if (photo.localUri !== null) await this.files.remove(photo.localUri);
    await this.store.deletePhoto(photoLocalId);
  }

  private async uploadOne(api: SyncApi, remoteProjectId: string, photo: LocalPhoto): Promise<boolean> {
    if (photo.localUri === null) {
      await this.store.savePhoto({
        ...photo,
        status: 'failed',
        error: 'The copy of this photo is missing on the phone',
      });
      return false;
    }
    try {
      const remote = await api.uploadPhoto(
        remoteProjectId,
        { uri: photo.localUri, name: photo.fileName, type: photo.mimeType },
        photo.location,
        photo.localId,
      );
      await this.store.savePhoto({
        ...photo,
        status: 'uploaded',
        remoteId: remote.id,
        localUri: null,
        error: null,
      });
      // The server has it now: free the phone's storage. A leftover file is harmless.
      await this.files.remove(photo.localUri).catch(() => undefined);
      return true;
    } catch (error) {
      await this.store.savePhoto({ ...photo, status: 'failed', error: messageOf(error, 'Upload failed') });
      return false;
    }
  }

  private async mergeProject(local: LocalProject[], remote: Project): Promise<LocalProject> {
    const known =
      local.find((p) => p.remoteId === remote.id) ??
      local.find((p) => remote.clientId != null && p.localId === remote.clientId);
    const project: LocalProject = known
      ? { ...known, remoteId: remote.id, name: remote.name }
      : {
          localId: remote.clientId ?? serverOnlyId(remote.id),
          name: remote.name,
          remoteId: remote.id,
          createdAt: remote.createdAt,
        };
    await this.store.saveProject(project);
    return project;
  }

  private async pullPhotos(api: SyncApi, project: LocalProject): Promise<void> {
    if (project.remoteId === null) return;
    const local = await this.store.listPhotos(project.localId);
    for (const remote of await api.listPhotos(project.remoteId)) {
      await this.store.savePhoto(this.mergePhoto(local, project, remote));
    }
  }

  private mergePhoto(local: LocalPhoto[], project: LocalProject, remote: Photo): LocalPhoto {
    const known =
      local.find((p) => p.remoteId === remote.id) ??
      local.find((p) => remote.clientId != null && p.localId === remote.clientId);
    if (known) {
      // The server has it: a failed or pending state on the phone is outdated.
      return { ...known, status: 'uploaded', remoteId: remote.id, error: null };
    }
    return {
      localId: remote.clientId ?? serverOnlyId(remote.id),
      projectLocalId: project.localId,
      fileName: remote.filename,
      mimeType: remote.filename.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg',
      localUri: null,
      location: remote.location ?? null,
      status: 'uploaded',
      remoteId: remote.id,
      error: null,
      createdAt: new Date(0).toISOString(),
    };
  }

  private requireApi(): SyncApi {
    const api = this.api();
    if (api === null) {
      throw new ApiError('Set the server address and access token in Settings first');
    }
    return api;
  }
}
