import type { LocalPhoto } from '@splatia/core';
import type { ImageSourcePropType } from 'react-native';

/** Where a server photo can be loaded: its small version first, the full photo otherwise. */
export interface RemotePhotoSources {
  thumbnail: ImageSourcePropType;
  full: ImageSourcePropType;
}

export type RemotePhotoSource = (
  remoteProjectId: string,
  remotePhotoId: string,
) => RemotePhotoSources | null;

/**
 * Sources to try, in order, to show a photo in the list. A photo on this phone is read from
 * its file; one only on the server comes as a small thumbnail, with the full photo as a
 * fallback when the server cannot make one.
 */
export function photoSources(
  photo: Pick<LocalPhoto, 'localUri' | 'remoteId'>,
  remoteProjectId: string | null,
  remote: RemotePhotoSource,
): ImageSourcePropType[] {
  if (photo.localUri !== null) return [{ uri: photo.localUri }];
  if (remoteProjectId === null || photo.remoteId === null) return [];
  const sources = remote(remoteProjectId, photo.remoteId);
  return sources === null ? [] : [sources.thumbnail, sources.full];
}
