import { describe, expect, it } from 'vitest';
import { splitDuplicates } from '../src/offline/duplicates';
import type { PickedPhoto } from '../src/offline/model';

const picked = (name: string, sourceKey: string | null = null): PickedPhoto => ({
  file: { uri: `file:///cache/${name}`, name, type: 'image/jpeg' },
  location: null,
  sourceKey,
});

describe('splitDuplicates', () => {
  it('keeps photos the project does not have', () => {
    const result = splitDuplicates([picked('a.jpg', 'k1'), picked('b.jpg', 'k2')], [
      { fileName: 'c.jpg', sourceKey: 'k3' },
    ]);
    expect(result.fresh.map((p) => p.file.name)).toEqual(['a.jpg', 'b.jpg']);
    expect(result.duplicates).toEqual([]);
  });

  it('recognises a photo picked again by its library key, whatever its name', () => {
    const result = splitDuplicates([picked('IMG_1 copy.jpg', 'k1')], [{ fileName: 'IMG_1.jpg', sourceKey: 'k1' }]);
    expect(result.fresh).toEqual([]);
    expect(result.duplicates).toEqual(['IMG_1 copy.jpg']);
  });

  it('two different photos with the same name are both kept when their keys differ', () => {
    const result = splitDuplicates([picked('IMG_1.jpg', 'other-phone')], [
      { fileName: 'IMG_1.jpg', sourceKey: 'my-phone' },
    ]);
    expect(result.fresh).toHaveLength(1);
  });

  it('falls back on the file name for photos added by older versions or from the server', () => {
    const existing = [{ fileName: 'IMG_1.jpg' }, { fileName: 'img_2.JPG', sourceKey: null }];
    const result = splitDuplicates([picked('IMG_1.jpg', 'k1'), picked('IMG_2.jpg'), picked('IMG_3.jpg')], existing);
    expect(result.duplicates).toEqual(['IMG_1.jpg', 'IMG_2.jpg']);
    expect(result.fresh.map((p) => p.file.name)).toEqual(['IMG_3.jpg']);
  });

  it('keeps only one of a photo picked twice in the same selection', () => {
    const result = splitDuplicates([picked('a.jpg', 'k1'), picked('a.jpg', 'k1'), picked('b.jpg'), picked('b.jpg')], []);
    expect(result.fresh.map((p) => p.file.name)).toEqual(['a.jpg', 'b.jpg']);
    expect(result.duplicates).toEqual(['a.jpg', 'b.jpg']);
  });
});
