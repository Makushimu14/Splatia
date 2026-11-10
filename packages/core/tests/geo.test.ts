import { describe, expect, it } from 'vitest';
import { extractGeoPoint } from '../src/geo';

describe('extractGeoPoint', () => {
  it.each([null, undefined, {}, { Make: 'Apple' }])('returns null without GPS (%j)', (exif) => {
    expect(extractGeoPoint(exif)).toBeNull();
  });

  it('reads signed decimal coordinates', () => {
    expect(extractGeoPoint({ GPSLatitude: 48.85, GPSLongitude: 2.35 })).toEqual({
      latitude: 48.85,
      longitude: 2.35,
      altitude: null,
    });
  });

  it('applies the hemisphere references', () => {
    expect(
      extractGeoPoint({
        GPSLatitude: 33.9,
        GPSLatitudeRef: 'S',
        GPSLongitude: 151.2,
        GPSLongitudeRef: 'E',
      }),
    ).toMatchObject({ latitude: -33.9, longitude: 151.2 });
    expect(
      extractGeoPoint({
        GPSLatitude: 40.7,
        GPSLatitudeRef: 'N',
        GPSLongitude: 74,
        GPSLongitudeRef: 'W',
      }),
    ).toMatchObject({ latitude: 40.7, longitude: -74 });
  });

  it('accepts numeric strings', () => {
    expect(extractGeoPoint({ GPSLatitude: '10.5', GPSLongitude: '20.25' })).toMatchObject({
      latitude: 10.5,
      longitude: 20.25,
    });
  });

  it('reads the altitude and its below-sea-level flag', () => {
    const base = { GPSLatitude: 1, GPSLongitude: 1 };
    expect(extractGeoPoint({ ...base, GPSAltitude: 35 })?.altitude).toBe(35);
    expect(extractGeoPoint({ ...base, GPSAltitude: 35, GPSAltitudeRef: 1 })?.altitude).toBe(-35);
  });

  it('needs both coordinates', () => {
    expect(extractGeoPoint({ GPSLatitude: 10 })).toBeNull();
    expect(extractGeoPoint({ GPSLongitude: 10 })).toBeNull();
  });

  it.each([
    { GPSLatitude: 91, GPSLongitude: 0.5 },
    { GPSLatitude: 0.5, GPSLongitude: 181 },
    { GPSLatitude: 'abc', GPSLongitude: 1 },
    { GPSLatitude: NaN, GPSLongitude: 1 },
  ])('rejects invalid values (%j)', (exif) => {
    expect(extractGeoPoint(exif)).toBeNull();
  });

  it('ignores the (0, 0) position written when there is no GPS fix', () => {
    expect(extractGeoPoint({ GPSLatitude: 0, GPSLongitude: 0 })).toBeNull();
  });
});
