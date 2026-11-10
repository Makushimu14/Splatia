import type { FetchLike } from '../src/apiClient';

export interface RecordedCall {
  url: string;
  init?: RequestInit;
}

/** Builds a fake fetch answering from a route table: "METHOD /path" -> response. */
export function fakeFetch(routes: Record<string, () => Response>): {
  fetch: FetchLike;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, init });
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    const handler = routes[`${init?.method ?? 'GET'} ${path}`];
    if (!handler) {
      throw new Error(`unexpected request ${init?.method} ${path}`);
    }
    return handler();
  };
  return { fetch, calls };
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
