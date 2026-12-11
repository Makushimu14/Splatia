import { describe, expect, it } from 'vitest';
import {
  FAST_FACTOR,
  NO_KEYS,
  WALK_SPEED,
  actionForKey,
  displacement,
  START_PULLBACK,
  startPosition,
  yawOf,
  type MoveKeys,
} from '../src/renderer/viewer/firstPersonMotion';

const keys = (held: Partial<MoveKeys>): MoveKeys => ({ ...NO_KEYS, ...held });
const close = (v: { x: number; y: number; z: number }, x: number, y: number, z: number) => {
  expect(v.x).toBeCloseTo(x);
  expect(v.y).toBeCloseTo(y);
  expect(v.z).toBeCloseTo(z);
};

describe('actionForKey', () => {
  it('uses physical positions (ZQSD on AZERTY = WASD codes) and arrows', () => {
    expect(['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(actionForKey)).toEqual(['forward', 'left', 'back', 'right']);
    expect(['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].map(actionForKey)).toEqual([
      'forward',
      'left',
      'back',
      'right',
    ]);
    expect(actionForKey('Space')).toBe('up');
    expect(actionForKey('KeyC')).toBe('down');
    expect(actionForKey('ShiftLeft')).toBe('fast');
    expect(actionForKey('KeyP')).toBeNull();
  });
});

describe('displacement', () => {
  it('does not move without keys', () => {
    close(displacement(NO_KEYS, 1.2, 1), 0, 0, 0);
  });

  it('walks towards -Z when looking straight ahead', () => {
    close(displacement(keys({ forward: true }), 0, 1), 0, 0, -WALK_SPEED);
    close(displacement(keys({ back: true }), 0, 1), 0, 0, WALK_SPEED);
    close(displacement(keys({ right: true }), 0, 1), WALK_SPEED, 0, 0);
    close(displacement(keys({ left: true }), 0, 1), -WALK_SPEED, 0, 0);
  });

  it('follows the heading', () => {
    // Turned a quarter to the left: forward is now -X.
    close(displacement(keys({ forward: true }), Math.PI / 2, 1), -WALK_SPEED, 0, 0);
    close(displacement(keys({ right: true }), Math.PI / 2, 1), 0, 0, -WALK_SPEED);
  });

  it('keeps the same speed on diagonals and scales with time and the fast key', () => {
    const diagonal = displacement(keys({ forward: true, right: true }), 0, 1);
    expect(Math.hypot(diagonal.x, diagonal.y, diagonal.z)).toBeCloseTo(WALK_SPEED);
    close(displacement(keys({ up: true }), 0, 0.5), 0, WALK_SPEED / 2, 0);
    close(displacement(keys({ down: true, fast: true }), 0, 1), 0, -WALK_SPEED * FAST_FACTOR, 0);
  });

  it('cancels opposite keys', () => {
    close(displacement(keys({ forward: true, back: true }), 0, 1), 0, 0, 0);
  });
});

describe('yawOf', () => {
  it('matches the heading used by displacement', () => {
    expect(yawOf({ x: 0, y: 0, z: -1 })).toBeCloseTo(0);
    expect(yawOf({ x: -1, y: 0, z: 0 })).toBeCloseTo(Math.PI / 2);
    // Looking down does not change the heading.
    expect(yawOf({ x: 0, y: -0.9, z: -0.1 })).toBeCloseTo(0);
  });
});

describe('startPosition', () => {
  it('starts at the origin when the scene could not be measured', () => {
    expect(startPosition(null)).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('starts a little behind the centre, in the upright (turned) coordinates', () => {
    const start = startPosition({ center: { x: 1, y: 2, z: 3 }, radius: 4 });
    expect(start).toEqual({ x: 1, y: -2, z: -3 + START_PULLBACK * 4 });
  });
});
