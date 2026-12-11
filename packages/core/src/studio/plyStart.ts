/** Where a scene is, measured on its splat positions (PLY coordinates). */
export interface SceneExtent {
  center: { x: number; y: number; z: number };
  /** Median distance of the splats from the center. */
  radius: number;
}

const SIZE_BY_TYPE: Record<string, number> = {
  char: 1, uchar: 1, int8: 1, uint8: 1,
  short: 2, ushort: 2, int16: 2, uint16: 2,
  int: 4, uint: 4, int32: 4, uint32: 4, float: 4, float32: 4,
  double: 8, float64: 8,
}; // prettier-ignore

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/**
 * Centre and size of a binary little-endian PLY scene, from up to `maxSamples` evenly spread
 * splats. Medians ignore the stray far-away splats real scenes always have.
 * Returns null when the file cannot be measured (other format, no x/y/z).
 */
export function measurePly(bytes: ArrayBuffer, maxSamples = 20_000): SceneExtent | null {
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 8192));
  const end = head.indexOf('end_header');
  if (!head.startsWith('ply') || end === -1) return null;
  const lines = head.slice(0, end).split(/\r?\n/);
  if (!lines.includes('format binary_little_endian 1.0')) return null;

  let count = 0;
  let stride = 0;
  let inVertex = false;
  const offsets: Record<string, { at: number; type: string }> = {};
  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    if (parts[0] === 'element') {
      if (inVertex) break; // only the vertex element is read; it comes first in splat files
      inVertex = parts[1] === 'vertex';
      count = Number(parts[2]);
    } else if (parts[0] === 'property' && inVertex) {
      const type = parts[1] ?? '';
      const size = SIZE_BY_TYPE[type];
      if (size === undefined) return null; // list properties: not a splat file
      offsets[parts[2] ?? ''] = { at: stride, type };
      stride += size;
    }
  }
  const fields = [offsets['x'], offsets['y'], offsets['z']];
  if (count <= 0 || fields.some((f) => f === undefined || !['float', 'float32', 'double', 'float64'].includes(f.type))) {
    return null;
  }

  const bodyStart = head.indexOf('\n', end) + 1;
  const view = new DataView(bytes);
  const step = Math.max(1, Math.floor(count / maxSamples));
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  for (let i = 0; i < count; i += step) {
    const base = bodyStart + i * stride;
    if (base + stride > bytes.byteLength) break;
    const [x, y, z] = fields.map((f) =>
      f!.type.startsWith('d') || f!.type === 'float64'
        ? view.getFloat64(base + f!.at, true)
        : view.getFloat32(base + f!.at, true),
    ) as [number, number, number];
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      xs.push(x);
      ys.push(y);
      zs.push(z);
    }
  }
  if (xs.length === 0) return null;
  const center = { x: median(xs), y: median(ys), z: median(zs) };
  const radius = median(xs.map((x, i) => Math.hypot(x - center.x, ys[i]! - center.y, zs[i]! - center.z)));
  return { center, radius };
}
