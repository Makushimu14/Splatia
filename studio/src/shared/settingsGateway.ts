import type { ConnectionResult, ServerSettings } from '@splatia/core';

/** Contract between the renderer and the main process for server settings. */
export interface SettingsGateway {
  load(): Promise<ServerSettings>;
  /** Rejects with an error whose message is user-displayable when the URL is invalid. */
  save(settings: ServerSettings): Promise<ServerSettings>;
  testConnection(settings: ServerSettings): Promise<ConnectionResult>;
}

export const SETTINGS_CHANNELS = {
  load: 'settings:load',
  save: 'settings:save',
  testConnection: 'settings:test-connection',
} as const;
