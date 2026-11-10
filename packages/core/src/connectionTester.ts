import { ApiClient, ApiError, type FetchLike } from './apiClient';
import { InvalidServerUrlError, normalizeServerUrl } from './serverUrl';

export type ConnectionResult =
  | { ok: true; serverVersion: string }
  | { ok: false; reason: 'invalid-url' | 'unreachable' | 'unauthorized'; message: string };

/**
 * Checks that the address points to a Splatia Cloud and that the token is accepted.
 * /health is public, so the token is verified with an authenticated call.
 */
export async function testConnection(
  rawUrl: string,
  apiToken: string,
  fetchFn?: FetchLike,
): Promise<ConnectionResult> {
  let serverUrl: string;
  try {
    serverUrl = normalizeServerUrl(rawUrl);
  } catch (error) {
    const message = error instanceof InvalidServerUrlError ? error.message : 'Invalid address';
    return { ok: false, reason: 'invalid-url', message };
  }

  const client = new ApiClient({ serverUrl, apiToken }, fetchFn);
  try {
    const health = await client.getHealth();
    await client.listProjects();
    return { ok: true, serverVersion: health.version };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return { ok: false, reason: 'unauthorized', message: 'Invalid access token' };
    }
    const message = error instanceof ApiError ? error.message : 'Cannot reach the server';
    return { ok: false, reason: 'unreachable', message };
  }
}
