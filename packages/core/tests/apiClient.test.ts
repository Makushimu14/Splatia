import { describe, expect, it } from 'vitest';
import { ApiClient, ApiError } from '../src/apiClient';
import { fakeFetch, json } from './helpers';

const settings = { serverUrl: 'http://srv:8000', apiToken: 'secret' };

describe('ApiClient', () => {
  it('does not send the token to /health', async () => {
    const { fetch, calls } = fakeFetch({
      'GET /health': () => json({ status: 'ok', version: '0.1.0' }),
    });
    const health = await new ApiClient(settings, fetch).getHealth();
    expect(health.version).toBe('0.1.0');
    expect(calls[0]?.init?.headers).not.toHaveProperty('Authorization');
  });

  it('sends the bearer token on authenticated calls', async () => {
    const { fetch, calls } = fakeFetch({ 'GET /projects': () => json([]) });
    await new ApiClient(settings, fetch).listProjects();
    expect(calls[0]?.init?.headers).toMatchObject({ Authorization: 'Bearer secret' });
  });

  it('creates a project with a JSON body', async () => {
    const project = { id: '1', name: 'Train', createdAt: 'x', photoCount: 0, modelAvailable: false };
    const { fetch, calls } = fakeFetch({ 'POST /projects': () => json(project, 201) });
    const created = await new ApiClient(settings, fetch).createProject('Train');
    expect(created.id).toBe('1');
    expect(calls[0]?.init?.body).toBe(JSON.stringify({ name: 'Train' }));
  });

  it('handles 204 responses', async () => {
    const { fetch } = fakeFetch({
      'DELETE /projects/1': () => new Response(null, { status: 204 }),
    });
    await expect(new ApiClient(settings, fetch).deleteProject('1')).resolves.toBeUndefined();
  });

  it('exposes the server error detail and status', async () => {
    const { fetch } = fakeFetch({ 'POST /projects/1/job': () => json({ detail: 'busy' }, 409) });
    await expect(new ApiClient(settings, fetch).startJob('1')).rejects.toMatchObject({
      message: 'busy',
      status: 409,
    });
  });

  it('wraps network failures', async () => {
    const failing = async () => {
      throw new TypeError('network down');
    };
    await expect(new ApiClient(settings, failing).listProjects()).rejects.toBeInstanceOf(ApiError);
  });
});
