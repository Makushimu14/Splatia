import type { ServerSettings } from '@splatia/core';
import type { SettingsGateway } from '../../shared/settingsGateway';

export type SettingsStatus = 'idle' | 'testing' | 'success' | 'error';

export interface SettingsState {
  serverUrl: string;
  apiToken: string;
  status: SettingsStatus;
  message: string;
}

type Listener = (state: SettingsState) => void;

/** Presentation logic of the settings screen, independent from the DOM (MVP). */
export class SettingsPresenter {
  private state: SettingsState = { serverUrl: '', apiToken: '', status: 'idle', message: '' };
  private readonly listeners = new Set<Listener>();

  constructor(private readonly gateway: SettingsGateway) {}

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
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
    return { serverUrl: this.state.serverUrl, apiToken: this.state.apiToken };
  }

  private update(patch: Partial<SettingsState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener(this.state));
  }
}
