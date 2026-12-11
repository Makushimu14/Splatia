import { StatefulPresenter } from '../presenter';
import type { Project } from '../types';
import { isPointCloudOnly, plyVertexCount } from './plyInfo';

/** What the studio needs from the server (through the desktop app's main process). */
export interface ModelGateway {
  listProjects(): Promise<Project[]>;
  downloadModel(projectId: string): Promise<ArrayBuffer>;
}

export interface OpenedModel {
  /** What the viewer shows as the model's name: the project, or the file. */
  title: string;
  bytes: ArrayBuffer;
  splatCount: number;
  /** Only coloured points (e.g. COLMAP's input.ply), not a trained model. */
  pointCloudOnly: boolean;
}

export interface ModelsState {
  projects: Project[];
  loading: boolean;
  /** Project whose model is being downloaded, or LOCAL_FILE while a file is read. */
  openingId: string | null;
  error: string;
}

/** `openingId` while a file from the computer is being read. */
export const LOCAL_FILE = 'local-file';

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
      return this.check(project.name, bytes, {
        notPly: `The model of "${project.name}" is not a PLY file.`,
        empty: `The model of "${project.name}" is empty (made by an older test server): generate it again.`,
      });
    } catch (error) {
      this.update({ error: messageOf(error, 'Could not download the model') });
      return null;
    } finally {
      this.update({ openingId: null });
    }
  }

  /**
   * Opens a model file from the computer (for example one trained by hand).
   * `read` gives its bytes; it is only called once nothing else is being opened.
   */
  async openFile(fileName: string, read: () => Promise<ArrayBuffer>): Promise<OpenedModel | null> {
    if (this.getState().openingId !== null) return null;
    if (!/\.ply$/i.test(fileName)) {
      this.update({ error: `"${fileName}" is not a .ply file.` });
      return null;
    }
    this.update({ openingId: LOCAL_FILE, error: '' });
    try {
      return this.check(fileName, await read(), {
        notPly: `"${fileName}" is not a valid PLY file.`,
        empty: `"${fileName}" contains no splats.`,
      });
    } catch (error) {
      this.update({ error: messageOf(error, `Could not read "${fileName}"`) });
      return null;
    } finally {
      this.update({ openingId: null });
    }
  }

  private check(
    title: string,
    bytes: ArrayBuffer,
    messages: { notPly: string; empty: string },
  ): OpenedModel | null {
    const splatCount = plyVertexCount(bytes);
    if (splatCount === null || splatCount === 0) {
      this.update({ error: splatCount === null ? messages.notPly : messages.empty });
      return null;
    }
    return { title, bytes, splatCount, pointCloudOnly: isPointCloudOnly(bytes) };
  }
}
