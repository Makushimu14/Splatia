import { StatefulPresenter } from '../presenter';
import type { Project } from '../types';
import { plyVertexCount } from './plyInfo';

/** What the studio needs from the server (through the desktop app's main process). */
export interface ModelGateway {
  listProjects(): Promise<Project[]>;
  downloadModel(projectId: string): Promise<ArrayBuffer>;
}

export interface OpenedModel {
  project: Project;
  bytes: ArrayBuffer;
  splatCount: number;
}

export interface ModelsState {
  projects: Project[];
  loading: boolean;
  /** Project whose model is being downloaded. */
  openingId: string | null;
  error: string;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Studio home: the server's projects, and opening one's 3D model. */
export class ModelsPresenter extends StatefulPresenter<ModelsState> {
  constructor(private readonly gateway: ModelGateway) {
    super({ projects: [], loading: false, openingId: null, error: '' });
  }

  async load(): Promise<void> {
    this.update({ loading: true, error: '' });
    try {
      const projects = await this.gateway.listProjects();
      projects.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      this.update({ projects, loading: false });
    } catch (error) {
      this.update({ loading: false, error: messageOf(error, 'Could not load the projects') });
    }
  }

  /** Downloads and checks the model; null (with a message) when there is nothing to show. */
  async open(project: Project): Promise<OpenedModel | null> {
    if (!project.modelAvailable) {
      this.update({ error: `"${project.name}" has no 3D model yet: generate it from the phone first.` });
      return null;
    }
    if (this.getState().openingId !== null) return null;
    this.update({ openingId: project.id, error: '' });
    try {
      const bytes = await this.gateway.downloadModel(project.id);
      const splatCount = plyVertexCount(bytes);
      if (splatCount === null) {
        this.update({ error: `The model of "${project.name}" is not a PLY file.` });
        return null;
      }
      if (splatCount === 0) {
        this.update({
          error: `The model of "${project.name}" is empty (made by an older test server): generate it again.`,
        });
        return null;
      }
      return { project, bytes, splatCount };
    } catch (error) {
      this.update({ error: messageOf(error, 'Could not download the model') });
      return null;
    } finally {
      this.update({ openingId: null });
    }
  }
}
