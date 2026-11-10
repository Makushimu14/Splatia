import { describe, expect, it } from 'vitest';
import { LocalSettingsGateway } from '../src/settingsGateway';
import type { KeyValueStorage } from '../src/settingsRepository';
import { fakeFetch, json } from './helpers';

class MemoryStorage implements KeyValueStorage {
  data = new Map<string, string>();
  async getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  async setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

describe('LocalSettingsGateway', () => {
  it('saves normalized settings that load back', async () => {
    const gateway = new LocalSettingsGateway(new MemoryStorage());
    await gateway.save({ serverUrl: 'http://pc:8000/', apiToken: ' tok ' });
    expect(await gateway.load()).toEqual({ serverUrl: 'http://pc:8000', apiToken: 'tok' });
  });

  it('rejects an invalid address on save', async () => {
    const gateway = new LocalSettingsGateway(new MemoryStorage());
    await expect(gateway.save({ serverUrl: 'oops', apiToken: '' })).rejects.toThrow(
      /Invalid server address/,
    );
  });

  it('reports an invalid address without touching the network', async () => {
    const { fetch, calls } = fakeFetch({});
    const gateway = new LocalSettingsGateway(new MemoryStorage(), fetch);
    const result = await gateway.testConnection({ serverUrl: 'oops', apiToken: '' });
    expect(result).toMatchObject({ ok: false, reason: 'invalid-url' });
    expect(calls).toHaveLength(0);
  });

  it('uses the injected fetch to test the connection', async () => {
    const { fetch } = fakeFetch({
      'GET /health': () => json({ status: 'ok', version: '0.1.0' }),
      'GET /projects': () => json([]),
    });
    const gateway = new LocalSettingsGateway(new MemoryStorage(), fetch);
    const result = await gateway.testConnection({ serverUrl: 'http://pc:8000', apiToken: 't' });
    expect(result).toEqual({ ok: true, serverVersion: '0.1.0' });
  });
});
