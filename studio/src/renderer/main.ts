import type { SettingsGateway } from '../shared/settingsGateway';
import { SettingsPresenter } from './settings/SettingsPresenter';
import { mountSettingsView } from './settings/settingsView';

declare global {
  interface Window {
    splatia: { settings: SettingsGateway };
  }
}

const presenter = new SettingsPresenter(window.splatia.settings);
mountSettingsView(document.getElementById('app')!, presenter);
void presenter.init();
