import { beforeEach, describe, expect, it } from 'vitest';
import type { LocalPhoto, LocalProject } from '@splatia/core';
import { MIGRATIONS, migrate } from '../src/storage/migrations';
import { photoCopyName } from '../src/storage/photoCopyName';
import { SqliteLocalStore } from '../src/storage/SqliteLocalStore';
import { NodeSqlDatabase } from './nodeSqlite';

const project = (localId: string, createdAt = '2026-12-01T00:00:00Z'): LocalProject => ({
  localId,
  name: `Project ${localId}`,
  remoteId: null,
  createdAt,
});

const photo = (localId: string, projectLocalId: string, extra: Partial<LocalPhoto> = {}): LocalPhoto => ({
  localId,
  projectLocalId,
  fileName: `${localId}.jpg`,
  mimeType: 'image/jpeg',
  localUri: `file:///photos/${localId}.jpg`,
  location: null,
  status: 'pending',
  remoteId: null,
  error: null,
  createdAt: '2026-12-01T00:00:00Z',
  sourceKey: null,
  ...extra,
});

describe('migrate', () => {
  it('creates the schema and records the version', async () => {
    const db = new NodeSqlDatabase();
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    expect(await db.getFirstAsync('PRAGMA user_version', [])).toEqual({ user_version: MIGRATIONS.length });
  });

  it('runs only the missing migrations and keeps the data', async () => {
    const db = new NodeSqlDatabase();
    await migrate(db);
    await new SqliteLocalStore(db).saveProject(project('a'));
    await migrate(db, [...MIGRATIONS, 'ALTER TABLE projects ADD COLUMN note TEXT']);
    expect(await db.getFirstAsync('PRAGMA user_version', [])).toEqual({ user_version: MIGRATIONS.length + 1 });
    expect(await new SqliteLocalStore(db).getProject('a')).not.toBeNull();
    // Running again changes nothing.
    await migrate(db, [...MIGRATIONS, 'ALTER TABLE projects ADD COLUMN note TEXT']);
  });

  it('leaves the database untouched when a migration fails', async () => {
    const db = new NodeSqlDatabase();
    await migrate(db);
    await expect(migrate(db, [...MIGRATIONS, 'CREATE TABLE x (id TEXT); NOT SQL'])).rejects.toThrow();
    expect(await db.getFirstAsync('PRAGMA user_version', [])).toEqual({ user_version: MIGRATIONS.length });
    expect(await db.getAllAsync("SELECT name FROM sqlite_master WHERE name = 'x'", [])).toEqual([]);
  });
});

describe('SqliteLocalStore', () => {
  let store: SqliteLocalStore;

  beforeEach(async () => {
    const db = new NodeSqlDatabase();
    await migrate(db);
    store = new SqliteLocalStore(db);
  });

  it('saves, lists newest first and updates projects', async () => {
    await store.saveProject(project('old', '2026-12-01T00:00:00Z'));
    await store.saveProject(project('new', '2026-12-02T00:00:00Z'));
    await store.saveProject({ ...project('old', '2026-12-01T00:00:00Z'), remoteId: 'p1', name: 'Renamed' });

    expect((await store.listProjects()).map((p) => p.localId)).toEqual(['new', 'old']);
    expect(await store.getProject('old')).toEqual({
      localId: 'old',
      name: 'Renamed',
      remoteId: 'p1',
      createdAt: '2026-12-01T00:00:00Z',
    });
    expect(await store.getProject('missing')).toBeNull();
  });

  it('round-trips a photo with and without GPS', async () => {
    const withGps = photo('x', 'a', { location: { latitude: 48.5, longitude: 2.25, altitude: 35 } });
    const withoutAltitude = photo('y', 'a', { location: { latitude: 1, longitude: 2, altitude: null } });
    const withoutGps = photo('z', 'a');
    for (const p of [withGps, withoutAltitude, withoutGps]) await store.savePhoto(p);
    expect(await store.listPhotos('a')).toEqual([withGps, withoutAltitude, withoutGps]);
    expect(await store.listPhotos('other')).toEqual([]);
  });

  it('updates the sync state of a photo', async () => {
    await store.savePhoto(photo('x', 'a'));
    await store.savePhoto(photo('x', 'a', { status: 'uploaded', remoteId: 'ph1', localUri: null }));
    expect(await store.listPhotos('a')).toEqual([
      photo('x', 'a', { status: 'uploaded', remoteId: 'ph1', localUri: null }),
    ]);
  });

  it('refuses an unknown status', async () => {
    await expect(store.savePhoto(photo('x', 'a', { status: 'lost' as never }))).rejects.toThrow();
  });

  it('keeps the library key of a photo, and none for older photos', async () => {
    await store.saveProject(project('a'));
    await store.savePhoto(photo('x', 'a', { sourceKey: 'asset:X' }));
    await store.savePhoto(photo('y', 'a'));
    const [x, y] = await store.listPhotos('a');
    expect(x?.sourceKey).toBe('asset:X');
    expect(y?.sourceKey).toBeNull();
  });

  it('deletes one photo only, and accepts one already gone', async () => {
    await store.saveProject(project('a'));
    await store.savePhoto(photo('x', 'a'));
    await store.savePhoto(photo('y', 'a'));
    await store.deletePhoto('x');
    await store.deletePhoto('x');
    expect((await store.listPhotos('a')).map((p) => p.localId)).toEqual(['y']);
  });

  it('adds the library key column to a database made by the first version', async () => {
    const old = new NodeSqlDatabase();
    await migrate(old, MIGRATIONS.slice(0, 1));
    await old.runAsync(
      `INSERT INTO photos (local_id, project_local_id, file_name, mime_type, status, created_at)
       VALUES ('p', 'a', 'IMG_1.jpg', 'image/jpeg', 'uploaded', '2026-12-01')`,
      [],
    );
    await migrate(old);
    const [kept] = await new SqliteLocalStore(old).listPhotos('a');
    expect(kept).toMatchObject({ fileName: 'IMG_1.jpg', sourceKey: null });
  });

  it('deletes a project with its photos only', async () => {
    await store.saveProject(project('a'));
    await store.saveProject(project('b'));
    await store.savePhoto(photo('x', 'a'));
    await store.savePhoto(photo('y', 'b'));
    await store.deleteProject('a');
    expect(await store.getProject('a')).toBeNull();
    expect(await store.listPhotos('a')).toEqual([]);
    expect(await store.listPhotos('b')).toHaveLength(1);
  });

  it('is safe against SQL in names', async () => {
    await store.saveProject({ ...project('a'), name: "Robert'); DROP TABLE projects;--" });
    expect((await store.getProject('a'))?.name).toBe("Robert'); DROP TABLE projects;--");
  });
});

describe('photoCopyName', () => {
  it('prefixes with the local id and keeps safe names', () => {
    expect(photoCopyName('id1', 'IMG_0001.jpg')).toBe('id1-IMG_0001.jpg');
  });

  it('replaces characters that are unsafe in a path', () => {
    expect(photoCopyName('id1', '../été photo/1.jpg')).toBe('id1-__t__photo_1.jpg');
    expect(photoCopyName('id1', '...')).toBe('id1-photo.jpg');
  });

  it('limits the length', () => {
    expect(photoCopyName('id1', `${'a'.repeat(200)}.jpg`)).toHaveLength(4 + 80);
  });
});
