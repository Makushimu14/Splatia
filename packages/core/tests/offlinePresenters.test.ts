import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PickedPhoto } from '../src/offline/model';
import { JOB_POLL_MS, ProjectPresenter, type JobApi } from '../src/offline/projectPresenter';
import { ProjectsPresenter } from '../src/offline/projectsPresenter';
import { SyncService } from '../src/offline/syncService';
import type { Job } from '../src/types';
import { FakeServer, MemoryFiles, MemoryStore, photo, project } from './offlineFakes';

let store: MemoryStore;
let files: MemoryFiles;
let server: FakeServer;
let sync: SyncService;
let ids: number;
const newId = () => `id${++ids}`;
let clock: number;
const now = () => new Date(Date.UTC(2026, 11, 1, 0, 0, clock++)).toISOString();

beforeEach(() => {
  store = new MemoryStore();
  files = new MemoryFiles();
  server = new FakeServer();
  sync = new SyncService(store, files, () => server.api);
  ids = 0;
  clock = 0;
});

const picked = (name: string, gps = false): PickedPhoto => ({
  file: { uri: `file:///cache/${name}`, name, type: 'image/jpeg' },
  location: gps ? { latitude: 1, longitude: 2 } : null,
});

describe('ProjectsPresenter', () => {
  it('creates a project on the phone only, without network', async () => {
    server.offline = true;
    const presenter = new ProjectsPresenter(store, sync, newId, now);
    const created = await presenter.create('  Train  ');
    expect(created).toMatchObject({ localId: 'id1', name: 'Train', remoteId: null });
    expect(server.api.createProject).not.toHaveBeenCalled();
    expect(presenter.getState().projects.map((s) => s.project.name)).toEqual(['Train']);
  });

  it('refuses an empty name', async () => {
    const presenter = new ProjectsPresenter(store, sync, newId, now);
    expect(await presenter.create('   ')).toBeNull();
    expect(presenter.getState().error).toBe('Project name is required');
  });

  it('lists newest first with photo and waiting counts', async () => {
    const presenter = new ProjectsPresenter(store, sync, newId, now);
    await presenter.create('Old');
    await presenter.create('New');
    await store.savePhoto(photo('x', 'id1'));
    await store.savePhoto(photo('y', 'id1', { status: 'uploaded' }));
    await presenter.load();
    expect(presenter.getState().projects).toMatchObject([
      { project: { name: 'New' }, photoCount: 0, waitingCount: 0 },
      { project: { name: 'Old' }, photoCount: 2, waitingCount: 1 },
    ]);
  });

  it('refreshes from the server and reports when it is unreachable', async () => {
    await server.api.createProject('From server');
    const presenter = new ProjectsPresenter(store, sync, newId, now);
    await presenter.refreshFromServer();
    expect(presenter.getState().projects.map((s) => s.project.name)).toEqual(['From server']);

    server.offline = true;
    await presenter.refreshFromServer();
    expect(presenter.getState()).toMatchObject({ syncing: false, error: expect.stringMatching(/Cannot reach/) });
    // What the phone has is still shown.
    expect(presenter.getState().projects).toHaveLength(1);
  });

  it('removes a project and reports a failure', async () => {
    const presenter = new ProjectsPresenter(store, sync, newId, now);
    await store.saveProject(project('a', 'p1'));
    server.offline = true;
    await presenter.remove('a');
    expect(presenter.getState().error).toMatch(/Cannot reach/);
    server.offline = false;
    await presenter.remove('a');
    expect(presenter.getState().projects).toHaveLength(0);
  });
});

describe('ProjectPresenter', () => {
  const jobs = (overrides: Partial<JobApi> = {}): JobApi => ({
    startJob: vi.fn(async (): Promise<Job> => ({ id: 'j', projectId: 'p1', status: 'queued', progress: 0 })),
    getJob: vi.fn(async (): Promise<Job> => ({ id: 'j', projectId: 'p1', status: 'running', progress: 0.4 })),
    ...overrides,
  });

  function makePresenter(jobApi: JobApi | null = jobs()) {
    return new ProjectPresenter('a', store, files, sync, () => jobApi, newId, now);
  }

  beforeEach(async () => {
    await store.saveProject(project('a'));
  });

  it('keeps picked photos on the phone as waiting, without network', async () => {
    server.offline = true;
    const presenter = makePresenter();
    await presenter.addPhotos([picked('a.jpg', true), picked('b.jpg')]);
    const { photos, message } = presenter.getState();
    expect(photos).toMatchObject([
      { fileName: 'a.jpg', status: 'pending', location: { latitude: 1, longitude: 2 } },
      { fileName: 'b.jpg', status: 'pending', location: null },
    ]);
    expect(photos.every((p) => p.localUri !== null && files.files.has(p.localUri))).toBe(true);
    expect(message).toBe('2 photos saved on the phone, ready to send');
  });

  it('reports skipped formats and photos it could not copy, keeping the others', async () => {
    files.failOn = 'b.jpg';
    const presenter = makePresenter();
    await presenter.addPhotos([picked('a.jpg'), picked('b.jpg')], ['IMG.HEIC']);
    expect(presenter.getState().photos.map((p) => p.fileName)).toEqual(['a.jpg']);
    expect(presenter.getState().error).toBe(
      '1 photo skipped (unsupported format, only JPEG and PNG): IMG.HEIC\nCould not keep: b.jpg (disk full)',
    );
  });

  it('sends the waiting photos and summarises the result', async () => {
    const presenter = makePresenter();
    await presenter.addPhotos([picked('a.jpg'), picked('b.jpg')]);
    server.failUploadsOf.add('b.jpg');
    await presenter.sendWaiting();
    expect(presenter.getState()).toMatchObject({
      busy: false,
      message: '1 photo sent',
      error: '1 photo could not be sent',
    });
    expect(presenter.getState().photos.map((p) => p.status)).toEqual(['uploaded', 'failed']);
  });

  it('explains why nothing was sent when the server is unreachable', async () => {
    const presenter = makePresenter();
    await presenter.addPhotos([picked('a.jpg')]);
    server.offline = true;
    await presenter.sendWaiting();
    expect(presenter.getState()).toMatchObject({ busy: false, error: expect.stringMatching(/Cannot reach/) });
    expect(presenter.getState().photos[0]?.status).toBe('pending');
  });

  it('ignores a second send while one is running', async () => {
    const presenter = makePresenter();
    await presenter.addPhotos([picked('a.jpg')]);
    const first = presenter.sendWaiting();
    await presenter.sendWaiting();
    await first;
    expect(server.api.uploadPhoto).toHaveBeenCalledTimes(1);
  });

  it('asks to send the photos before starting a generation', async () => {
    const api = jobs();
    const presenter = makePresenter(api);
    await presenter.startJob();
    expect(api.startJob).not.toHaveBeenCalled();
    expect(presenter.getState().error).toMatch(/Send the photos first/);
  });

  it('starts and follows the generation with the server id', async () => {
    const api = jobs();
    const presenter = makePresenter(api);
    await presenter.addPhotos([picked('a.jpg')]);
    await presenter.sendWaiting();
    await presenter.startJob();
    const remoteId = (await store.getProject('a'))?.remoteId;
    expect(api.startJob).toHaveBeenCalledWith(remoteId, 'final');
    await presenter.refreshJob();
    expect(presenter.getState().job).toMatchObject({ status: 'running', progress: 0.4 });
  });

  it('reports a job error and a missing configuration', async () => {
    await store.saveProject(project('a', 'p1'));
    const failing = makePresenter(jobs({ startJob: async () => { throw new Error('at least 3 photos are required'); } }));
    await failing.startJob();
    expect(failing.getState().error).toBe('at least 3 photos are required');

    const unconfigured = makePresenter(null);
    await unconfigured.refreshJob();
    expect(unconfigured.getState().error).toMatch(/Settings/);
  });

  it('asks the server for the chosen quality', async () => {
    const api = jobs();
    const presenter = makePresenter(api);
    await presenter.addPhotos([picked('a.jpg')]);
    await presenter.sendWaiting();
    await presenter.startJob('fast');
    const remoteId = (await store.getProject('a'))!.remoteId;
    expect(api.startJob).toHaveBeenCalledWith(remoteId, 'fast');
    presenter.stopWatching();
  });

  it('leaves out photos the project already has, and says so', async () => {
    const presenter = makePresenter();
    await presenter.addPhotos([{ ...picked('a.jpg'), sourceKey: 'k1' }]);
    await presenter.addPhotos([
      { ...picked('a-again.jpg'), sourceKey: 'k1' },
      { ...picked('b.jpg'), sourceKey: 'k2' },
    ]);
    const { photos, message } = presenter.getState();
    expect(photos.map((p) => p.fileName)).toEqual(['a.jpg', 'b.jpg']);
    expect(photos[0]?.sourceKey).toBe('k1');
    expect(message).toBe(
      '1 photo saved on the phone, ready to send\n1 photo already in the project, not added again: a-again.jpg',
    );
  });

  it('reports progress while adding, then clears it', async () => {
    const presenter = makePresenter();
    const seen: string[] = [];
    presenter.subscribe((s) => {
      if (s.adding) seen.push(`${s.adding.done}/${s.adding.total}`);
    });
    await presenter.addPhotos([picked('a.jpg'), picked('b.jpg'), picked('c.jpg')]);
    expect([...new Set(seen)]).toEqual(['0/3', '1/3', '2/3', '3/3']);
    expect(presenter.getState()).toMatchObject({ adding: null, busy: false });
  });

  it('shows the preparation from the moment the picker opens', async () => {
    const presenter = makePresenter();
    let release: (batch: { photos: PickedPhoto[]; skipped: string[] }) => void = () => {};
    const done = presenter.pickAndAdd(() => new Promise((resolve) => (release = resolve)));
    expect(presenter.getState()).toMatchObject({ busy: true, adding: { done: 0, total: 0 } });
    release({ photos: [picked('a.jpg')], skipped: [] });
    await done;
    expect(presenter.getState()).toMatchObject({ busy: false, adding: null });
    expect(presenter.getState().photos).toHaveLength(1);
  });

  it('a cancelled or failed pick leaves everything as it was', async () => {
    const presenter = makePresenter();
    await presenter.pickAndAdd(async () => ({ photos: [], skipped: [] }));
    expect(presenter.getState()).toMatchObject({ busy: false, adding: null, message: '', error: '' });
    await presenter.pickAndAdd(async () => {
      throw new Error('No access to the photos');
    });
    expect(presenter.getState()).toMatchObject({ busy: false, adding: null, error: 'No access to the photos' });
  });

  it('deletes a photo and refreshes the list', async () => {
    const presenter = makePresenter();
    await presenter.addPhotos([picked('a.jpg'), picked('b.jpg')]);
    const [first] = presenter.getState().photos;
    await presenter.deletePhoto(first!.localId);
    expect(presenter.getState().photos.map((p) => p.fileName)).toEqual(['b.jpg']);
    expect(presenter.getState().busy).toBe(false);
  });

  it('explains why a sent photo could not be deleted', async () => {
    const presenter = makePresenter();
    await presenter.addPhotos([picked('a.jpg')]);
    await presenter.sendWaiting();
    server.offline = true;
    await presenter.deletePhoto(presenter.getState().photos[0]!.localId);
    expect(presenter.getState().photos).toHaveLength(1);
    expect(presenter.getState().error).toContain('Cannot reach the server');
  });

  describe('following the generation', () => {
    type Task = { run: () => void; ms: number; cancelled: boolean };
    let tasks: Task[];
    const scheduler = (run: () => void, ms: number) => {
      const task = { run, ms, cancelled: false };
      tasks.push(task);
      return () => {
        task.cancelled = true;
      };
    };
    const runPending = async () => {
      const due = tasks.filter((t) => !t.cancelled);
      tasks = [];
      due.forEach((t) => t.run());
      await new Promise((r) => setTimeout(r, 0));
    };
    const job = (status: Job['status'], progress = 0): Job => ({ id: 'j', projectId: 'p1', status, progress });

    beforeEach(async () => {
      tasks = [];
      await store.saveProject(project('a', 'p1'));
    });

    function watched(api: JobApi) {
      return new ProjectPresenter('a', store, files, sync, () => api, newId, now, scheduler);
    }

    it('checks again every few seconds until the generation ends', async () => {
      const statuses = [job('running', 0.5), job('succeeded', 1)];
      const api = jobs({
        startJob: vi.fn(async () => job('queued')),
        getJob: vi.fn(async () => statuses.shift()!),
      });
      const presenter = watched(api);
      await presenter.watchJob();
      expect(presenter.getState().job?.status).toBe('running');
      expect(tasks).toHaveLength(1);
      expect(tasks[0]?.ms).toBe(JOB_POLL_MS);

      await runPending();
      expect(presenter.getState().job).toMatchObject({ status: 'succeeded', progress: 1 });
      expect(tasks).toHaveLength(0);
    });

    it('starts following right after the generation is started', async () => {
      const api = jobs({
        startJob: vi.fn(async () => job('queued')),
        getJob: vi.fn(async () => job('succeeded', 1)),
      });
      const presenter = watched(api);
      await presenter.watchJob();
      await presenter.startJob();
      expect(presenter.getState().job?.status).toBe('queued');
      await runPending();
      expect(presenter.getState().job?.status).toBe('succeeded');
    });

    it('stops when the screen is closed', async () => {
      const api = jobs({ getJob: vi.fn(async () => job('running')) });
      const presenter = watched(api);
      await presenter.watchJob();
      presenter.stopWatching();
      expect(tasks.every((t) => t.cancelled)).toBe(true);
      await presenter.refreshJob();
      expect(tasks).toHaveLength(1);
      expect(tasks.at(-1)?.cancelled).toBe(true);
    });

    it('does not poll when the screen is not watching', async () => {
      const presenter = watched(jobs({ getJob: vi.fn(async () => job('running')) }));
      await presenter.refreshJob();
      expect(tasks).toHaveLength(0);
    });

    it('stays silent without a generation or without network', async () => {
      const presenter = watched(jobs({ getJob: async () => { throw new Error('no job for project p1'); } }));
      await presenter.watchJob();
      expect(presenter.getState()).toMatchObject({ job: null, error: '' });
      expect(tasks).toHaveLength(0);
    });

    it('keeps polling through a temporary network error while running', async () => {
      let calls = 0;
      const api = jobs({
        getJob: vi.fn(async () => {
          calls++;
          if (calls === 2) throw new Error('Cannot reach the server');
          return job('running');
        }),
      });
      const presenter = watched(api);
      await presenter.watchJob();
      await runPending();
      expect(presenter.getState().error).toMatch(/Cannot reach/);
      // The last known status is still "running": try again later.
      expect(tasks).toHaveLength(1);
    });
  });

  it('shows the photos already on the server', async () => {
    await store.saveProject(project('a', 'p1'));
    server.projects.push({ id: 'p1', name: 'P', createdAt: '', photoCount: 1, modelAvailable: false });
    server.photos.push({ id: 'ph1', projectId: 'p1', filename: 'old.jpg', clientId: null });
    const presenter = makePresenter();
    await presenter.refreshFromServer();
    expect(presenter.getState().photos).toMatchObject([{ fileName: 'old.jpg', status: 'uploaded' }]);
    expect(presenter.getState().project?.remoteId).toBe('p1');
  });

  it('stays silent when an automatic server check fails, but not when asked', async () => {
    await store.saveProject(project('a', 'p1'));
    server.offline = true;
    const presenter = makePresenter();
    await presenter.refreshFromServer(true);
    expect(presenter.getState().error).toBe('');
    expect(presenter.getState().project?.localId).toBe('a');
    await presenter.refreshFromServer();
    expect(presenter.getState().error).toMatch(/Cannot reach/);
  });
});
