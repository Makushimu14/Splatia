import { ModelsPresenter, SettingsPresenter, type OpenedModel } from '@splatia/core';
import type { ModelGateway } from '../shared/modelsGateway';
import type { SettingsGateway } from '../shared/settingsGateway';
import { mountProjectsView } from './projects/projectsView';
import { mountSettingsView } from './settings/settingsView';
import { SplatViewer } from './viewer/splatViewer';

declare global {
  interface Window {
    splatia: { settings: SettingsGateway; models: ModelGateway };
  }
}

const settingsPresenter = new SettingsPresenter(window.splatia.settings);
const modelsPresenter = new ModelsPresenter(window.splatia.models);

const root = document.getElementById('app')!;
root.innerHTML = `
  <nav class="tabs">
    <button type="button" data-tab="projects">Projects</button>
    <button type="button" data-tab="settings">Settings</button>
  </nav>
  <main>
    <div id="projects-tab"></div>
    <div id="settings-tab" hidden></div>
  </main>
  <div id="viewer" hidden>
    <canvas id="viewer-canvas"></canvas>
    <div class="viewer-bar">
      <button type="button" id="viewer-close" class="secondary">‹ Projects</button>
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

const HELP_UNLOCKED = 'Click in the view to look around · Esc to get the mouse back';
const HELP_LOCKED = 'Move: W A S D (Z Q S D on AZERTY) or arrows · Up: Space · Down: C · Faster: Shift · Esc to stop';

function closeViewer(): void {
  viewer?.dispose();
  viewer = null;
  viewerBox.hidden = true;
}

async function openViewer(model: OpenedModel): Promise<void> {
  viewerBox.hidden = false;
  viewerTitle.textContent = `${model.title} · loading ${model.splatCount.toLocaleString()} splats…`;
  viewerHelp.textContent = HELP_UNLOCKED;
  viewer = new SplatViewer(root.querySelector<HTMLCanvasElement>('#viewer-canvas')!);
  viewer.onLockChange((locked) => {
    viewerHelp.textContent = locked ? HELP_LOCKED : HELP_UNLOCKED;
  });
  try {
    await viewer.show(model);
    viewerTitle.textContent = model.pointCloudOnly
      ? `${model.title} · ${model.splatCount.toLocaleString()} points · point cloud, not a trained model`
      : `${model.title} · ${model.splatCount.toLocaleString()} splats`;
  } catch (error) {
    viewerTitle.textContent = `${model.title} · could not display the model: ${
      error instanceof Error ? error.message : String(error)
    }`;
  }
}

root.querySelector('#viewer-close')!.addEventListener('click', closeViewer);

mountSettingsView(tabs.settings, settingsPresenter);
mountProjectsView(tabs.projects, modelsPresenter, (model) => void openViewer(model));
void settingsPresenter.init();
showTab('projects');
