import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalSettingsGateway, type KeyValueStorage } from '@splatia/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ENCRYPTED_PREFIX,
  EncryptedKeyValueStorage,
  type TextCipher,
} from '../src/main/encryptedStorage';
import { FileKeyValueStorage } from '../src/main/fileStorage';

/** Stands in for safeStorage: reversible, and tied to one "user" like DPAPI. */
class FakeCipher implements TextCipher {
  constructor(
    private readonly user = 'me',
    public available = true,
  ) {}
  isEncryptionAvailable(): boolean {
    return this.available;
  }
  encryptString(plainText: string): Buffer {
    return Buffer.from(`${this.user}|${[...plainText].reverse().join('')}`, 'utf8');
  }
  decryptString(encrypted: Buffer): string {
    const [user, body] = encrypted.toString('utf8').split('|');
    if (user !== this.user || body === undefined) throw new Error('Decryption failed');
    return [...body].reverse().join('');
  }
}

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }
  async setItem(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }
}

const silent = () => {};

describe('EncryptedKeyValueStorage', () => {
  it('stores values encrypted and reads them back', async () => {
    const inner = new MemoryStorage();
    const storage = new EncryptedKeyValueStorage(inner, new FakeCipher(), silent);
    await storage.setItem('k', 'secret-token');
    const stored = inner.values.get('k')!;
    expect(stored.startsWith(ENCRYPTED_PREFIX)).toBe(true);
    expect(stored).not.toContain('secret-token');
    expect(await storage.getItem('k')).toBe('secret-token');
  });

  it('returns null for a missing value', async () => {
    const storage = new EncryptedKeyValueStorage(new MemoryStorage(), new FakeCipher(), silent);
    expect(await storage.getItem('k')).toBeNull();
  });

  it('reads a value saved in plain text by an older version, then encrypts it', async () => {
    const inner = new MemoryStorage();
    inner.values.set('k', 'old-plain-value');
    const storage = new EncryptedKeyValueStorage(inner, new FakeCipher(), silent);
    expect(await storage.getItem('k')).toBe('old-plain-value');
    expect(inner.values.get('k')!.startsWith(ENCRYPTED_PREFIX)).toBe(true);
    expect(await storage.getItem('k')).toBe('old-plain-value');
  });

  it('starts from empty settings when the value was encrypted by another user', async () => {
    const inner = new MemoryStorage();
    await new EncryptedKeyValueStorage(inner, new FakeCipher('someone-else'), silent).setItem(
      'k',
      'v',
    );
    const warnings: string[] = [];
    const mine = new EncryptedKeyValueStorage(inner, new FakeCipher('me'), (m) => warnings.push(m));
    expect(await mine.getItem('k')).toBeNull();
    expect(warnings[0]).toContain('another user or computer');
  });

  it('keeps plain text, with a warning, where the system offers no encryption', async () => {
    const inner = new MemoryStorage();
    const warnings: string[] = [];
    const storage = new EncryptedKeyValueStorage(inner, new FakeCipher('me', false), (m) =>
      warnings.push(m),
    );
    await storage.setItem('k', 'v');
    expect(inner.values.get('k')).toBe('v');
    expect(await storage.getItem('k')).toBe('v');
    expect(warnings).toHaveLength(1);
  });

  it('cannot read an encrypted value once encryption becomes unavailable', async () => {
    const inner = new MemoryStorage();
    const cipher = new FakeCipher();
    const storage = new EncryptedKeyValueStorage(inner, cipher, silent);
    await storage.setItem('k', 'v');
    cipher.available = false;
    expect(await storage.getItem('k')).toBeNull();
  });
});

describe('settings saved through the studio storage', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'splatia-studio-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('never writes the access token in clear in settings.json', async () => {
    const file = join(dir, 'settings.json');
    const storage = () =>
      new EncryptedKeyValueStorage(new FileKeyValueStorage(file), new FakeCipher(), silent);
    await new LocalSettingsGateway(storage()).save({
      serverUrl: 'http://pc:8000',
      apiToken: 'my-very-secret-token',
    });
    expect(await readFile(file, 'utf8')).not.toContain('my-very-secret-token');
    expect(await new LocalSettingsGateway(storage()).load()).toEqual({
      serverUrl: 'http://pc:8000',
      apiToken: 'my-very-secret-token',
    });
  });

  it('encrypts settings.json files written by the previous version', async () => {
    const file = join(dir, 'settings.json');
    await new LocalSettingsGateway(new FileKeyValueStorage(file)).save({
      serverUrl: 'http://pc:8000',
      apiToken: 'legacy-token',
    });
    expect(await readFile(file, 'utf8')).toContain('legacy-token');
    const settings = new LocalSettingsGateway(
      new EncryptedKeyValueStorage(new FileKeyValueStorage(file), new FakeCipher(), silent),
    );
    expect((await settings.load()).apiToken).toBe('legacy-token');
    expect(await readFile(file, 'utf8')).not.toContain('legacy-token');
  });
});
