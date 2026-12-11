/**
 * Number of points (splats) declared in a PLY header, or null if the bytes are not a PLY file.
 * Only the header is read: models can weigh hundreds of megabytes.
 */
export function plyVertexCount(bytes: ArrayBuffer): number | null {
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 4096));
  if (!head.startsWith('ply\n') && !head.startsWith('ply\r\n')) return null;
  const end = head.indexOf('end_header');
  if (end === -1) return null;
  const match = /^element vertex (\d+)\s*$/m.exec(head.slice(0, end));
  return match ? Number(match[1]) : null;
}
