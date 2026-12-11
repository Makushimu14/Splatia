import type { LocalPhoto, PickedPhoto } from './model';

export interface DuplicateCheck {
  /** Photos to add. */
  fresh: PickedPhoto[];
  /** Names of the picked photos left out because the project already has them. */
  duplicates: string[];
}

/**
 * Leaves out the picked photos the project already has, and those picked twice at once.
 *
 * A photo is recognised by its library key. Photos added by older versions, or that came
 * from the server, have no key: for them the file name decides, which is how a phone names
 * its photos (IMG_1234.jpg).
 */
export function splitDuplicates(
  picked: PickedPhoto[],
  existing: Pick<LocalPhoto, 'fileName' | 'sourceKey'>[],
): DuplicateCheck {
  const keys = new Set<string>();
  const namesWithoutKey = new Set<string>();
  for (const photo of existing) {
    if (photo.sourceKey) keys.add(photo.sourceKey);
    else namesWithoutKey.add(photo.fileName.toLowerCase());
  }
  const fresh: PickedPhoto[] = [];
  const duplicates: string[] = [];
  for (const photo of picked) {
    const key = photo.sourceKey ?? null;
    const name = photo.file.name.toLowerCase();
    const known = key !== null ? keys.has(key) || namesWithoutKey.has(name) : namesWithoutKey.has(name);
    if (known) {
      duplicates.push(photo.file.name);
      continue;
    }
    fresh.push(photo);
    if (key !== null) keys.add(key);
    else namesWithoutKey.add(name);
  }
  return { fresh, duplicates };
}
