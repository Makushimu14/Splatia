import {
  ApiClient,
  ApiError,
  type FetchLike,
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

  private async client(): Promise<ApiClient> {
    const settings = await this.settings.load();
    if (settings.serverUrl === '' || settings.apiToken === '') {
      throw new ApiError('Set the server address and access token in Settings first');
    }
    return new ApiClient(settings, this.fetchFn);
  }
}
