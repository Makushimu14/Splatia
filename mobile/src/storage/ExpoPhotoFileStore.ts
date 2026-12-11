import { Directory, File, Paths } from 'expo-file-system';
import type { PhotoFileStore } from '@splatia/core';
import { photoCopyName } from './photoCopyName';

/**
 * Keeps a copy of each picked photo in the app's documents folder: the picker's files live
 * in a cache the system may empty before the photo is sent.
 */
export class ExpoPhotoFileStore implements PhotoFileStore {
  private readonly folder = new Directory(Paths.document, 'photos');

  async importPhoto(sourceUri: string, localId: string, fileName: string): Promise<string> {
    this.folder.create({ idempotent: true, intermediates: true });
    const copy = new File(this.folder, photoCopyName(localId, fileName));
    await new File(sourceUri).copy(copy);
    return copy.uri;
  }

  async remove(uri: string): Promise<void> {
    const file = new File(uri);
    if (file.exists) file.delete();
  }
}
