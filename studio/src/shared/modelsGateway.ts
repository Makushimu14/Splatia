export type { ModelGateway } from '@splatia/core';

/** IPC channels for the server's projects and models. */
export const MODELS_CHANNELS = {
  listProjects: 'models:list-projects',
  downloadModel: 'models:download',
  getJob: 'models:get-job',
} as const;
