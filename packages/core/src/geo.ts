import type { GeoPoint } from './types';

type Exif = Record<string, unknown> | null | undefined;

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** Applies the N/S/E/W reference to an unsigned coordinate. */
function signed(value: number, ref: unknown, negativeRef: string): number {
  const isNegative = typeof ref === 'string' && ref.trim().toUpperCase() === negativeRef;
  return isNegative ? -Math.abs(value) : value;
}

/**
 * Extracts the GPS position from EXIF metadata, or null when absent or invalid.
 * Tolerant on purpose: coordinates may be signed numbers or unsigned numbers with a
 * hemisphere reference, and a missing GPS never prevents a photo from being used.
 */
export function extractGeoPoint(exif: Exif): GeoPoint | null {
  if (!exif) return null;

  const rawLat = toNumber(exif['GPSLatitude']);
  const rawLon = toNumber(exif['GPSLongitude']);
  if (rawLat === null || rawLon === null) return null;

  const latitude = signed(rawLat, exif['GPSLatitudeRef'], 'S');
  const longitude = signed(rawLon, exif['GPSLongitudeRef'], 'W');
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  // (0, 0) is what cameras write when they have no fix.
  if (latitude === 0 && longitude === 0) return null;

  const rawAlt = toNumber(exif['GPSAltitude']);
  const altitude =
    rawAlt === null ? null : toNumber(exif['GPSAltitudeRef']) === 1 ? -Math.abs(rawAlt) : rawAlt;

  return { latitude, longitude, altitude };
}
