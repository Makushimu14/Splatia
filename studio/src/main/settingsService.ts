import {
  SettingsRepository,
  testConnection,
  type ConnectionResult,
  type KeyValueStorage,
  type ServerSettings,
} from '@splatia/core';
import type { SettingsGateway } from '../shared/settingsGateway';

/** Main-process implementation of the settings gateway (no CORS issue for API calls). */
export class SettingsService implements SettingsGateway {
  private readonly repository: SettingsRepository;

  constructor(storage: KeyValueStorage) {
    this.repository = new SettingsRepository(storage);
  }

  load(): Promise<ServerSettings> {
    return this.repository.load();
  }

  save(settings: ServerSettings): Promise<ServerSettings> {
    return this.repository.save(settings);
  }

  testConnection(settings: ServerSettings): Promise<ConnectionResult> {
    return testConnection(settings.serverUrl, settings.apiToken);
  }
}
