import type { Health, Job, Project, ServerSettings } from './types';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class ApiClient {
  private readonly baseUrl: string;

  constructor(
    settings: ServerSettings,
    private readonly fetchFn: FetchLike = (input, init) => fetch(input, init),
  ) {
    this.baseUrl = settings.serverUrl;
    this.token = settings.apiToken;
  }

  private readonly token: string;

  getHealth(): Promise<Health> {
    return this.request<Health>('GET', '/health', { auth: false });
  }

  listProjects(): Promise<Project[]> {
    return this.request<Project[]>('GET', '/projects');
  }

  createProject(name: string): Promise<Project> {
    return this.request<Project>('POST', '/projects', { json: { name } });
  }

  deleteProject(projectId: string): Promise<void> {
    return this.request<void>('DELETE', `/projects/${encodeURIComponent(projectId)}`);
  }

  startJob(projectId: string): Promise<Job> {
    return this.request<Job>('POST', `/projects/${encodeURIComponent(projectId)}/job`);
  }

  getJob(projectId: string): Promise<Job> {
    return this.request<Job>('GET', `/projects/${encodeURIComponent(projectId)}/job`);
  }

  private async request<T>(
    method: string,
    path: string,
    options: { json?: unknown; auth?: boolean } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (options.auth !== false) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    if (options.json !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: options.json !== undefined ? JSON.stringify(options.json) : undefined,
      });
    } catch {
      throw new ApiError('Cannot reach the server');
    }

    if (!response.ok) {
      throw new ApiError(await this.errorMessage(response), response.status);
    }
    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  }

  private async errorMessage(response: Response): Promise<string> {
    try {
      const body = (await response.json()) as { detail?: unknown };
      if (typeof body.detail === 'string') {
        return body.detail;
      }
    } catch {
      // body is not JSON: fall through
    }
    return `Request failed (${response.status})`;
  }
}
