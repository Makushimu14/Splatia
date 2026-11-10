import type { ApiClient } from './apiClient';
import { StatefulPresenter } from './presenter';
import type { GeoPoint, Job, PhotoFile } from './types';

export type ProjectDetailApi = Pick<ApiClient, 'uploadPhoto' | 'startJob' | 'getJob'>;

/** A photo chosen by the user, with its (optional) GPS position. */
export interface PickedPhoto {
  file: PhotoFile;
  location: GeoPoint | null;
}

export type UploadStatus = 'pending' | 'uploading' | 'done' | 'error';

export interface UploadItem {
  id: number;
  name: string;
  hasGps: boolean;
  status: UploadStatus;
  error: string;
}

export interface ProjectDetailState {
  items: UploadItem[];
  uploading: boolean;
  job: Job | null;
  error: string;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Project screen: queue photos, upload them one by one, start and follow the job. */
export class ProjectDetailPresenter extends StatefulPresenter<ProjectDetailState> {
  private readonly photos = new Map<number, PickedPhoto>();
  private nextId = 1;

  constructor(
    private readonly api: ProjectDetailApi,
    private readonly projectId: string,
  ) {
    super({ items: [], uploading: false, job: null, error: '' });
  }

  /** @param skipped names of the photos left out (unsupported format), reported to the user. */
  addPhotos(picked: PickedPhoto[], skipped: string[] = []): void {
    const added: UploadItem[] = picked.map((photo) => {
      const id = this.nextId++;
      this.photos.set(id, photo);
      return {
        id,
        name: photo.file.name,
        hasGps: photo.location !== null,
        status: 'pending',
        error: '',
      };
    });
    const error =
      skipped.length === 0
        ? ''
        : `${skipped.length} photo${skipped.length === 1 ? '' : 's'} skipped (unsupported format, ` +
          `only JPEG and PNG): ${skipped.join(', ')}`;
    this.update({ items: [...this.getState().items, ...added], error });
  }

  /** Uploads every pending or failed photo, sequentially (mobile connections are fragile). */
  async uploadAll(): Promise<void> {
    if (this.getState().uploading) return;
    this.update({ uploading: true, error: '' });
    const todo = this.getState().items.filter((i) => i.status === 'pending' || i.status === 'error');
    for (const item of todo) {
      await this.uploadOne(item.id);
    }
    this.update({ uploading: false });
  }

  async startJob(): Promise<void> {
    try {
      this.update({ job: await this.api.startJob(this.projectId), error: '' });
    } catch (error) {
      this.update({ error: messageOf(error, 'Could not start the generation') });
    }
  }

  async refreshJob(): Promise<void> {
    try {
      this.update({ job: await this.api.getJob(this.projectId), error: '' });
    } catch (error) {
      this.update({ error: messageOf(error, 'Could not read the job status') });
    }
  }

  private async uploadOne(id: number): Promise<void> {
    const photo = this.photos.get(id);
    if (!photo) return;
    this.setItem(id, { status: 'uploading', error: '' });
    try {
      await this.api.uploadPhoto(this.projectId, photo.file, photo.location);
      this.setItem(id, { status: 'done' });
      this.photos.delete(id);
    } catch (error) {
      this.setItem(id, { status: 'error', error: messageOf(error, 'Upload failed') });
    }
  }

  private setItem(id: number, patch: Partial<UploadItem>): void {
    this.update({
      items: this.getState().items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  }
}
