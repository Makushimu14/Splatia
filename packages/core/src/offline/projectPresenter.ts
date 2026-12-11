import type { ApiClient } from '../apiClient';
import { StatefulPresenter } from '../presenter';
import type { Job } from '../types';
import {
  createLocalId,
  type LocalPhoto,
  type LocalProject,
  type LocalStore,
  type PhotoFileStore,
  type PickedPhoto,
} from './model';
import type { SyncService } from './syncService';

export type JobApi = Pick<ApiClient, 'startJob' | 'getJob'>;

export interface ProjectState {
  project: LocalProject | null;
  photos: LocalPhoto[];
  busy: boolean;
  job: Job | null;
  message: string;
  error: string;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

/** One project: add photos offline, send them later, follow the generation. */
export class ProjectPresenter extends StatefulPresenter<ProjectState> {
  constructor(
    private readonly projectLocalId: string,
    private readonly store: LocalStore,
    private readonly files: PhotoFileStore,
    private readonly sync: SyncService,
    private readonly jobs: () => JobApi | null,
    private readonly newId: () => string = createLocalId,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {
    super({ project: null, photos: [], busy: false, job: null, message: '', error: '' });
  }

  async load(): Promise<void> {
    const project = await this.store.getProject(this.projectLocalId);
    const photos = await this.store.listPhotos(this.projectLocalId);
    photos.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    this.update({ project, photos });
  }

  /**
   * Keeps a copy of each picked photo on the phone and records it as waiting to be sent.
   * Works without network.
   */
  async addPhotos(picked: PickedPhoto[], skipped: string[] = []): Promise<void> {
    this.update({ busy: true, error: '', message: '' });
    let added = 0;
    const failures: string[] = [];
    for (const photo of picked) {
      const localId = this.newId();
      try {
        const localUri = await this.files.importPhoto(photo.file.uri, localId, photo.file.name);
        await this.store.savePhoto({
          localId,
          projectLocalId: this.projectLocalId,
          fileName: photo.file.name,
          mimeType: photo.file.type,
          localUri,
          location: photo.location,
          status: 'pending',
          remoteId: null,
          error: null,
          createdAt: this.now(),
        });
        added++;
      } catch (error) {
        failures.push(`${photo.file.name} (${messageOf(error, 'copy failed')})`);
      }
    }
    await this.load();
    const problems: string[] = [];
    if (skipped.length > 0) {
      problems.push(
        `${plural(skipped.length, 'photo')} skipped (unsupported format, only JPEG and PNG): ` +
          skipped.join(', '),
      );
    }
    if (failures.length > 0) problems.push(`Could not keep: ${failures.join(', ')}`);
    this.update({
      busy: false,
      message: added > 0 ? `${plural(added, 'photo')} saved on the phone, ready to send` : '',
      error: problems.join('\n'),
    });
  }

  /** Sends every photo still waiting. Failed ones stay in the list and can be retried. */
  async sendWaiting(): Promise<void> {
    if (this.getState().busy) return;
    this.update({ busy: true, error: '', message: '' });
    try {
      const summary = await this.sync.uploadPending(this.projectLocalId, () => void this.load());
      await this.load();
      this.update({
        message: `${plural(summary.uploaded, 'photo')} sent`,
        error: summary.failed > 0 ? `${plural(summary.failed, 'photo')} could not be sent` : '',
      });
    } catch (error) {
      this.update({ error: messageOf(error, 'Could not send the photos') });
    }
    this.update({ busy: false });
  }

  /**
   * Shows which photos the server already has. Needs the network.
   * `quiet`: for an automatic check (screen opening), where being offline is normal.
   */
  async refreshFromServer(quiet = false): Promise<void> {
    try {
      await this.sync.pullProjectPhotos(this.projectLocalId);
      if (!quiet) this.update({ error: '' });
    } catch (error) {
      if (!quiet) this.update({ error: messageOf(error, 'Could not reach the server') });
    }
    await this.load();
  }

  async startJob(): Promise<void> {
    await this.withRemoteProject(async (api, remoteId) => {
      this.update({ job: await api.startJob(remoteId) });
    }, 'Could not start the generation');
  }

  async refreshJob(): Promise<void> {
    await this.withRemoteProject(async (api, remoteId) => {
      this.update({ job: await api.getJob(remoteId) });
    }, 'Could not read the job status');
  }

  private async withRemoteProject(
    action: (api: JobApi, remoteId: string) => Promise<void>,
    fallback: string,
  ): Promise<void> {
    const project = await this.store.getProject(this.projectLocalId);
    const api = this.jobs();
    if (project?.remoteId == null) {
      this.update({ error: 'Send the photos first: the project is not on the server yet' });
      return;
    }
    if (api === null) {
      this.update({ error: 'Set the server address and access token in Settings first' });
      return;
    }
    try {
      await action(api, project.remoteId);
      this.update({ error: '' });
    } catch (error) {
      this.update({ error: messageOf(error, fallback) });
    }
  }
}
