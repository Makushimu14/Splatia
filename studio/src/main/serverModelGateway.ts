import {
  ApiClient,
  ApiError,
  type FetchLike,
  type Job,
  type ModelGateway,
  type Project,
  type SettingsGateway,
} from '@splatia/core';

/** Talks to the server with the saved settings, read again on every call. */
export class ServerModelGateway implements ModelGateway {
  constructor(
    private readonly settings: Pick<SettingsGateway, 'load'>,
    private readonly fetchFn?: FetchLike,
  ) {}

  async listProjects(): Promise<Project[]> {
    return (await this.client()).listProjects();
  }

  async downloadModel(projectId: string): Promise<ArrayBuffer> {
    return (await this.client()).downloadModel(projectId);
  }

  async getJob(projectId: string): Promise<Job | null> {
    try {
      return await (await this.client()).getJob(projectId);
    } catch (error) {
      // 404: the project never had a generation, which is not an error here.
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }

  private async client(): Promise<ApiClient> {
    const settings = await this.settings.load();
    if (settings.serverUrl === '' || settings.apiToken === '') {
      throw new ApiError('Set the server address and access token in Settings first');
    }
    return new ApiClient(settings, this.fetchFn);
  }
}
