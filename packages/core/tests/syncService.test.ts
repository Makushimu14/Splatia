import { beforeEach, describe, expect, it } from 'vitest';
import { SyncService } from '../src/offline/syncService';
import { FakeServer, MemoryFiles, MemoryStore, photo, project } from './offlineFakes';

let store: MemoryStore;
let files: MemoryFiles;
let server: FakeServer;
let sync: SyncService;

beforeEach(() => {
  store = new MemoryStore();
  files = new MemoryFiles();
  server = new FakeServer();
  sync = new SyncService(store, files, () => server.api);
});

async function addPhoto(localId: string, projectLocalId = 'a') {
  const p = photo(localId, projectLocalId);
  files.files.add(p.localUri!);
  await store.savePhoto(p);
  return p;
}

describe('SyncService.uploadPending', () => {
  it('creates the project on the server with its local id, then sends the photos', async () => {
    await store.saveProject(project('a'));
    await addPhoto('x');
    await addPhoto('y');

    expect(await sync.uploadPending('a')).toEqual({ uploaded: 2, failed: 0 });

    expect(server.projects).toHaveLength(1);
    expect(server.projects[0]?.clientId).toBe('a');
    expect((await store.getProject('a'))?.remoteId).toBe(server.projects[0]?.id);
    expect(server.photos.map((p) => p.clientId)).toEqual(['x', 'y']);
  });

  it('marks photos uploaded and frees the phone copy', async () => {
    await store.saveProject(project('a'));
    const p = await addPhoto('x');
    await sync.uploadPending('a');
    const saved = store.photos.get('x');
    expect(saved).toMatchObject({ status: 'uploaded', localUri: null, error: null });
    expect(saved?.remoteId).toBe(server.photos[0]?.id);
    expect(files.files.has(p.localUri!)).toBe(false);
  });

  it('keeps going after a failure and records the reason on the photo', async () => {
    await store.saveProject(project('a'));
    await addPhoto('x');
    await addPhoto('y');
    server.failUploadsOf.add('x.jpg');

    expect(await sync.uploadPending('a')).toEqual({ uploaded: 1, failed: 1 });
    expect(store.photos.get('x')).toMatchObject({ status: 'failed', error: 'file: Field required (422)' });
    // The copy is kept so it can be sent again.
    expect(files.files.has('app://photos/x.jpg')).toBe(true);
  });

  it('sends a failed photo again on the next call, never twice once uploaded', async () => {
    await store.saveProject(project('a'));
    await addPhoto('x');
    server.failUploadsOf.add('x.jpg');
    await sync.uploadPending('a');
    server.failUploadsOf.clear();

    expect(await sync.uploadPending('a')).toEqual({ uploaded: 1, failed: 0 });
    expect(await sync.uploadPending('a')).toEqual({ uploaded: 0, failed: 0 });
    expect(server.photos).toHaveLength(1);
  });

  it('does not duplicate a photo the server got before the connection dropped', async () => {
    await store.saveProject(project('a'));
    await addPhoto('x');
    await sync.uploadPending('a');
    // Simulate a lost answer: the phone still thinks it is waiting.
    await store.savePhoto({ ...store.photos.get('x')!, status: 'failed', localUri: 'app://photos/x.jpg' });

    await sync.uploadPending('a');
    expect(server.photos).toHaveLength(1);
  });

  it('fails a photo whose copy disappeared instead of crashing', async () => {
    await store.saveProject(project('a'));
    await store.savePhoto(photo('x', 'a', { localUri: null }));
    expect(await sync.uploadPending('a')).toEqual({ uploaded: 0, failed: 1 });
    expect(store.photos.get('x')?.error).toBe('The copy of this photo is missing on the phone');
  });

  it('reports a missing server configuration clearly', async () => {
    sync = new SyncService(store, files, () => null);
    await store.saveProject(project('a'));
    await expect(sync.uploadPending('a')).rejects.toThrow(/Settings/);
  });

  it('leaves everything waiting when the server cannot be reached', async () => {
    await store.saveProject(project('a'));
    await addPhoto('x');
    server.offline = true;
    await expect(sync.uploadPending('a')).rejects.toThrow(/Cannot reach the server/);
    expect(store.photos.get('x')?.status).toBe('pending');
    expect((await store.getProject('a'))?.remoteId).toBeNull();
  });

  it('calls the progress callback after each photo', async () => {
    await store.saveProject(project('a'));
    await addPhoto('x');
    await addPhoto('y');
    let calls = 0;
    await sync.uploadPending('a', () => calls++);
    expect(calls).toBe(2);
  });
});

describe('SyncService.pullFromServer', () => {
  it('restores projects and photos the phone does not have (e.g. after a reinstall)', async () => {
    const remote = await server.api.createProject('Train');
    await server.api.uploadPhoto(remote.id, { uri: 'u', name: 'IMG_1.jpg', type: 'image/jpeg' }, { latitude: 1, longitude: 2 });

    await sync.pullFromServer();

    const [restored] = await store.listProjects();
    expect(restored).toMatchObject({ name: 'Train', remoteId: remote.id, localId: `srv-${remote.id}` });
    const [restoredPhoto] = await store.listPhotos(restored!.localId);
    expect(restoredPhoto).toMatchObject({
      fileName: 'IMG_1.jpg',
      status: 'uploaded',
      localUri: null,
      location: { latitude: 1, longitude: 2 },
    });
  });

  it('matches by clientId instead of creating duplicates', async () => {
    await store.saveProject(project('a'));
    await addPhoto('x');
    await sync.uploadPending('a');

    await sync.pullFromServer();
    await sync.pullFromServer();

    expect(await store.listProjects()).toHaveLength(1);
    expect(await store.listPhotos('a')).toHaveLength(1);
  });

  it('marks as uploaded a photo the server has but the phone believed failed', async () => {
    await store.saveProject(project('a'));
    await addPhoto('x');
    await sync.uploadPending('a');
    await store.savePhoto({ ...store.photos.get('x')!, status: 'failed', error: 'timeout' });

    await sync.pullProjectPhotos('a');
    expect(store.photos.get('x')).toMatchObject({ status: 'uploaded', error: null });
  });

  it('keeps photos that are still waiting on the phone', async () => {
    await store.saveProject(project('a', 'p9'));
    await addPhoto('x');
    await sync.pullProjectPhotos('a');
    expect(store.photos.get('x')?.status).toBe('pending');
  });

  it('does nothing for a project that is not on the server yet', async () => {
    await store.saveProject(project('a'));
    await sync.pullProjectPhotos('a');
    expect(server.api.listPhotos).not.toHaveBeenCalled();
  });
});

describe('SyncService.deleteProject', () => {
  it('deletes on the server, then the phone copies and the local records', async () => {
    await store.saveProject(project('a'));
    const p = await addPhoto('x');
    await sync.ensureRemoteProject((await store.getProject('a'))!);
    await sync.deleteProject('a');
    expect(server.projects).toHaveLength(0);
    expect(await store.getProject('a')).toBeNull();
    expect(files.files.has(p.localUri!)).toBe(false);
  });

  it('deletes a project never sent without needing the server', async () => {
    sync = new SyncService(store, files, () => null);
    await store.saveProject(project('a'));
    await sync.deleteProject('a');
    expect(await store.getProject('a')).toBeNull();
  });

  it('keeps everything on the phone if the server deletion fails', async () => {
    await store.saveProject(project('a', 'p1'));
    server.offline = true;
    await expect(sync.deleteProject('a')).rejects.toThrow();
    expect(await store.getProject('a')).not.toBeNull();
  });
});

describe('SyncService.deletePhoto', () => {
  it('deletes a photo already sent on the server, then on the phone', async () => {
    await store.saveProject(project('a'));
    await addPhoto('x');
    await addPhoto('y');
    await sync.uploadPending('a');
    await sync.deletePhoto('a', 'x');
    expect(server.photos.map((p) => p.clientId)).toEqual(['y']);
    expect((await store.listPhotos('a')).map((p) => p.localId)).toEqual(['y']);
  });

  it('deletes a photo still waiting without the server, with its copy', async () => {
    sync = new SyncService(store, files, () => null);
    await store.saveProject(project('a'));
    const p = await addPhoto('x');
    await sync.deletePhoto('a', 'x');
    expect(await store.listPhotos('a')).toEqual([]);
    expect(files.files.has(p.localUri!)).toBe(false);
  });

  it('keeps a sent photo on the phone when the server cannot be reached', async () => {
    await store.saveProject(project('a'));
    await addPhoto('x');
    await sync.uploadPending('a');
    server.offline = true;
    await expect(sync.deletePhoto('a', 'x')).rejects.toThrow('Cannot reach the server');
    expect(await store.listPhotos('a')).toHaveLength(1);
  });

  it('finishes the deletion when the server no longer has the photo', async () => {
    await store.saveProject(project('a'));
    await addPhoto('x');
    await sync.uploadPending('a');
    server.photos.length = 0; // deleted from another phone
    await sync.deletePhoto('a', 'x');
    expect(await store.listPhotos('a')).toEqual([]);
  });

  it('does nothing for an unknown photo', async () => {
    await store.saveProject(project('a'));
    await sync.deletePhoto('a', 'nope');
    expect(server.api.deletePhoto).not.toHaveBeenCalled();
  });
});
