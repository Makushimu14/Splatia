import { extractGeoPoint, type PickedPhoto } from '@splatia/core';

/** The subset of an expo-image-picker asset we rely on. */
export interface PickerAsset {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  exif?: Record<string, unknown> | null;
  /** The photo library's id for this photo (iOS and Android); may be missing. */
  assetId?: string | null;
  fileSize?: number | null;
}

export type ImageFormat = 'jpeg' | 'png';

const FORMAT_BY_MIME: Record<string, ImageFormat> = {
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/png': 'png',
};
const FORMAT_BY_EXTENSION: Record<string, ImageFormat> = {
  jpg: 'jpeg',
  jpeg: 'jpeg',
  png: 'png',
};
const MIME_BY_FORMAT: Record<ImageFormat, string> = { jpeg: 'image/jpeg', png: 'image/png' };
const EXTENSION_BY_FORMAT: Record<ImageFormat, string> = { jpeg: '.jpg', png: '.png' };

function extensionOf(fileName: string | null | undefined): string {
  const match = /\.([^./\\]+)$/.exec((fileName ?? '').trim());
  return match?.[1]?.toLowerCase() ?? '';
}

/**
 * The real format of the picked file, or null if the server cannot use it (HEIC/HEIF, WebP…).
 * The MIME type wins; the extension is only a fallback when the MIME type is missing.
 */
export function detectFormat(asset: PickerAsset): ImageFormat | null {
  const mime = asset.mimeType?.toLowerCase();
  if (mime) return FORMAT_BY_MIME[mime] ?? null;
  const extension = extensionOf(asset.fileName);
  // No MIME type and no extension: assume the common case rather than refusing the photo.
  return extension === '' ? 'jpeg' : (FORMAT_BY_EXTENSION[extension] ?? null);
}

/** File name with the extension matching the real format (never relabels another format). */
export function uploadFileName(asset: PickerAsset, format: ImageFormat, index: number): string {
  const original = (asset.fileName ?? '').trim();
  const base = original.replace(/\.[^./\\]+$/, '') || `photo-${index + 1}`;
  return `${base}${EXTENSION_BY_FORMAT[format]}`;
}

/**
 * Recognises the same library photo when it is picked again: the library's id when the
 * system gives it, otherwise the original name and size together. Null when neither is known.
 */
export function sourceKeyOf(asset: PickerAsset): string | null {
  if (asset.assetId) return `asset:${asset.assetId}`;
  const name = (asset.fileName ?? '').trim();
  if (name !== '' && typeof asset.fileSize === 'number' && asset.fileSize > 0) {
    return `file:${name}|${asset.fileSize}`;
  }
  return null;
}

/** Maps a picked asset to an uploadable photo, or null when its format is unsupported. */
export function toPickedPhoto(asset: PickerAsset, index: number): PickedPhoto | null {
  const format = detectFormat(asset);
  if (format === null) return null;
  return {
    file: {
      uri: asset.uri,
      name: uploadFileName(asset, format, index),
      type: MIME_BY_FORMAT[format],
    },
    location: extractGeoPoint(asset.exif),
    sourceKey: sourceKeyOf(asset),
  };
}

export interface PickResult {
  photos: PickedPhoto[];
  /** Display names of the photos left out because their format is not supported. */
  skipped: string[];
}

export function toPickResult(assets: PickerAsset[]): PickResult {
  const photos: PickedPhoto[] = [];
  const skipped: string[] = [];
  assets.forEach((asset, index) => {
    const photo = toPickedPhoto(asset, index);
    if (photo) photos.push(photo);
    else skipped.push(asset.fileName?.trim() || `photo ${index + 1}`);
  });
  return { photos, skipped };
}
