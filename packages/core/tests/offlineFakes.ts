import { vi } from 'vitest';
import { ApiError } from '../src/apiClient';
import type { LocalPhoto, LocalProject, LocalStore, PhotoFileStore } from '../src/offline/model';
import type { SyncApi } from '../src/offline/syncService';
import type { Photo, Project } from '../src/types';

export class MemoryStore implements LocalStore {
  readonly projects = new Map<string, LocalProject>();
  readonly photos = new Map<string, LocalPhoto>();

  async listProjects() {
    return [...this.projects.values()];
  }
  async getProject(localId: string) {
    return this.projects.get(localId) ?? null;
  }
  async saveProject(project: LocalProject) {
    this.projects.set(project.localId, project);
  }
  async deleteProject(localId: string) {
    this.projects.delete(localId);
    for (const [id, photo] of this.photos) {
      if (photo.projectLocalId === localId) this.photos.delete(id);
    }
  }
  async listPhotos(projectLocalId: string) {
    return [...this.photos.values()].filter((p) => p.projectLocalId === projectLocalId);
  }
  async savePhoto(photo: LocalPhoto) {
    this.photos.set(photo.localId, photo);
  }
  async deletePhoto(localId: string) {
    this.photos.delete(localId);
  }
}

export class MemoryFiles implements PhotoFileStore {
  readonly files = new Set<string>();
  failOn: string | null = null;

  async importPhoto(sourceUri: string, localId: string, fileName: string) {
    if (fileName === this.failOn) throw new Error('disk full');
    const uri = `app://photos/${localId}-${fileName}`;
    this.files.add(uri);
    return uri;
  }
  async remove(uri: string) {
    this.files.delete(uri);
  }
}

/** A fake server keeping projects and photos, honouring clientId like the real one. */
export class FakeServer {
  readonly projects: Project[] = [];
  readonly photos: Photo[] = [];
  offline = false;
  failUploadsOf = new Set<string>();
  private next = 1;

  private check() {
    if (this.offline) return Promise.reject(new Error('Cannot reach the server: Network request failed'));
    return Promise.resolve();
  }

  readonly api: SyncApi = {
    createProject: vi.fn(async (name: string, clientId?: string) => {
      await this.check();
      const existing = this.projects.find((p) => clientId !== undefined && p.clientId === clientId);
      if (existing) return existing;
      const project: Project = {
        id: `p${this.next++}`,
        name,
        createdAt: '2026-12-01T00:00:00Z',
        photoCount: 0,
        modelAvailable: false,
        clientId: clientId ?? null,
      };
      this.projects.push(project);
      return project;
    }),
    deletePhoto: vi.fn(async (projectId: string, photoId: string) => {
      await this.check();
      const index = this.photos.findIndex((p) => p.projectId === projectId && p.id === photoId);
      if (index === -1) throw new ApiError(`photo ${photoId} not found`, 404);
      this.photos.splice(index, 1);
    }),
    deleteProject: vi.fn(async (id: string) => {
      await this.check();
      this.projects.splice(this.projects.findIndex((p) => p.id === id), 1);
    }),
    listProjects: vi.fn(async () => {
      await this.check();
      return [...this.projects];
    }),
    listPhotos: vi.fn(async (projectId: string) => {
      await this.check();
      return this.photos.filter((p) => p.projectId === projectId);
    }),
    uploadPhoto: vi.fn(async (projectId, file, location, clientId) => {
      await this.check();
      const name = 'name' in file ? file.name : 'blob';
      if (this.failUploadsOf.has(name)) throw new Error('file: Field required (422)');
      const existing = this.photos.find((p) => p.projectId === projectId && p.clientId === clientId);
      if (existing) return existing;
      const photo: Photo = {
        id: `ph${this.next++}`,
        projectId,
        filename: name,
        location: location ?? null,
        clientId: clientId ?? null,
      };
      this.photos.push(photo);
      return photo;
    }),
  };
}

export const project = (localId: string, remoteId: string | null = null): LocalProject => ({
  localId,
  name: `Project ${localId}`,
  remoteId,
  createdAt: '2026-12-01T00:00:00Z',
});

export const photo = (localId: string, projectLocalId: string, extra: Partial<LocalPhoto> = {}): LocalPhoto => ({
  localId,
  projectLocalId,
  fileName: `${localId}.jpg`,
  mimeType: 'image/jpeg',
  localUri: `app://photos/${localId}.jpg`,
  location: null,
  status: 'pending',
  remoteId: null,
  error: null,
  createdAt: '2026-12-01T00:00:00Z',
  ...extra,
});
