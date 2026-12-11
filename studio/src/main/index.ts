import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, Menu, safeStorage } from 'electron';
import {
  LocalSettingsGateway,
  pickLocale,
  setLocale,
  type ServerSettings,
  type SettingsGateway,
} from '@splatia/core';
import { toIpcResult } from '../shared/ipcResult';
import { MODELS_CHANNELS } from '../shared/modelsGateway';
import { SETTINGS_CHANNELS } from '../shared/settingsGateway';
import { EncryptedKeyValueStorage } from './encryptedStorage';
import { FileKeyValueStorage } from './fileStorage';
import { ServerModelGateway } from './serverModelGateway';

function registerIpc(settings: SettingsGateway): void {
  const models = new ServerModelGateway(settings);
  ipcMain.handle(MODELS_CHANNELS.listProjects, () => toIpcResult(() => models.listProjects()));
  ipcMain.handle(MODELS_CHANNELS.downloadModel, (_event, projectId: string) =>
    toIpcResult(() => models.downloadModel(projectId)),
  );
  ipcMain.handle(MODELS_CHANNELS.getJob, (_event, projectId: string) =>
    toIpcResult(() => models.getJob(projectId)),
  );
  ipcMain.handle(SETTINGS_CHANNELS.load, () => settings.load());
  ipcMain.handle(SETTINGS_CHANNELS.save, (_event, value: ServerSettings) => settings.save(value));
  ipcMain.handle(SETTINGS_CHANNELS.testConnection, (_event, value: ServerSettings) =>
    settings.testConnection(value),
  );
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    // Installed, the window takes the program's icon; from the sources, the same image.
    icon: app.isPackaged ? undefined : join(__dirname, '../../build/icon.png'),
    backgroundColor: '#14161a',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(() => {
  // Messages made here (e.g. missing settings) are shown in the window: same language.
  setLocale(pickLocale(app.getPreferredSystemLanguages()));
  // No File / Edit / View… bar: everything happens in the window, which is translated.
  // Copy and paste keep working in the text fields.
  Menu.setApplicationMenu(null);
  // The access token is encrypted with the user's Windows session (safeStorage).
  const storage = new EncryptedKeyValueStorage(
    new FileKeyValueStorage(join(app.getPath('userData'), 'settings.json')),
    safeStorage,
  );
  registerIpc(new LocalSettingsGateway(storage));
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
