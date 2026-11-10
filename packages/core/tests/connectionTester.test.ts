import { describe, expect, it } from 'vitest';
import { testConnection } from '../src/connectionTester';
import { fakeFetch, json } from './helpers';

const health = () => json({ status: 'ok', version: '0.1.0' });

describe('testConnection', () => {
  it('succeeds and reports the server version', async () => {
    const { fetch } = fakeFetch({ 'GET /health': health, 'GET /projects': () => json([]) });
    const result = await testConnection('http://srv:8000/', 'tok', fetch);
    expect(result).toEqual({ ok: true, serverVersion: '0.1.0' });
  });

  it('rejects an invalid address without calling the network', async () => {
    const { fetch, calls } = fakeFetch({});
    const result = await testConnection('nope', 'tok', fetch);
    expect(result).toMatchObject({ ok: false, reason: 'invalid-url' });
    expect(calls).toHaveLength(0);
  });

  it('reports a bad token', async () => {
    const { fetch } = fakeFetch({
      'GET /health': health,
      'GET /projects': () => json({ detail: 'invalid or missing token' }, 401),
    });
    expect(await testConnection('http://srv:8000', 'bad', fetch)).toMatchObject({
      ok: false,
      reason: 'unauthorized',
    });
  });

  it('reports an unreachable server', async () => {
    const failing = async () => {
      throw new TypeError('down');
    };
    expect(await testConnection('http://srv:8000', 'tok', failing)).toMatchObject({
      ok: false,
      reason: 'unreachable',
    });
  });
});
