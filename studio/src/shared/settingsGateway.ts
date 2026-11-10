export type { SettingsGateway } from '@splatia/core';

/** IPC channels between the renderer and the main process. */
export const SETTINGS_CHANNELS = {
  load: 'settings:load',
  save: 'settings:save',
  testConnection: 'settings:test-connection',
} as const;
