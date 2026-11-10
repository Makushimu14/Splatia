import { contextBridge, ipcRenderer } from 'electron';
import type { ServerSettings } from '@splatia/core';
import { SETTINGS_CHANNELS, type SettingsGateway } from '../shared/settingsGateway';

const settings: SettingsGateway = {
  load: () => ipcRenderer.invoke(SETTINGS_CHANNELS.load),
  save: (value: ServerSettings) => ipcRenderer.invoke(SETTINGS_CHANNELS.save, value),
  testConnection: (value: ServerSettings) =>
    ipcRenderer.invoke(SETTINGS_CHANNELS.testConnection, value),
};

contextBridge.exposeInMainWorld('splatia', { settings });
