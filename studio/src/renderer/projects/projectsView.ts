import {
  coreText,
  generationSummary,
  LOCAL_FILE,
  type Job,
  type ModelsPresenter,
  type ModelsState,
  type OpenedModel,
  type Project,
} from '@splatia/core';
import { studioText } from '../studioText';

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function describe(project: Project): string {
  const text = studioText();
  const photos = coreText().photos(project.photoCount);
  return `${photos} · ${project.modelAvailable ? text.modelReady : text.noModelYet}`;
}

/** The project's generation under its name: a progress bar while it runs. */
function generationLine(job: Job | undefined): string {
  const summary = generationSummary(job);
  if (summary === null || job === undefined) return '';
  if (job.status === 'failed') return `<span class="error">${escapeHtml(summary)}</span>`;
  const percent = Math.round(job.progress * 100);
  return `<span class="generation">${escapeHtml(summary)}</span>
    <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"
      aria-valuenow="${percent}" aria-label="${escapeHtml(summary)}"><span style="width: ${percent}%"></span></div>`;
}

/** Thin DOM binding: the server's projects, each openable in the 3D view. */
export function mountProjectsView(
  root: HTMLElement,
  presenter: ModelsPresenter,
  onOpened: (model: OpenedModel) => void,
): void {
  const text = studioText();
  root.innerHTML = `
    <section class="panel">
      <div class="panel-head">
        <h1>${text.projectsTitle}</h1>
        <div class="actions">
          <button type="button" id="open-file-btn" class="secondary">${text.openFile}</button>
          <button type="button" id="refresh-btn" class="secondary">${text.refresh}</button>
        </div>
        <input type="file" id="open-file-input" accept=".ply" hidden />
      </div>
      <p id="projects-error" class="error" role="alert"></p>
      <ul id="projects-list" class="projects"></ul>
    </section>`;

  const list = root.querySelector<HTMLUListElement>('#projects-list')!;
  const error = root.querySelector<HTMLElement>('#projects-error')!;
  const refresh = root.querySelector<HTMLButtonElement>('#refresh-btn')!;
  const openFile = root.querySelector<HTMLButtonElement>('#open-file-btn')!;
  const fileInput = root.querySelector<HTMLInputElement>('#open-file-input')!;
  let projects: Project[] = [];

  // A model from the computer, e.g. one trained by hand with the Inria code.
  openFile.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = ''; // choosing the same file again must trigger "change"
    if (!file) return;
    void presenter.openFile(file.name, () => file.arrayBuffer()).then((model) => {
      if (model) onOpened(model);
    });
  });

  refresh.addEventListener('click', () => void presenter.load());
  list.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-id]');
    const project = projects.find((p) => p.id === button?.dataset['id']);
    if (!project) return;
    void presenter.open(project).then((model) => {
      if (model) onOpened(model);
    });
  });

  presenter.subscribe((state: ModelsState) => {
    projects = state.projects;
    refresh.disabled = state.loading;
    openFile.disabled = state.openingId !== null;
    openFile.textContent = state.openingId === LOCAL_FILE ? text.readingFile : text.openFile;
    error.textContent = state.error;
    if (state.projects.length === 0) {
      list.innerHTML = `<li class="muted">${state.loading ? text.loading : text.noProjectOnServer}</li>`;
      return;
    }
    list.innerHTML = state.projects
      .map((p) => {
        const opening = state.openingId === p.id;
        const generation = generationLine(state.jobs[p.id]);
        const label = opening ? text.downloading : text.open3dView;
        const disabled = !p.modelAvailable || state.openingId !== null ? 'disabled' : '';
        return `<li class="project">
            <div><strong>${escapeHtml(p.name)}</strong><span class="muted">${describe(p)}</span>${generation}</div>
            <button type="button" data-id="${escapeHtml(p.id)}" ${disabled}>${label}</button>
          </li>`;
      })
      .join('');
  });
}
