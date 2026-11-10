import { describe, expect, it, vi } from 'vitest';
import { ProjectsPresenter, type ProjectsApi } from '../src/projectsPresenter';
import type { Project } from '../src/types';

const project = (id: string, name = id): Project => ({
  id,
  name,
  createdAt: '2026-01-01T00:00:00Z',
  photoCount: 0,
  modelAvailable: false,
});

function makeApi(overrides: Partial<ProjectsApi> = {}): ProjectsApi {
  return {
    listProjects: vi.fn(async () => [project('a'), project('b')]),
    createProject: vi.fn(async (name: string) => project('new', name)),
    deleteProject: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe('ProjectsPresenter', () => {
  it('loads the projects', async () => {
    const presenter = new ProjectsPresenter(makeApi());
    await presenter.load();
    expect(presenter.getState()).toMatchObject({ loading: false, error: '' });
    expect(presenter.getState().projects.map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('is loading while the request is pending', async () => {
    let resolve!: (p: Project[]) => void;
    const presenter = new ProjectsPresenter(
      makeApi({ listProjects: () => new Promise((r) => (resolve = r)) }),
    );
    const pending = presenter.load();
    expect(presenter.getState().loading).toBe(true);
    resolve([]);
    await pending;
    expect(presenter.getState().loading).toBe(false);
  });

  it('reports a loading failure', async () => {
    const presenter = new ProjectsPresenter(
      makeApi({
        listProjects: async () => {
          throw new Error('Cannot reach the server');
        },
      }),
    );
    await presenter.load();
    expect(presenter.getState()).toMatchObject({ loading: false, error: 'Cannot reach the server' });
  });

  it('creates a project with a trimmed name and puts it first', async () => {
    const api = makeApi();
    const presenter = new ProjectsPresenter(api);
    await presenter.load();
    const created = await presenter.create('  Train  ');
    expect(api.createProject).toHaveBeenCalledWith('Train');
    expect(created?.name).toBe('Train');
    expect(presenter.getState().projects[0]?.id).toBe('new');
  });

  it('refuses an empty name without calling the API', async () => {
    const api = makeApi();
    const presenter = new ProjectsPresenter(api);
    expect(await presenter.create('   ')).toBeNull();
    expect(api.createProject).not.toHaveBeenCalled();
    expect(presenter.getState().error).toBe('Project name is required');
  });

  it('reports a creation failure', async () => {
    const presenter = new ProjectsPresenter(
      makeApi({
        createProject: async () => {
          throw new Error('boom');
        },
      }),
    );
    expect(await presenter.create('x')).toBeNull();
    expect(presenter.getState().error).toBe('boom');
  });

  it('removes a project from the list', async () => {
    const presenter = new ProjectsPresenter(makeApi());
    await presenter.load();
    await presenter.remove('a');
    expect(presenter.getState().projects.map((p) => p.id)).toEqual(['b']);
  });

  it('keeps the project when deletion fails', async () => {
    const presenter = new ProjectsPresenter(
      makeApi({
        deleteProject: async () => {
          throw new Error('nope');
        },
      }),
    );
    await presenter.load();
    await presenter.remove('a');
    expect(presenter.getState().projects).toHaveLength(2);
    expect(presenter.getState().error).toBe('nope');
  });
});
