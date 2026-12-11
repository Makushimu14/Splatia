import { describe, expect, it } from 'vitest';
import { PALETTES } from '@splatia/core';
import { photoStatusColor, presentStatuses } from '../src/features/projects/photoStatus';

describe('photo status dots', () => {
  it('use the theme’s colours for sent, waiting and failed photos', () => {
    for (const palette of [PALETTES.light, PALETTES.dark]) {
      expect(photoStatusColor(palette, 'uploaded')).toBe(palette.success);
      expect(photoStatusColor(palette, 'pending')).toBe(palette.warning);
      expect(photoStatusColor(palette, 'failed')).toBe(palette.error);
    }
  });

  it('list in the legend only the statuses present, always in the same order', () => {
    expect(presentStatuses(['failed', 'uploaded', 'uploaded'])).toEqual(['uploaded', 'failed']);
    expect(presentStatuses(['pending'])).toEqual(['pending']);
    expect(presentStatuses([])).toEqual([]);
  });
});
