import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidServerUrlError } from '../src/serverUrl';
import {
  DEFAULT_SERVER_SETTINGS,
  SettingsRepository,
  type KeyValueStorage,
} from '../src/settingsRepository';

class MemoryStorage implements KeyValueStorage {
  data = new Map<string, string>();
  async getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  async setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

describe('SettingsRepository', () => {
  let storage: MemoryStorage;
  let repo: SettingsRepository;

  beforeEach(() => {
    storage = new MemoryStorage();
    repo = new SettingsRepository(storage);
  });

  it('returns defaults when nothing is stored', async () => {
    expect(await repo.load()).toEqual(DEFAULT_SERVER_SETTINGS);
  });

  it('saves a normalized url and trimmed token, then loads them back', async () => {
    await repo.save({ serverUrl: ' http://pc:8000/ ', apiToken: ' tok ' });
    expect(await repo.load()).toEqual({ serverUrl: 'http://pc:8000', apiToken: 'tok' });
  });

  it('refuses to save an invalid url', async () => {
    await expect(repo.save({ serverUrl: 'oops', apiToken: 't' })).rejects.toBeInstanceOf(
      InvalidServerUrlError,
    );
    expect(storage.data.size).toBe(0);
  });

  it('falls back to defaults on corrupted data', async () => {
    storage.data.set('splatia.serverSettings', '{not json');
    expect(await repo.load()).toEqual(DEFAULT_SERVER_SETTINGS);
  });
});
