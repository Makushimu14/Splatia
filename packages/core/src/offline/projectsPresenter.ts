import { StatefulPresenter } from '../presenter';
import { createLocalId, type LocalProject, type LocalStore } from './model';
import type { SyncService } from './syncService';
import { coreText } from '../i18n/coreText';

export interface ProjectSummary {
  project: LocalProject;
  photoCount: number;
  /** Photos still to send (pending or failed). */
  waitingCount: number;
}

export interface ProjectsState {
  projects: ProjectSummary[];
  loading: boolean;
  syncing: boolean;
  error: string;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Projects list, read from the phone: works without network. */
export class ProjectsPresenter extends StatefulPresenter<ProjectsState> {
  constructor(
    private readonly store: LocalStore,
    private readonly sync: SyncService,
    private readonly newId: () => string = createLocalId,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {
    super({ projects: [], loading: false, syncing: false, error: '' });
  }

  async load(): Promise<void> {
    this.update({ loading: true });
    try {
      const projects = await this.store.listProjects();
      const summaries = await Promise.all(
        projects.map(async (project) => {
          const photos = await this.store.listPhotos(project.localId);
          return {
            project,
            photoCount: photos.length,
            waitingCount: photos.filter((p) => p.status !== 'uploaded').length,
          };
        }),
      );
      summaries.sort((a, b) => b.project.createdAt.localeCompare(a.project.createdAt));
      this.update({ projects: summaries, loading: false });
    } catch (error) {
      this.update({ loading: false, error: messageOf(error, coreText().couldNotReadProjects) });
    }
  }

  /** Creates the project on the phone only; it reaches the server with its first photos. */
  async create(name: string): Promise<LocalProject | null> {
    const trimmed = name.trim();
    if (trimmed === '') {
      this.update({ error: coreText().projectNameRequired });
      return null;
    }
    const project: LocalProject = {
      localId: this.newId(),
      name: trimmed,
      remoteId: null,
      createdAt: this.now(),
    };
    await this.store.saveProject(project);
    this.update({ error: '' });
    await this.load();
    return project;
  }

  /** Brings back what the server has (e.g. after reinstalling the app). Needs the network. */
  async refreshFromServer(): Promise<void> {
    this.update({ syncing: true, error: '' });
    try {
      await this.sync.pullFromServer();
    } catch (error) {
      this.update({ error: messageOf(error, coreText().cannotReachServer()) });
    }
    this.update({ syncing: false });
    await this.load();
  }

  async remove(projectLocalId: string): Promise<void> {
    try {
      await this.sync.deleteProject(projectLocalId);
      this.update({ error: '' });
    } catch (error) {
      this.update({ error: messageOf(error, coreText().couldNotDeleteProject) });
    }
    await this.load();
  }
}
