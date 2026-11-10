import { join } from 'node:path';
import { app, BrowserWindow, ipcMain } from 'electron';
import type { ServerSettings } from '@splatia/core';
import { SETTINGS_CHANNELS } from '../shared/settingsGateway';
import { FileKeyValueStorage } from './fileStorage';
import { SettingsService } from './settingsService';

function registerIpc(settings: SettingsService): void {
  ipcMain.handle(SETTINGS_CHANNELS.load, () => settings.load());
  ipcMain.handle(SETTINGS_CHANNELS.save, (_event, value: ServerSettings) => settings.save(value));
  ipcMain.handle(SETTINGS_CHANNELS.testConnection, (_event, value: ServerSettings) =>
    settings.testConnection(value),
  );
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1100,
    height: 720,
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
  const storage = new FileKeyValueStorage(join(app.getPath('userData'), 'settings.json'));
  registerIpc(new SettingsService(storage));
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
