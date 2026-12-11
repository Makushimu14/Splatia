import { describe, expect, it, vi } from 'vitest';
import { ModelsPresenter, type ModelGateway } from '../src/studio/modelsPresenter';
import { plyVertexCount } from '../src/studio/plyInfo';
import type { Project } from '../src/types';

const ply = (count: number, extra = '') =>
  new TextEncoder().encode(`ply\nformat binary_little_endian 1.0\n${extra}element vertex ${count}\nproperty float x\nend_header\n\u0000\u0001`).buffer as ArrayBuffer;

const project = (id: string, extra: Partial<Project> = {}): Project => ({
  id,
  name: `P${id}`,
  createdAt: `2026-12-0${id}T00:00:00Z`,
  photoCount: 3,
  modelAvailable: true,
  ...extra,
});

function gateway(overrides: Partial<ModelGateway> = {}): ModelGateway {
  return {
    listProjects: vi.fn(async () => [project('1'), project('2')]),
    downloadModel: vi.fn(async () => ply(42)),
    ...overrides,
  };
}

describe('plyVertexCount', () => {
  it('reads the point count from the header', () => {
    expect(plyVertexCount(ply(1234))).toBe(1234);
    expect(plyVertexCount(ply(0))).toBe(0);
    expect(plyVertexCount(ply(7, 'comment made by test\n'))).toBe(7);
  });

  it('accepts Windows line endings', () => {
    const bytes = new TextEncoder().encode('ply\r\nformat ascii 1.0\r\nelement vertex 3\r\nend_header\r\n');
    expect(plyVertexCount(bytes.buffer as ArrayBuffer)).toBe(3);
  });

  it('returns null for anything else', () => {
    expect(plyVertexCount(new TextEncoder().encode('{"detail":"x"}').buffer as ArrayBuffer)).toBeNull();
    expect(plyVertexCount(new TextEncoder().encode('ply\nno header end').buffer as ArrayBuffer)).toBeNull();
    expect(plyVertexCount(new ArrayBuffer(0))).toBeNull();
  });
});

describe('ModelsPresenter', () => {
  it('lists the projects newest first', async () => {
    const presenter = new ModelsPresenter(gateway());
    await presenter.load();
    expect(presenter.getState().projects.map((p) => p.id)).toEqual(['2', '1']);
    expect(presenter.getState().loading).toBe(false);
  });

  it('reports a server error', async () => {
    const presenter = new ModelsPresenter(gateway({ listProjects: async () => { throw new Error('Cannot reach the server'); } }));
    await presenter.load();
    expect(presenter.getState()).toMatchObject({ loading: false, error: 'Cannot reach the server' });
  });

  it('opens a model and counts its splats', async () => {
    const presenter = new ModelsPresenter(gateway());
    const opened = await presenter.open(project('1'));
    expect(opened?.splatCount).toBe(42);
    expect(opened?.project.id).toBe('1');
    expect(presenter.getState()).toMatchObject({ openingId: null, error: '' });
  });

  it('does not download when there is no model yet', async () => {
    const api = gateway();
    const presenter = new ModelsPresenter(api);
    expect(await presenter.open(project('1', { modelAvailable: false }))).toBeNull();
    expect(api.downloadModel).not.toHaveBeenCalled();
    expect(presenter.getState().error).toMatch(/no 3D model yet/);
  });

  it('explains an empty model from the old test server', async () => {
    const presenter = new ModelsPresenter(gateway({ downloadModel: async () => ply(0) }));
    expect(await presenter.open(project('1'))).toBeNull();
    expect(presenter.getState().error).toMatch(/empty .* generate it again/);
  });

  it('rejects a file that is not a PLY and a failed download', async () => {
    const notPly = new ModelsPresenter(gateway({ downloadModel: async () => new ArrayBuffer(8) }));
    expect(await notPly.open(project('1'))).toBeNull();
    expect(notPly.getState().error).toMatch(/not a PLY/);

    const failing = new ModelsPresenter(gateway({ downloadModel: async () => { throw new Error('model not available'); } }));
    expect(await failing.open(project('1'))).toBeNull();
    expect(failing.getState()).toMatchObject({ openingId: null, error: 'model not available' });
  });

  it('ignores a second open while one is downloading', async () => {
    let finish: (bytes: ArrayBuffer) => void = () => undefined;
    const api = gateway({ downloadModel: vi.fn(() => new Promise<ArrayBuffer>((resolve) => { finish = resolve; })) });
    const presenter = new ModelsPresenter(api);
    const first = presenter.open(project('1'));
    expect(presenter.getState().openingId).toBe('1');
    expect(await presenter.open(project('2'))).toBeNull();
    finish(ply(5));
    expect((await first)?.splatCount).toBe(5);
    expect(api.downloadModel).toHaveBeenCalledTimes(1);
  });
});
