import type { GeoPoint, Health, Job, Photo, PhotoFile, Project, Quality, ServerSettings } from './types';
import { coreText } from './i18n/coreText';
import { getLocale } from './i18n/locale';

interface RequestOptions {
  json?: unknown;
  form?: FormData;
  auth?: boolean;
}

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

  /**
   * @param toUploadable converts a local photo descriptor into something the platform's
   *   fetch can put in a multipart body. Defaults to the descriptor itself, which only
   *   React Native's legacy fetch understands; Expo's fetch needs a `File` (see mobile).
   */
  constructor(
    settings: ServerSettings,
    private readonly fetchFn: FetchLike = (input, init) => fetch(input, init),
    private readonly toUploadable: (file: PhotoFile) => Blob = (file) => file as unknown as Blob,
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

  /** With a clientId, sending the same project twice returns the first one (no duplicate). */
  createProject(name: string, clientId?: string): Promise<Project> {
    const json = clientId === undefined ? { name } : { name, clientId };
    return this.request<Project>('POST', '/projects', { json });
  }

  listPhotos(projectId: string): Promise<Photo[]> {
    return this.request<Photo[]>('GET', `/projects/${encodeURIComponent(projectId)}/photos`);
  }

  /** Where to load a photo stored on the server (an image component can use it directly). */
  photoSource(projectId: string, photoId: string): { uri: string; headers: Record<string, string> } {
    return this.photoUrl(projectId, photoId, 'file');
  }

  /** A small upright version of a server photo (384 px at most), for grids and lists. */
  photoThumbnailSource(
    projectId: string,
    photoId: string,
  ): { uri: string; headers: Record<string, string> } {
    return this.photoUrl(projectId, photoId, 'thumbnail');
  }

  private photoUrl(
    projectId: string,
    photoId: string,
    kind: 'file' | 'thumbnail',
  ): { uri: string; headers: Record<string, string> } {
    const project = encodeURIComponent(projectId);
    return {
      uri: `${this.baseUrl}/projects/${project}/photos/${encodeURIComponent(photoId)}/${kind}`,
      headers: { Authorization: `Bearer ${this.token}` },
    };
  }

  deletePhoto(projectId: string, photoId: string): Promise<void> {
    const path = `/projects/${encodeURIComponent(projectId)}/photos/${encodeURIComponent(photoId)}`;
    return this.request<void>('DELETE', path);
  }

  deleteProject(projectId: string): Promise<void> {
    return this.request<void>('DELETE', `/projects/${encodeURIComponent(projectId)}`);
  }

  /**
   * Uploads one photo. GPS is optional: it is only sent when both coordinates are known.
   * `file` is a React Native file descriptor ({ uri, name, type }) or a Blob.
   * With a clientId, sending the same photo twice returns the first one (no duplicate).
   */
  uploadPhoto(
    projectId: string,
    file: PhotoFile | Blob,
    location?: GeoPoint | null,
    clientId?: string,
  ): Promise<Photo> {
    const form = new FormData();
    if (file instanceof Blob) {
      form.append('file', file);
    } else {
      // The explicit file name keeps the extension we computed (e.g. .HEIC -> .jpg).
      form.append('file', this.toUploadable(file), file.name);
    }
    if (clientId !== undefined) {
      form.append('clientId', clientId);
    }
    if (location) {
      form.append('latitude', String(location.latitude));
      form.append('longitude', String(location.longitude));
      if (location.altitude != null) {
        form.append('altitude', String(location.altitude));
      }
    }
    return this.request<Photo>('POST', `/projects/${encodeURIComponent(projectId)}/photos`, {
      form,
    });
  }

  /** Without a quality the server makes the final one. */
  startJob(projectId: string, quality?: Quality): Promise<Job> {
    const path = `/projects/${encodeURIComponent(projectId)}/job`;
    return this.request<Job>('POST', path, quality === undefined ? {} : { json: { quality } });
  }

  getJob(projectId: string): Promise<Job> {
    return this.request<Job>('GET', `/projects/${encodeURIComponent(projectId)}/job`);
  }

  /** The generated 3D model (PLY bytes). */
  async downloadModel(projectId: string): Promise<ArrayBuffer> {
    const response = await this.send('GET', `/projects/${encodeURIComponent(projectId)}/model`);
    return response.arrayBuffer();
  }

  private async request<T>(
    method: string,
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    const response = await this.send(method, path, options);
    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  }

  private async send(method: string, path: string, options: RequestOptions = {}): Promise<Response> {
    // The server writes its messages (errors, failed generations) in the app's language.
    const headers: Record<string, string> = { 'Accept-Language': getLocale() };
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
        // Multipart bodies must not get a Content-Type: fetch adds it with the boundary.
        body:
          options.form ?? (options.json !== undefined ? JSON.stringify(options.json) : undefined),
      });
    } catch (cause) {
      // Keep the underlying reason (e.g. "Network request failed"): it tells a refused
      // connection apart from a body the runtime could not send.
      throw new ApiError(coreText().cannotReachServer(cause instanceof Error ? cause.message : ''));
    }

    if (!response.ok) {
      throw new ApiError(await this.errorMessage(response), response.status);
    }
    return response;
  }

  private async errorMessage(response: Response): Promise<string> {
    try {
      const body = (await response.json()) as { detail?: unknown };
      if (typeof body.detail === 'string') {
        return body.detail;
      }
      // FastAPI validation errors: [{ loc: [...], msg: "..." }, ...]
      if (Array.isArray(body.detail)) {
        const messages = body.detail
          .map((issue: { loc?: unknown[]; msg?: unknown }) => {
            const field = Array.isArray(issue.loc) ? issue.loc.slice(1).join('.') : '';
            return field ? `${field}: ${String(issue.msg)}` : String(issue.msg);
          })
          .filter((message: string) => message !== 'undefined');
        if (messages.length > 0) {
          return `${messages.join('; ')} (${response.status})`;
        }
      }
    } catch {
      // body is not JSON: fall through
    }
    return coreText().requestFailed(response.status);
  }
}
