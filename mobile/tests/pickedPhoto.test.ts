import { describe, expect, it } from 'vitest';
import {
  detectFormat,
  sourceKeyOf,
  toPickedPhoto,
  toPickResult,
  uploadFileName,
} from '../src/media/pickedPhoto';

describe('detectFormat', () => {
  it.each([
    ['image/jpeg', 'jpeg'],
    ['image/jpg', 'jpeg'],
    ['IMAGE/PNG', 'png'],
  ])('recognizes %s', (mimeType, expected) => {
    expect(detectFormat({ uri: 'u', mimeType })).toBe(expected);
  });

  it.each(['image/heic', 'image/heif', 'image/webp', 'image/gif'])('refuses %s', (mimeType) => {
    expect(detectFormat({ uri: 'u', mimeType })).toBeNull();
  });

  it('trusts the MIME type over a misleading extension', () => {
    expect(detectFormat({ uri: 'u', fileName: 'IMG.HEIC', mimeType: 'image/jpeg' })).toBe('jpeg');
    expect(detectFormat({ uri: 'u', fileName: 'IMG.jpg', mimeType: 'image/heic' })).toBeNull();
  });

  it('falls back to the extension when the MIME type is missing', () => {
    expect(detectFormat({ uri: 'u', fileName: 'a.PNG' })).toBe('png');
    expect(detectFormat({ uri: 'u', fileName: 'a.heic' })).toBeNull();
    expect(detectFormat({ uri: 'u', fileName: 'a.heif' })).toBeNull();
  });

  it('assumes JPEG when nothing tells the format', () => {
    expect(detectFormat({ uri: 'u' })).toBe('jpeg');
    expect(detectFormat({ uri: 'u', fileName: 'noextension' })).toBe('jpeg');
  });
});

describe('uploadFileName', () => {
  it('keeps the base name and uses the extension of the real format', () => {
    expect(uploadFileName({ uri: 'u', fileName: 'IMG_1.JPEG' }, 'jpeg', 0)).toBe('IMG_1.jpg');
    expect(uploadFileName({ uri: 'u', fileName: 'shot.png' }, 'png', 0)).toBe('shot.png');
  });

  it('fixes a HEIC name only because the content really is JPEG', () => {
    expect(uploadFileName({ uri: 'u', fileName: 'IMG_2.HEIC' }, 'jpeg', 0)).toBe('IMG_2.jpg');
  });

  it('generates a name when the file name is missing', () => {
    expect(uploadFileName({ uri: 'u', fileName: null }, 'jpeg', 2)).toBe('photo-3.jpg');
  });
});

describe('toPickedPhoto', () => {
  it('maps the asset and extracts the GPS', () => {
    const photo = toPickedPhoto(
      {
        uri: 'file:///a.jpg',
        fileName: 'a.jpg',
        mimeType: 'image/jpeg',
        exif: { GPSLatitude: 48.85, GPSLongitude: 2.35 },
      },
      0,
    );
    expect(photo?.file).toEqual({ uri: 'file:///a.jpg', name: 'a.jpg', type: 'image/jpeg' });
    expect(photo?.location).toMatchObject({ latitude: 48.85, longitude: 2.35 });
  });

  it('has no location when the EXIF has no GPS (still a valid photo)', () => {
    const photo = toPickedPhoto({ uri: 'u', fileName: 'a.jpg', mimeType: 'image/jpeg', exif: {} }, 0);
    expect(photo?.location).toBeNull();
  });

  it('returns null for HEIF instead of relabeling it as JPEG', () => {
    expect(toPickedPhoto({ uri: 'u', fileName: 'a.heif', mimeType: 'image/heif' }, 0)).toBeNull();
  });
});

describe('toPickResult', () => {
  it('separates usable photos from skipped ones', () => {
    const result = toPickResult([
      { uri: 'u1', fileName: 'ok.jpg', mimeType: 'image/jpeg' },
      { uri: 'u2', fileName: 'IMG_9.HEIC', mimeType: 'image/heic' },
      { uri: 'u3', mimeType: 'image/heif' },
    ]);
    expect(result.photos.map((p) => p.file.name)).toEqual(['ok.jpg']);
    expect(result.skipped).toEqual(['IMG_9.HEIC', 'photo 3']);
  });
});

describe('sourceKeyOf', () => {
  it('uses the library id when there is one', () => {
    expect(sourceKeyOf({ uri: 'u', assetId: 'ABC-1/L0/001', fileName: 'a.jpg', fileSize: 10 })).toBe(
      'asset:ABC-1/L0/001',
    );
  });

  it('falls back on the original name and size', () => {
    expect(sourceKeyOf({ uri: 'u', fileName: ' IMG_1.HEIC ', fileSize: 2048 })).toBe('file:IMG_1.HEIC|2048');
  });

  it('is unknown without an id, or without both a name and a size', () => {
    expect(sourceKeyOf({ uri: 'u' })).toBeNull();
    expect(sourceKeyOf({ uri: 'u', fileName: 'a.jpg' })).toBeNull();
    expect(sourceKeyOf({ uri: 'u', fileSize: 12 })).toBeNull();
    expect(sourceKeyOf({ uri: 'u', assetId: '', fileName: 'a.jpg', fileSize: 0 })).toBeNull();
  });

  it('travels with the picked photo', () => {
    expect(toPickedPhoto({ uri: 'u', fileName: 'a.jpg', mimeType: 'image/jpeg', assetId: 'X' }, 0)?.sourceKey).toBe(
      'asset:X',
    );
  });
});
