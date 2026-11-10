import { normalizeServerUrl } from './serverUrl';
import type { ServerSettings } from './types';

/** Port: each app provides its own storage (secure store on mobile, file on desktop). */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const STORAGE_KEY = 'splatia.serverSettings';

export const DEFAULT_SERVER_SETTINGS: ServerSettings = {
  serverUrl: 'http://localhost:8000',
  apiToken: '',
};

export class SettingsRepository {
  constructor(private readonly storage: KeyValueStorage) {}

  async load(): Promise<ServerSettings> {
    const raw = await this.storage.getItem(STORAGE_KEY);
    if (raw === null) {
      return DEFAULT_SERVER_SETTINGS;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<ServerSettings>;
      return {
        serverUrl: normalizeServerUrl(parsed.serverUrl ?? ''),
        apiToken: typeof parsed.apiToken === 'string' ? parsed.apiToken : '',
      };
    } catch {
      return DEFAULT_SERVER_SETTINGS;
    }
  }

  /** Normalizes the URL before saving; throws InvalidServerUrlError if invalid. */
  async save(settings: ServerSettings): Promise<ServerSettings> {
    const normalized: ServerSettings = {
      serverUrl: normalizeServerUrl(settings.serverUrl),
      apiToken: settings.apiToken.trim(),
    };
    await this.storage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    return normalized;
  }
}
