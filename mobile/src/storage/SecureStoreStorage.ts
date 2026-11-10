import type { KeyValueStorage } from '@splatia/core';

/** The subset of expo-secure-store we use (injected so it can be faked in tests). */
export interface SecureStoreLike {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
}

// SecureStore keys only accept letters, digits, ".", "-" and "_".
const INVALID_KEY_CHARS = /[^A-Za-z0-9._-]/g;

/** Stores settings (including the access token) in the device's secure keystore. */
export class SecureStoreStorage implements KeyValueStorage {
  constructor(private readonly store: SecureStoreLike) {}

  getItem(key: string): Promise<string | null> {
    return this.store.getItemAsync(this.safeKey(key));
  }

  setItem(key: string, value: string): Promise<void> {
    return this.store.setItemAsync(this.safeKey(key), value);
  }

  private safeKey(key: string): string {
    return key.replace(INVALID_KEY_CHARS, '_');
  }
}
