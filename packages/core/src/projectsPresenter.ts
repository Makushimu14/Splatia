import type { ApiClient } from './apiClient';
import { StatefulPresenter } from './presenter';
import type { Project } from './types';

export type ProjectsApi = Pick<ApiClient, 'listProjects' | 'createProject' | 'deleteProject'>;

export interface ProjectsState {
  projects: Project[];
  loading: boolean;
  error: string;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Projects list screen: load, create and delete. */
export class ProjectsPresenter extends StatefulPresenter<ProjectsState> {
  constructor(private readonly api: ProjectsApi) {
    super({ projects: [], loading: false, error: '' });
  }

  async load(): Promise<void> {
    this.update({ loading: true, error: '' });
    try {
      this.update({ projects: await this.api.listProjects(), loading: false });
    } catch (error) {
      this.update({ loading: false, error: messageOf(error, 'Could not load the projects') });
    }
  }

  /** Returns the created project, or null if the name is empty or the call failed. */
  async create(name: string): Promise<Project | null> {
    const trimmed = name.trim();
    if (trimmed === '') {
      this.update({ error: 'Project name is required' });
      return null;
    }
    try {
      const project = await this.api.createProject(trimmed);
      this.update({ projects: [project, ...this.getState().projects], error: '' });
      return project;
    } catch (error) {
      this.update({ error: messageOf(error, 'Could not create the project') });
      return null;
    }
  }

  async remove(projectId: string): Promise<void> {
    try {
      await this.api.deleteProject(projectId);
      this.update({
        projects: this.getState().projects.filter((p) => p.id !== projectId),
        error: '',
      });
    } catch (error) {
      this.update({ error: messageOf(error, 'Could not delete the project') });
    }
  }
}
