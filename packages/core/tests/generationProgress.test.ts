import { describe, expect, it, vi } from 'vitest';
import { JOB_POLL_MS } from '../src/offline/projectPresenter';
import { generationSummary, ModelsPresenter, type ModelGateway } from '../src/studio/modelsPresenter';
import type { Job, Project } from '../src/types';

const project = (id: string, modelAvailable = false): Project => ({
  id,
  name: `P${id}`,
  createdAt: `2026-12-0${id}T00:00:00Z`,
  photoCount: 3,
  modelAvailable,
});

const job = (projectId: string, status: Job['status'], progress = 0, extra: Partial<Job> = {}): Job => ({
  id: `j${projectId}`,
  projectId,
  status,
  progress,
  quality: 'fast',
  ...extra,
});

/** Runs scheduled tasks by hand, like a clock the test controls. */
function manualClock() {
  const tasks: { task: () => void; ms: number }[] = [];
  return {
    schedule: (task: () => void, ms: number) => {
      const entry = { task, ms };
      tasks.push(entry);
      return () => tasks.splice(tasks.indexOf(entry), 1);
    },
    pending: () => tasks.length,
    delays: () => tasks.map((t) => t.ms),
    async tick() {
      const next = tasks.shift();
      next?.task();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}

describe('generationSummary', () => {
  it('describes a generation in progress, waiting, or failed', () => {
    expect(generationSummary(job('1', 'running', 0.456))).toBe('Generating (quick preview)… 46%');
    expect(generationSummary(job('1', 'queued', 0, { quality: 'final' }))).toBe(
      'Generation waiting to start (best quality)',
    );
    expect(generationSummary(job('1', 'failed', 0.2, { error: 'GPU full' }))).toBe(
      'Last generation failed: GPU full',
    );
    expect(generationSummary(job('1', 'failed', 0.2))).toBe('Last generation failed');
  });

  it('says nothing for a finished or missing generation', () => {
    expect(generationSummary(job('1', 'succeeded', 1))).toBeNull();
    expect(generationSummary(undefined)).toBeNull();
  });

  it('counts a job from an older server as best quality', () => {
    expect(generationSummary({ id: 'j', projectId: '1', status: 'running', progress: 0.1 })).toBe(
      'Generating (best quality)… 10%',
    );
  });
});

describe('ModelsPresenter following generations', () => {
  it('loads the latest generation of every project', async () => {
    const gateway: ModelGateway = {
      listProjects: vi.fn(async () => [project('1', true), project('2')]),
      downloadModel: vi.fn(),
      getJob: vi.fn(async (id: string) => (id === '2' ? job('2', 'failed', 0.3) : null)),
    };
    const clock = manualClock();
    const presenter = new ModelsPresenter(gateway, clock.schedule);
    await presenter.load();
    expect(presenter.getState().jobs).toEqual({ '2': job('2', 'failed', 0.3) });
    expect(clock.pending()).toBe(0); // nothing running: no checking
  });

  it('reads the generations from the list, without asking each project', async () => {
    const gateway: ModelGateway = {
      listProjects: vi.fn(async () => [
        { ...project('1', true), latestJob: null },
        { ...project('2'), latestJob: job('2', 'failed', 0.3) },
      ]),
      downloadModel: vi.fn(),
      getJob: vi.fn(async () => null),
    };
    const clock = manualClock();
    const presenter = new ModelsPresenter(gateway, clock.schedule);
    await presenter.load();
    expect(presenter.getState().jobs).toEqual({ '2': job('2', 'failed', 0.3) });
    expect(gateway.getJob).not.toHaveBeenCalled(); // no "404 no job" for project 1 any more
    expect(clock.pending()).toBe(0);
  });

  it('still follows a running generation found in the list', async () => {
    const gateway: ModelGateway = {
      listProjects: vi.fn(async () => [{ ...project('1'), latestJob: job('1', 'running', 0.2) }]),
      downloadModel: vi.fn(),
      getJob: vi.fn(async () => job('1', 'running', 0.7)),
    };
    const clock = manualClock();
    const presenter = new ModelsPresenter(gateway, clock.schedule);
    await presenter.load();
    expect(presenter.getState().jobs['1']?.progress).toBe(0.2);
    expect(gateway.getJob).not.toHaveBeenCalled();
    await clock.tick();
    expect(gateway.getJob).toHaveBeenCalledWith('1');
    expect(presenter.getState().jobs['1']?.progress).toBe(0.7);
  });

  it('checks a running generation every few seconds, then refreshes the project', async () => {
    let progress = 0.2;
    let finished = false;
    const gateway: ModelGateway = {
      listProjects: vi.fn(async () => [project('1', finished)]),
      downloadModel: vi.fn(),
      getJob: vi.fn(async () =>
        finished ? job('1', 'succeeded', 1) : job('1', 'running', progress),
      ),
    };
    const clock = manualClock();
    const presenter = new ModelsPresenter(gateway, clock.schedule);
    await presenter.load();
    expect(clock.delays()).toEqual([JOB_POLL_MS]);

    progress = 0.6;
    await clock.tick();
    expect(presenter.getState().jobs['1']?.progress).toBe(0.6);
    expect(clock.pending()).toBe(1);

    finished = true;
    await clock.tick();
    await vi.waitFor(() => expect(presenter.getState().projects[0]?.modelAvailable).toBe(true));
    expect(presenter.getState().jobs['1']?.status).toBe('succeeded');
    expect(clock.pending()).toBe(0); // done: no more checking
    expect(gateway.listProjects).toHaveBeenCalledTimes(2);
  });

  it('keeps the list usable when a status cannot be read', async () => {
    const gateway: ModelGateway = {
      listProjects: vi.fn(async () => [project('1', true), project('2')]),
      downloadModel: vi.fn(),
      getJob: vi.fn(async (id: string) => {
        if (id === '1') throw new Error('network');
        return job('2', 'running', 0.5);
      }),
    };
    const presenter = new ModelsPresenter(gateway, manualClock().schedule);
    await presenter.load();
    expect(presenter.getState()).toMatchObject({ error: '', jobs: { '2': { progress: 0.5 } } });
    expect(presenter.getState().projects).toHaveLength(2);
  });

  it('stops checking on demand, and a new load never doubles the checks', async () => {
    const gateway: ModelGateway = {
      listProjects: vi.fn(async () => [project('1')]),
      downloadModel: vi.fn(),
      getJob: vi.fn(async () => job('1', 'running', 0.1)),
    };
    const clock = manualClock();
    const presenter = new ModelsPresenter(gateway, clock.schedule);
    await presenter.load();
    await presenter.load();
    expect(clock.pending()).toBe(1);
    presenter.stopFollowing();
    expect(clock.pending()).toBe(0);
  });
});
