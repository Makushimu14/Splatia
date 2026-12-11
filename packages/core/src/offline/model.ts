import type { GeoPoint, PhotoFile } from '../types';

/** A photo chosen by the user, with its (optional) GPS position. */
export interface PickedPhoto {
  file: PhotoFile;
  location: GeoPoint | null;
  /**
   * Identifies the original in the phone's photo library (its asset id, or else its name
   * and size), so the same photo picked twice is noticed. Null when unknown.
   */
  sourceKey?: string | null;
}

/**
 * A project as the phone knows it. `localId` is also sent to the server as `clientId`,
 * so creating it again after a lost connection never makes a duplicate.
 */
export interface LocalProject {
  localId: string;
  name: string;
  /** Server id, null until the project has been created on the server. */
  remoteId: string | null;
  createdAt: string;
}

export type PhotoSyncStatus = 'pending' | 'uploaded' | 'failed';

export interface LocalPhoto {
  /** Also the photo's `clientId` on the server. */
  localId: string;
  projectLocalId: string;
  fileName: string;
  mimeType: string;
  /** Copy kept by the app until the upload succeeds; null afterwards. */
  localUri: string | null;
  location: GeoPoint | null;
  status: PhotoSyncStatus;
  remoteId: string | null;
  error: string | null;
  createdAt: string;
  /** See PickedPhoto.sourceKey; absent for photos added by older versions or from the server. */
  sourceKey?: string | null;
}

/** Port: the phone's database (SQLite on mobile, in memory in tests). */
export interface LocalStore {
  listProjects(): Promise<LocalProject[]>;
  getProject(localId: string): Promise<LocalProject | null>;
  /** Inserts or replaces. */
  saveProject(project: LocalProject): Promise<void>;
  /** Also removes the project's photos. */
  deleteProject(localId: string): Promise<void>;
  listPhotos(projectLocalId: string): Promise<LocalPhoto[]>;
  /** Inserts or replaces. */
  savePhoto(photo: LocalPhoto): Promise<void>;
  /** Does nothing if the photo is already gone. */
  deletePhoto(localId: string): Promise<void>;
}

/** Port: where the app keeps its own copy of a photo until it is uploaded. */
export interface PhotoFileStore {
  /** Copies the picked file into the app's storage and returns the copy's uri. */
  importPhoto(sourceUri: string, localId: string, fileName: string): Promise<string>;
  /** Deletes a copy; does nothing if it is already gone. */
  remove(uri: string): Promise<void>;
}

const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Identifier generated on the phone, valid as a server `clientId` ([A-Za-z0-9_-]{1,64}).
 * Time prefix + 16 random characters: unique enough for one person's devices.
 */
export function createLocalId(random: () => number = Math.random, now: () => number = Date.now): string {
  let suffix = '';
  for (let i = 0; i < 16; i++) {
    suffix += ID_ALPHABET[Math.floor(random() * ID_ALPHABET.length) % ID_ALPHABET.length];
  }
  return `${now().toString(36)}-${suffix}`;
}
