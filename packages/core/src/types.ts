// Types mirroring contracts/openapi.yaml

export interface Health {
  status: 'ok';
  version: string;
}

export interface Project {
  id: string;
  name: string;
  createdAt: string;
  photoCount: number;
  modelAvailable: boolean;
}

export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export interface Job {
  id: string;
  projectId: string;
  status: JobStatus;
  progress: number;
  error?: string | null;
}

/** Where Splatia Cloud lives and how to authenticate against it. */
export interface ServerSettings {
  serverUrl: string;
  apiToken: string;
}
