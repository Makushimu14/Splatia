import { SettingsPresenter } from '@splatia/core';
import type { SettingsGateway } from '../shared/settingsGateway';
import { mountSettingsView } from './settings/settingsView';

declare global {
  interface Window {
    splatia: { settings: SettingsGateway };
  }
}

const presenter = new SettingsPresenter(window.splatia.settings);
mountSettingsView(document.getElementById('app')!, presenter);
void presenter.init();
