import { JOB_POLL_MS, type Scheduler } from '../offline/projectPresenter';
import { StatefulPresenter } from '../presenter';
import type { Job, Project } from '../types';
import { isPointCloudOnly, plyVertexCount } from './plyInfo';

/** What the studio needs from the server (through the desktop app's main process). */
export interface ModelGateway {
  listProjects(): Promise<Project[]>;
  downloadModel(projectId: string): Promise<ArrayBuffer>;
  /** The project's latest generation, or null if it never had one. */
  getJob(projectId: string): Promise<Job | null>;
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
  /** Latest generation of each project that had one, by project id. */
  jobs: Record<string, Job>;
  loading: boolean;
  /** Project whose model is being downloaded, or LOCAL_FILE while a file is read. */
  openingId: string | null;
  error: string;
}

/** `openingId` while a file from the computer is being read. */
export const LOCAL_FILE = 'local-file';

const timeoutScheduler: Scheduler = (task, ms) => {
  const handle = setTimeout(task, ms);
  return () => clearTimeout(handle);
};

function isActive(job: Job | undefined): boolean {
  return job?.status === 'queued' || job?.status === 'running';
}

const QUALITY_NAME = { fast: 'quick preview', final: 'best quality' } as const;

/**
 * One line about a project's latest generation for the project list, or null when there is
 * nothing to say (finished, or never generated).
 */
export function generationSummary(job: Job | undefined): string | null {
  if (job === undefined) return null;
  const quality = QUALITY_NAME[job.quality ?? 'final'];
  switch (job.status) {
    case 'queued':
      return `Generation waiting to start (${quality})`;
    case 'running':
      return `Generating (${quality})… ${Math.round(job.progress * 100)}%`;
    case 'failed':
      return `Last generation failed${job.error ? `: ${job.error}` : ''}`;
    default:
      return null;
  }
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Studio home: the server's projects, and opening one's 3D model. */
export class ModelsPresenter extends StatefulPresenter<ModelsState> {
  constructor(
    private readonly gateway: ModelGateway,
    private readonly schedule: Scheduler = timeoutScheduler,
  ) {
    super({ projects: [], jobs: {}, loading: false, openingId: null, error: '' });
  }

  private cancelPoll: (() => void) | null = null;

  /** Loads the projects and their latest generation; follows the running ones. */
  async load(): Promise<void> {
    this.stopFollowing();
    this.update({ loading: true, error: '' });
    try {
      const projects = await this.gateway.listProjects();
      projects.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const jobs = await this.fetchJobs(projects.map((p) => p.id));
      this.update({ projects, jobs, loading: false });
    } catch (error) {
      this.update({ loading: false, error: messageOf(error, 'Could not load the projects') });
      return;
    }
    this.followRunning();
  }

  /** Stops checking the running generations (the next load starts again). */
  stopFollowing(): void {
    this.cancelPoll?.();
    this.cancelPoll = null;
  }

  private followRunning(): void {
    const running = Object.values(this.getState().jobs).filter(isActive);
    if (running.length === 0) return;
    this.cancelPoll = this.schedule(() => {
      this.cancelPoll = null;
      void this.checkRunning(running.map((job) => job.projectId));
    }, JOB_POLL_MS);
  }

  private async checkRunning(projectIds: string[]): Promise<void> {
    const updated = await this.fetchJobs(projectIds);
    const jobs = { ...this.getState().jobs, ...updated };
    this.update({ jobs });
    // A generation that ended changes the project (its model is ready, or still missing).
    if (projectIds.some((id) => updated[id] !== undefined && !isActive(updated[id]))) {
      await this.load();
      return;
    }
    this.followRunning();
  }

  /** Latest generation per project; a project whose status cannot be read is left out. */
  private async fetchJobs(projectIds: string[]): Promise<Record<string, Job>> {
    const results = await Promise.all(
      projectIds.map(async (id) => {
        try {
          return await this.gateway.getJob(id);
        } catch {
          return null; // the list stays usable even if one status cannot be read
        }
      }),
    );
    const jobs: Record<string, Job> = {};
    for (const job of results) if (job !== null) jobs[job.projectId] = job;
    return jobs;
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
