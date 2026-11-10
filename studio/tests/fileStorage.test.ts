import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileKeyValueStorage } from '../src/main/fileStorage';
import { LocalSettingsGateway } from '@splatia/core';

let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'splatia-studio-'));
  file = join(dir, 'nested', 'settings.json');
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('FileKeyValueStorage', () => {
  it('returns null when the file does not exist', async () => {
    expect(await new FileKeyValueStorage(file).getItem('a')).toBeNull();
  });

  it('persists values across instances and creates parent folders', async () => {
    await new FileKeyValueStorage(file).setItem('a', '1');
    await new FileKeyValueStorage(file).setItem('b', '2');
    const reader = new FileKeyValueStorage(file);
    expect(await reader.getItem('a')).toBe('1');
    expect(await reader.getItem('b')).toBe('2');
  });

  it('recovers from a corrupted file', async () => {
    const storage = new FileKeyValueStorage(file);
    await storage.setItem('a', '1');
    await writeFile(file, '{broken', 'utf8');
    expect(await storage.getItem('a')).toBeNull();
    await storage.setItem('a', '2');
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ a: '2' });
  });
});

describe('settings persisted in a file', () => {
  it('survives an application restart', async () => {
    await new LocalSettingsGateway(new FileKeyValueStorage(file)).save({
      serverUrl: 'http://pc:8000/',
      apiToken: ' tok ',
    });
    const reloaded = await new LocalSettingsGateway(new FileKeyValueStorage(file)).load();
    expect(reloaded).toEqual({ serverUrl: 'http://pc:8000', apiToken: 'tok' });
  });
});
