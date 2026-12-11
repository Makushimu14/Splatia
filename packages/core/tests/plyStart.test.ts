import { describe, expect, it } from 'vitest';
import { measurePly } from '../src/studio/plyStart';

/** Binary PLY with float x y z plus an extra property (like opacity) to test the stride. */
function ply(points: [number, number, number][], { double = false, extraFirst = false } = {}): ArrayBuffer {
  const type = double ? 'double' : 'float';
  const size = double ? 8 : 4;
  const props = [...(extraFirst ? ['uchar flag'] : []), `${type} x`, `${type} y`, `${type} z`, 'float opacity'];
  const header = `ply\nformat binary_little_endian 1.0\nelement vertex ${points.length}\n${props
    .map((p) => `property ${p}\n`)
    .join('')}end_header\n`;
  const head = new TextEncoder().encode(header);
  const stride = (extraFirst ? 1 : 0) + 3 * size + 4;
  const buffer = new ArrayBuffer(head.length + points.length * stride);
  new Uint8Array(buffer).set(head);
  const view = new DataView(buffer);
  points.forEach(([x, y, z], i) => {
    let at = head.length + i * stride + (extraFirst ? 1 : 0);
    for (const v of [x, y, z]) {
      if (double) view.setFloat64(at, v, true);
      else view.setFloat32(at, v, true);
      at += size;
    }
    view.setFloat32(at, 1, true);
  });
  return buffer;
}

const cube = (): [number, number, number][] => {
  const points: [number, number, number][] = [];
  for (const x of [9, 11]) for (const y of [-1, 1]) for (const z of [4, 6]) points.push([x, y, z]);
  return points;
};

describe('measurePly', () => {
  it('finds the centre and median size of the scene', () => {
    const extent = measurePly(ply(cube()))!;
    expect(extent.center).toEqual({ x: 10, y: 0, z: 5 });
    expect(extent.radius).toBeCloseTo(Math.sqrt(3));
  });

  it('is not pulled away by a few far-away splats', () => {
    const points = [...cube(), ...cube(), [1000, 1000, 1000] as [number, number, number]];
    const { center, radius } = measurePly(ply(points))!;
    // The median stays on the cube's own values, far from the stray splat.
    expect(center).toEqual({ x: 11, y: 1, z: 6 });
    expect(radius).toBeLessThan(5);
  });

  it('handles doubles and properties before x', () => {
    expect(measurePly(ply(cube(), { double: true }))!.center).toEqual({ x: 10, y: 0, z: 5 });
    expect(measurePly(ply(cube(), { extraFirst: true }))!.center).toEqual({ x: 10, y: 0, z: 5 });
  });

  it('samples large files', () => {
    const points = Array.from({ length: 1000 }, (_, i) => [i, 0, 0] as [number, number, number]);
    // Every 10th splat is read: 0, 10, … 990, whose median is 495.
    expect(measurePly(ply(points), 100)!.center.x).toBe(495);
  });

  it('gives up on what it cannot read', () => {
    const ascii = new TextEncoder().encode('ply\nformat ascii 1.0\nelement vertex 1\nproperty float x\nend_header\n1\n');
    expect(measurePly(ascii.buffer as ArrayBuffer)).toBeNull();
    expect(measurePly(new ArrayBuffer(10))).toBeNull();
    expect(measurePly(ply([]))).toBeNull();
    const noZ = new TextEncoder().encode('ply\nformat binary_little_endian 1.0\nelement vertex 1\nproperty float x\nproperty float y\nend_header\n');
    expect(measurePly(noZ.buffer as ArrayBuffer)).toBeNull();
  });
});
