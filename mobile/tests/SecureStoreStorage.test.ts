import { describe, expect, it } from 'vitest';
import { LocalSettingsGateway } from '@splatia/core';
import { SecureStoreStorage, type SecureStoreLike } from '../src/storage/SecureStoreStorage';

class FakeSecureStore implements SecureStoreLike {
  readonly data = new Map<string, string>();
  async getItemAsync(key: string) {
    return this.data.get(key) ?? null;
  }
  async setItemAsync(key: string, value: string) {
    if (/[^A-Za-z0-9._-]/.test(key)) {
      throw new Error(`invalid SecureStore key: ${key}`);
    }
    this.data.set(key, value);
  }
}

describe('SecureStoreStorage', () => {
  it('returns null for an unknown key', async () => {
    expect(await new SecureStoreStorage(new FakeSecureStore()).getItem('a')).toBeNull();
  });

  it('stores and reads a value', async () => {
    const storage = new SecureStoreStorage(new FakeSecureStore());
    await storage.setItem('splatia.serverSettings', 'v');
    expect(await storage.getItem('splatia.serverSettings')).toBe('v');
  });

  it('sanitizes keys that SecureStore would reject', async () => {
    const store = new FakeSecureStore();
    const storage = new SecureStoreStorage(store);
    await storage.setItem('my key/with:chars', 'v');
    expect([...store.data.keys()]).toEqual(['my_key_with_chars']);
    expect(await storage.getItem('my key/with:chars')).toBe('v');
  });

  it('works with the shared settings gateway', async () => {
    const gateway = new LocalSettingsGateway(new SecureStoreStorage(new FakeSecureStore()));
    await gateway.save({ serverUrl: 'http://192.168.1.20:8000/', apiToken: 'tok' });
    expect(await gateway.load()).toEqual({ serverUrl: 'http://192.168.1.20:8000', apiToken: 'tok' });
  });
});
