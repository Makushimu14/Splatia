import type { FetchLike } from './apiClient';
import { testConnection, type ConnectionResult } from './connectionTester';
import { SettingsRepository, type KeyValueStorage } from './settingsRepository';
import type { ServerSettings } from './types';

/** What the settings screen needs, wherever the logic actually runs. */
export interface SettingsGateway {
  load(): Promise<ServerSettings>;
  /** Rejects with a user-displayable error when the address is invalid. */
  save(settings: ServerSettings): Promise<ServerSettings>;
  testConnection(settings: ServerSettings): Promise<ConnectionResult>;
}

/** Gateway backed by a local key/value storage and direct network calls. */
export class LocalSettingsGateway implements SettingsGateway {
  private readonly repository: SettingsRepository;

  constructor(
    storage: KeyValueStorage,
    private readonly fetchFn?: FetchLike,
  ) {
    this.repository = new SettingsRepository(storage);
  }

  load(): Promise<ServerSettings> {
    return this.repository.load();
  }

  save(settings: ServerSettings): Promise<ServerSettings> {
    return this.repository.save(settings);
  }

  testConnection(settings: ServerSettings): Promise<ConnectionResult> {
    return testConnection(settings.serverUrl, settings.apiToken, this.fetchFn);
  }
}
