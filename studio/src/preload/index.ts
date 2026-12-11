import { contextBridge, ipcRenderer } from 'electron';
import type { ServerSettings } from '@splatia/core';
import { unwrapIpcResult, type IpcResult } from '../shared/ipcResult';
import { MODELS_CHANNELS, type ModelGateway } from '../shared/modelsGateway';
import { SETTINGS_CHANNELS, type SettingsGateway } from '../shared/settingsGateway';

const settings: SettingsGateway = {
  load: () => ipcRenderer.invoke(SETTINGS_CHANNELS.load),
  save: (value: ServerSettings) => ipcRenderer.invoke(SETTINGS_CHANNELS.save, value),
  testConnection: (value: ServerSettings) =>
    ipcRenderer.invoke(SETTINGS_CHANNELS.testConnection, value),
};

const models: ModelGateway = {
  listProjects: async () =>
    unwrapIpcResult(await (ipcRenderer.invoke(MODELS_CHANNELS.listProjects) as Promise<IpcResult<never>>)),
  downloadModel: async (projectId: string) =>
    unwrapIpcResult(
      await (ipcRenderer.invoke(MODELS_CHANNELS.downloadModel, projectId) as Promise<IpcResult<never>>),
    ),
  getJob: async (projectId: string) =>
    unwrapIpcResult(
      await (ipcRenderer.invoke(MODELS_CHANNELS.getJob, projectId) as Promise<IpcResult<never>>),
    ),
};

contextBridge.exposeInMainWorld('splatia', { settings, models });
