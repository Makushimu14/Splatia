import { File } from 'expo-file-system';
import type { PhotoFile } from '@splatia/core';

/**
 * Expo's global fetch follows the web standard: a multipart part must be a File/Blob.
 * The legacy React Native `{ uri, name, type }` object is not understood by it.
 */
export function toUploadableFile(photo: PhotoFile): Blob {
  return new File(photo.uri) as unknown as Blob;
}
