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
  clientId?: string | null;
  /** Latest generation (null: none yet); missing from servers older than 1.1. */
  latestJob?: Job | null;
}

/** GPS position of a photo. Always optional. */
export interface GeoPoint {
  latitude: number;
  longitude: number;
  altitude?: number | null;
}

export interface Photo {
  id: string;
  projectId: string;
  filename: string;
  location?: GeoPoint | null;
  clientId?: string | null;
}

/** A local photo to upload (React Native file descriptor, or a Blob on desktop). */
export interface PhotoFile {
  uri: string;
  name: string;
  type: string;
}

export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

/** fast: a quick look in a few minutes; final: the best the method gives, much longer. */
export type Quality = 'fast' | 'final';

export interface Job {
  id: string;
  projectId: string;
  status: JobStatus;
  progress: number;
  error?: string | null;
  /** Absent from servers older than the quality choice: those always made 'final'. */
  quality?: Quality;
}

/** Where Splatia Cloud lives and how to authenticate against it. */
export interface ServerSettings {
  serverUrl: string;
  apiToken: string;
}
