import {
  getLocale,
  ModelsPresenter,
  pickLocale,
  SettingsPresenter,
  setLocale,
  ThemePresenter,
  type OpenedModel,
} from '@splatia/core';
import type { ModelGateway } from '../shared/modelsGateway';
import type { SettingsGateway } from '../shared/settingsGateway';
import { mountProjectsView } from './projects/projectsView';
import { mountSettingsView } from './settings/settingsView';
import { studioText } from './studioText';
import { applyTheme, browserStorage } from './theme/applyTheme';
import { SplatViewer } from './viewer/splatViewer';

declare global {
  interface Window {
    splatia: { settings: SettingsGateway; models: ModelGateway };
  }
}

// The computer's language, in the user's order of preference (French or English).
setLocale(pickLocale(navigator.languages));
document.documentElement.lang = getLocale();
const text = studioText();
const count = (n: number) => n.toLocaleString(getLocale());

// Light or dark: chosen in Settings, or following Windows.
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const themePresenter = new ThemePresenter(browserStorage(window.localStorage), systemDark.matches);
themePresenter.subscribe(({ theme, palette }) => applyTheme(document.documentElement, theme, palette));
systemDark.addEventListener('change', (event) => themePresenter.setSystemIsDark(event.matches));
void themePresenter.init();

const settingsPresenter = new SettingsPresenter(window.splatia.settings);
const modelsPresenter = new ModelsPresenter(window.splatia.models);

const root = document.getElementById('app')!;
root.innerHTML = `
  <nav class="tabs">
    <span class="brand">Splatia <span>Studio</span></span>
    <button type="button" data-tab="projects">${text.projectsTab}</button>
    <button type="button" data-tab="settings">${text.settingsTab}</button>
  </nav>
  <main>
    <div id="projects-tab"></div>
    <div id="settings-tab" hidden></div>
  </main>
  <div id="viewer" hidden>
    <canvas id="viewer-canvas"></canvas>
    <div class="viewer-bar">
      <button type="button" id="viewer-close" class="secondary">${text.backToProjects}</button>
      <span id="viewer-title"></span>
    </div>
    <p id="viewer-help" class="viewer-help"></p>
  </div>`;

const tabs = { projects: root.querySelector<HTMLElement>('#projects-tab')!, settings: root.querySelector<HTMLElement>('#settings-tab')! };
const tabButtons = root.querySelectorAll<HTMLButtonElement>('nav button');
function showTab(name: keyof typeof tabs): void {
  for (const [key, element] of Object.entries(tabs)) element.hidden = key !== name;
  tabButtons.forEach((b) => b.classList.toggle('active', b.dataset['tab'] === name));
  // Settings may have just changed: list the projects again.
  if (name === 'projects') void modelsPresenter.load();
}
tabButtons.forEach((b) => b.addEventListener('click', () => showTab(b.dataset['tab'] as keyof typeof tabs)));

const viewerBox = root.querySelector<HTMLElement>('#viewer')!;
const viewerTitle = root.querySelector<HTMLElement>('#viewer-title')!;
const viewerHelp = root.querySelector<HTMLElement>('#viewer-help')!;
let viewer: SplatViewer | null = null;

const HELP_UNLOCKED = text.helpUnlocked;
const HELP_LOCKED = text.helpLocked;

function closeViewer(): void {
  viewer?.dispose();
  viewer = null;
  viewerBox.hidden = true;
}

async function openViewer(model: OpenedModel): Promise<void> {
  viewerBox.hidden = false;
  viewerTitle.textContent = text.loadingSplats(model.title, count(model.splatCount));
  viewerHelp.textContent = HELP_UNLOCKED;
  viewer = new SplatViewer(root.querySelector<HTMLCanvasElement>('#viewer-canvas')!);
  viewer.onLockChange((locked) => {
    viewerHelp.textContent = locked ? HELP_LOCKED : HELP_UNLOCKED;
  });
  try {
    await viewer.show(model);
    viewerTitle.textContent = model.pointCloudOnly
      ? text.pointCloud(model.title, count(model.splatCount))
      : text.splats(model.title, count(model.splatCount));
  } catch (error) {
    viewerTitle.textContent = text.cannotDisplay(
      model.title,
      error instanceof Error ? error.message : String(error),
    );
  }
}

root.querySelector('#viewer-close')!.addEventListener('click', closeViewer);

mountSettingsView(tabs.settings, settingsPresenter, themePresenter);
mountProjectsView(tabs.projects, modelsPresenter, (model) => void openViewer(model));
void settingsPresenter.init();
showTab('projects');
