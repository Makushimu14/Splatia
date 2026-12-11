import type { ApiClient } from '../apiClient';
import { StatefulPresenter } from '../presenter';
import type { Job, Quality } from '../types';
import {
  createLocalId,
  type LocalPhoto,
  type LocalProject,
  type LocalStore,
  type PhotoFileStore,
  type PickedPhoto,
} from './model';
import { splitDuplicates } from './duplicates';
import type { SyncService } from './syncService';

export type JobApi = Pick<ApiClient, 'startJob' | 'getJob'>;

/** Runs `task` after `ms` milliseconds; returns a function that cancels it. */
export type Scheduler = (task: () => void, ms: number) => () => void;

const timeoutScheduler: Scheduler = (task, ms) => {
  const handle = setTimeout(task, ms);
  return () => clearTimeout(handle);
};

/** How often a running generation is checked. */
export const JOB_POLL_MS = 3000;

function isActive(job: Job | null): boolean {
  return job?.status === 'queued' || job?.status === 'running';
}

/** Photos being added: `total` is 0 while the phone is still preparing the picked photos. */
export interface AddProgress {
  done: number;
  total: number;
}

/** What the photo picker hands over (photos it can use, names of those it left out). */
export interface PickedBatch {
  photos: PickedPhoto[];
  skipped: string[];
}

export interface ProjectState {
  project: LocalProject | null;
  photos: LocalPhoto[];
  busy: boolean;
  /** Set while photos are being added, for a progress indicator. */
  adding: AddProgress | null;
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
    private readonly schedule: Scheduler = timeoutScheduler,
  ) {
    super({
      project: null,
      photos: [],
      busy: false,
      adding: null,
      job: null,
      message: '',
      error: '',
    });
  }

  private cancelPoll: (() => void) | null = null;
  private watching = false;

  async load(): Promise<void> {
    const project = await this.store.getProject(this.projectLocalId);
    const photos = await this.store.listPhotos(this.projectLocalId);
    photos.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    this.update({ project, photos });
  }

  /**
   * Opens the picker, then adds what was chosen. The progress shows from the start: phones
   * convert the photos (HEIF to JPEG) after the picker closes, which can take a while.
   */
  async pickAndAdd(pick: () => Promise<PickedBatch>): Promise<void> {
    if (this.getState().busy) return;
    this.update({ busy: true, adding: { done: 0, total: 0 }, error: '', message: '' });
    let batch: PickedBatch;
    try {
      batch = await pick();
    } catch (error) {
      this.update({ busy: false, adding: null, error: messageOf(error, 'Could not open the photos') });
      return;
    }
    if (batch.photos.length === 0 && batch.skipped.length === 0) {
      this.update({ busy: false, adding: null });
      return;
    }
    await this.addPhotos(batch.photos, batch.skipped);
  }

  /**
   * Keeps a copy of each picked photo on the phone and records it as waiting to be sent.
   * Photos the project already has are left out. Works without network.
   */
  async addPhotos(picked: PickedPhoto[], skipped: string[] = []): Promise<void> {
    const { fresh, duplicates } = splitDuplicates(picked, await this.store.listPhotos(this.projectLocalId));
    this.update({ busy: true, adding: { done: 0, total: fresh.length }, error: '', message: '' });
    let added = 0;
    const failures: string[] = [];
    for (const photo of fresh) {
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
          sourceKey: photo.sourceKey ?? null,
        });
        added++;
      } catch (error) {
        failures.push(`${photo.file.name} (${messageOf(error, 'copy failed')})`);
      }
      this.update({ adding: { done: added + failures.length, total: fresh.length } });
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
    const notes: string[] = [];
    if (added > 0) notes.push(`${plural(added, 'photo')} saved on the phone, ready to send`);
    if (duplicates.length > 0) {
      notes.push(
        `${plural(duplicates.length, 'photo')} already in the project, not added again: ` +
          duplicates.join(', '),
      );
    }
    this.update({ busy: false, adding: null, message: notes.join('\n'), error: problems.join('\n') });
  }

  /** Removes a photo from the project (on the server too once it has been sent). */
  async deletePhoto(photoLocalId: string): Promise<void> {
    if (this.getState().busy) return;
    this.update({ busy: true, error: '', message: '' });
    try {
      await this.sync.deletePhoto(this.projectLocalId, photoLocalId);
    } catch (error) {
      this.update({ error: messageOf(error, 'Could not delete the photo') });
    }
    await this.load();
    this.update({ busy: false });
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

  async startJob(quality: Quality = 'final'): Promise<void> {
    await this.withRemoteProject(async (api, remoteId) => {
      this.update({ job: await api.startJob(remoteId, quality) });
    }, 'Could not start the generation');
    this.pollWhileActive();
  }

  async refreshJob(): Promise<void> {
    await this.withRemoteProject(async (api, remoteId) => {
      this.update({ job: await api.getJob(remoteId) });
    }, 'Could not read the job status');
    this.pollWhileActive();
  }

  /**
   * While the screen is open: shows the last generation and keeps its status up to date
   * until it ends. Silent: no generation yet, or no network, is not an error here.
   */
  async watchJob(): Promise<void> {
    this.watching = true;
    const project = await this.store.getProject(this.projectLocalId);
    const api = this.jobs();
    if (project?.remoteId == null || api === null) return;
    try {
      this.update({ job: await api.getJob(project.remoteId) });
    } catch {
      return;
    }
    this.pollWhileActive();
  }

  /** Stops the automatic checks (screen closed). */
  stopWatching(): void {
    this.watching = false;
    this.cancelPoll?.();
    this.cancelPoll = null;
  }

  private pollWhileActive(): void {
    this.cancelPoll?.();
    this.cancelPoll = null;
    if (!this.watching || !isActive(this.getState().job)) return;
    this.cancelPoll = this.schedule(() => {
      this.cancelPoll = null;
      void this.refreshJob();
    }, JOB_POLL_MS);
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
