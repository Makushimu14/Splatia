import type { Palette, PhotoSyncStatus } from '@splatia/core';

/** Colour of the dot on a photo: sent, waiting, or failed. */
export function photoStatusColor(palette: Palette, status: PhotoSyncStatus): string {
  switch (status) {
    case 'uploaded':
      return palette.success;
    case 'pending':
      return palette.warning;
    case 'failed':
      return palette.error;
  }
}

/** The statuses present among the photos, in a fixed order (for the legend). */
export function presentStatuses(statuses: readonly PhotoSyncStatus[]): PhotoSyncStatus[] {
  const order: PhotoSyncStatus[] = ['uploaded', 'pending', 'failed'];
  return order.filter((status) => statuses.includes(status));
}
