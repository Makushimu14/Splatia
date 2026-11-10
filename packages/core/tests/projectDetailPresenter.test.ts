import { describe, expect, it, vi } from 'vitest';
import {
  ProjectDetailPresenter,
  type PickedPhoto,
  type ProjectDetailApi,
} from '../src/projectDetailPresenter';
import type { Job, Photo } from '../src/types';

const picked = (name: string, withGps = false): PickedPhoto => ({
  file: { uri: `file:///${name}`, name, type: 'image/jpeg' },
  location: withGps ? { latitude: 1, longitude: 2 } : null,
});

const job = (status: Job['status'], progress = 0): Job => ({
  id: 'j',
  projectId: 'p',
  status,
  progress,
});

function makeApi(overrides: Partial<ProjectDetailApi> = {}): ProjectDetailApi {
  return {
    uploadPhoto: vi.fn(async (): Promise<Photo> => ({ id: 'x', projectId: 'p', filename: 'f' })),
    startJob: vi.fn(async () => job('queued')),
    getJob: vi.fn(async () => job('running', 0.5)),
    ...overrides,
  };
}

describe('ProjectDetailPresenter', () => {
  it('queues picked photos as pending and remembers which have GPS', () => {
    const presenter = new ProjectDetailPresenter(makeApi(), 'p');
    presenter.addPhotos([picked('a.jpg', true), picked('b.jpg')]);
    expect(presenter.getState().items).toMatchObject([
      { name: 'a.jpg', hasGps: true, status: 'pending' },
      { name: 'b.jpg', hasGps: false, status: 'pending' },
    ]);
  });

  it('tells the user which photos were skipped for their format', () => {
    const presenter = new ProjectDetailPresenter(makeApi(), 'p');
    presenter.addPhotos([picked('a.jpg')], ['IMG_1.HEIC', 'IMG_2.HEIC']);
    expect(presenter.getState().items).toHaveLength(1);
    expect(presenter.getState().error).toBe(
      '2 photos skipped (unsupported format, only JPEG and PNG): IMG_1.HEIC, IMG_2.HEIC',
    );
    presenter.addPhotos([picked('b.jpg')]);
    expect(presenter.getState().error).toBe('');
  });

  it('uploads every photo with its location and marks them done', async () => {
    const api = makeApi();
    const presenter = new ProjectDetailPresenter(api, 'p');
    const a = picked('a.jpg', true);
    presenter.addPhotos([a, picked('b.jpg')]);
    await presenter.uploadAll();
    expect(api.uploadPhoto).toHaveBeenNthCalledWith(1, 'p', a.file, a.location);
    expect(api.uploadPhoto).toHaveBeenNthCalledWith(2, 'p', expect.anything(), null);
    expect(presenter.getState().items.map((i) => i.status)).toEqual(['done', 'done']);
    expect(presenter.getState().uploading).toBe(false);
  });

  it('uploads sequentially, one photo at a time', async () => {
    let running = 0;
    let maxRunning = 0;
    const api = makeApi({
      uploadPhoto: async () => {
        running++;
        maxRunning = Math.max(maxRunning, running);
        await Promise.resolve();
        running--;
        return { id: 'x', projectId: 'p', filename: 'f' };
      },
    });
    const presenter = new ProjectDetailPresenter(api, 'p');
    presenter.addPhotos([picked('a.jpg'), picked('b.jpg'), picked('c.jpg')]);
    await presenter.uploadAll();
    expect(maxRunning).toBe(1);
  });

  it('keeps going when one photo fails and retries only the failed ones', async () => {
    const uploadPhoto = vi
      .fn()
      .mockRejectedValueOnce(new Error('Cannot reach the server'))
      .mockResolvedValue({ id: 'x', projectId: 'p', filename: 'f' });
    const presenter = new ProjectDetailPresenter(makeApi({ uploadPhoto }), 'p');
    presenter.addPhotos([picked('a.jpg'), picked('b.jpg')]);

    await presenter.uploadAll();
    expect(presenter.getState().items).toMatchObject([
      { status: 'error', error: 'Cannot reach the server' },
      { status: 'done' },
    ]);

    await presenter.uploadAll();
    expect(uploadPhoto).toHaveBeenCalledTimes(3); // 2 first pass + 1 retry
    expect(presenter.getState().items.map((i) => i.status)).toEqual(['done', 'done']);
  });

  it('ignores a second uploadAll while one is running', async () => {
    let release!: () => void;
    const uploadPhoto = vi.fn(
      () =>
        new Promise<Photo>((resolve) => {
          release = () => resolve({ id: 'x', projectId: 'p', filename: 'f' });
        }),
    );
    const presenter = new ProjectDetailPresenter(makeApi({ uploadPhoto }), 'p');
    presenter.addPhotos([picked('a.jpg')]);
    const first = presenter.uploadAll();
    await presenter.uploadAll();
    release();
    await first;
    expect(uploadPhoto).toHaveBeenCalledTimes(1);
  });

  it('starts the generation and stores the job', async () => {
    const presenter = new ProjectDetailPresenter(makeApi(), 'p');
    await presenter.startJob();
    expect(presenter.getState().job?.status).toBe('queued');
  });

  it('reports why the generation cannot start', async () => {
    const presenter = new ProjectDetailPresenter(
      makeApi({
        startJob: async () => {
          throw new Error('at least 3 photos are required');
        },
      }),
      'p',
    );
    await presenter.startJob();
    expect(presenter.getState()).toMatchObject({
      job: null,
      error: 'at least 3 photos are required',
    });
  });

  it('refreshes the job progress', async () => {
    const presenter = new ProjectDetailPresenter(makeApi(), 'p');
    await presenter.refreshJob();
    expect(presenter.getState().job).toMatchObject({ status: 'running', progress: 0.5 });
  });
});
