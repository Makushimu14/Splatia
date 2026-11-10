import { StatefulPresenter } from './presenter';
import type { SettingsGateway } from './settingsGateway';
import type { ServerSettings } from './types';

export type SettingsStatus = 'idle' | 'testing' | 'success' | 'error';

export interface SettingsState {
  serverUrl: string;
  apiToken: string;
  status: SettingsStatus;
  message: string;
}

export type SettingsListener = (state: SettingsState) => void;

/** Presentation logic of the settings screen, independent from any UI toolkit (MVP). */
export class SettingsPresenter extends StatefulPresenter<SettingsState> {
  constructor(private readonly gateway: SettingsGateway) {
    super({ serverUrl: '', apiToken: '', status: 'idle', message: '' });
  }

  async init(): Promise<void> {
    const settings = await this.gateway.load();
    this.update({ ...settings, status: 'idle', message: '' });
  }

  setServerUrl(serverUrl: string): void {
    this.update({ serverUrl, status: 'idle', message: '' });
  }

  setApiToken(apiToken: string): void {
    this.update({ apiToken, status: 'idle', message: '' });
  }

  async testConnection(): Promise<void> {
    this.update({ status: 'testing', message: 'Testing the connection…' });
    const result = await this.gateway.testConnection(this.currentSettings());
    if (result.ok) {
      this.update({ status: 'success', message: `Connected (server ${result.serverVersion})` });
    } else {
      this.update({ status: 'error', message: result.message });
    }
  }

  async save(): Promise<void> {
    try {
      const saved = await this.gateway.save(this.currentSettings());
      this.update({ ...saved, status: 'success', message: 'Settings saved' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save the settings';
      this.update({ status: 'error', message });
    }
  }

  private currentSettings(): ServerSettings {
    const { serverUrl, apiToken } = this.getState();
    return { serverUrl, apiToken };
  }
}
