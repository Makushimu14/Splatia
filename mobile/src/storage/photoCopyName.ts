/**
 * Name of the app's own copy of a photo: unique thanks to the local id, and limited to
 * characters every file system accepts.
 */
export function photoCopyName(localId: string, fileName: string): string {
  const safe = fileName.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '').slice(-80);
  return `${localId}-${safe || 'photo.jpg'}`;
}
