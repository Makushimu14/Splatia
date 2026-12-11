import { describe, expect, it, vi } from 'vitest';
import type { ServerSettings } from '@splatia/core';
import { toIpcResult, unwrapIpcResult } from '../src/shared/ipcResult';
import { ServerModelGateway } from '../src/main/serverModelGateway';

const settings = (value: ServerSettings) => ({ load: async () => value });
const configured = { serverUrl: 'http://srv:8000', apiToken: 'secret' };

describe('ServerModelGateway', () => {
  it('lists the projects with the saved settings', async () => {
    const fetchFn = vi.fn(async () => Response.json([{ id: '1' }]));
    const gateway = new ServerModelGateway(settings(configured), fetchFn);
    expect(await gateway.listProjects()).toEqual([{ id: '1' }]);
    expect(fetchFn).toHaveBeenCalledWith('http://srv:8000/projects', expect.anything());
  });

  it('downloads a model', async () => {
    const fetchFn = vi.fn(async () => new Response(new Uint8Array([9])));
    const bytes = await new ServerModelGateway(settings(configured), fetchFn).downloadModel('p1');
    expect([...new Uint8Array(bytes)]).toEqual([9]);
    expect(fetchFn).toHaveBeenCalledWith('http://srv:8000/projects/p1/model', expect.anything());
  });

  it('asks for the settings when they are missing', async () => {
    const fetchFn = vi.fn();
    const gateway = new ServerModelGateway(settings({ serverUrl: '', apiToken: '' }), fetchFn);
    await expect(gateway.listProjects()).rejects.toThrow(/Settings/);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('reads the settings again on every call', async () => {
    let current: ServerSettings = { serverUrl: 'http://old:8000', apiToken: 't' };
    const fetchFn = vi.fn(async () => Response.json([]));
    const gateway = new ServerModelGateway({ load: async () => current }, fetchFn);
    await gateway.listProjects();
    current = { serverUrl: 'http://new:8000', apiToken: 't' };
    await gateway.listProjects();
    expect(fetchFn).toHaveBeenLastCalledWith('http://new:8000/projects', expect.anything());
  });
});

describe('IPC results', () => {
  it('carries a value through', async () => {
    expect(unwrapIpcResult(await toIpcResult(async () => 3))).toBe(3);
  });

  it('keeps the original error message', async () => {
    const result = await toIpcResult(async () => {
      throw new Error('model not available');
    });
    expect(result).toEqual({ ok: false, error: 'model not available' });
    expect(() => unwrapIpcResult(result)).toThrow('model not available');
  });
});
