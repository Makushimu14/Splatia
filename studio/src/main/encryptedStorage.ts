import type { KeyValueStorage } from '@splatia/core';

/** What the studio needs from Electron's safeStorage (an interface, so it can be tested). */
export interface TextCipher {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

/** Marks an encrypted value; anything else in the file is a value saved before encryption. */
export const ENCRYPTED_PREFIX = 'enc:v1:';

/**
 * Encrypts every value before it reaches the file, with the operating system's protection
 * of the user's session (DPAPI on Windows): copying settings.json to another account or
 * computer does not reveal the access token.
 *
 * Values saved in plain text by older versions are read, then saved again encrypted.
 * Where the system offers no encryption, values stay in plain text, as before.
 */
export class EncryptedKeyValueStorage implements KeyValueStorage {
  constructor(
    private readonly inner: KeyValueStorage,
    private readonly cipher: TextCipher,
    private readonly warn: (message: string) => void = console.warn,
  ) {}

  async getItem(key: string): Promise<string | null> {
    const stored = await this.inner.getItem(key);
    if (stored === null) return null;
    if (!stored.startsWith(ENCRYPTED_PREFIX)) {
      if (this.cipher.isEncryptionAvailable()) await this.setItem(key, stored);
      return stored;
    }
    if (!this.cipher.isEncryptionAvailable()) {
      this.warn(`Cannot decrypt the saved "${key}": encryption is not available`);
      return null;
    }
    try {
      return this.cipher.decryptString(
        Buffer.from(stored.slice(ENCRYPTED_PREFIX.length), 'base64'),
      );
    } catch {
      // Encrypted by another Windows account or computer: start again from empty settings.
      this.warn(`Cannot decrypt the saved "${key}": it was saved by another user or computer`);
      return null;
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    if (!this.cipher.isEncryptionAvailable()) {
      this.warn(`Saving "${key}" without encryption: the system offers none`);
      await this.inner.setItem(key, value);
      return;
    }
    const encrypted = this.cipher.encryptString(value).toString('base64');
    await this.inner.setItem(key, ENCRYPTED_PREFIX + encrypted);
  }
}
