import type { SceneExtent } from '@splatia/core';

/** Movement keys currently held. */
export interface MoveKeys {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  fast: boolean;
}

export type MoveAction = keyof MoveKeys;

export const NO_KEYS: Readonly<MoveKeys> = {
  forward: false,
  back: false,
  left: false,
  right: false,
  up: false,
  down: false,
  fast: false,
};

/**
 * Physical key positions (KeyboardEvent.code), so the same keys work on QWERTY and AZERTY:
 * W A S D on QWERTY are Z Q S D on AZERTY.
 */
const ACTION_BY_CODE: Record<string, MoveAction> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'up',
  KeyE: 'up',
  KeyC: 'down',
  KeyQ: 'down',
  ShiftLeft: 'fast',
  ShiftRight: 'fast',
};

export function actionForKey(code: string): MoveAction | null {
  return ACTION_BY_CODE[code] ?? null;
}

export interface Vector3Like {
  x: number;
  y: number;
  z: number;
}

/** Walking speed in metres per second; `fast` multiplies it. */
export const WALK_SPEED = 1.5;
export const FAST_FACTOR = 3;

/**
 * How far to move during `seconds`, given where the camera looks horizontally (`yaw`, radians,
 * 0 = looking towards -Z as in Three.js). Moving forward stays level, like walking.
 */
export function displacement(keys: MoveKeys, yaw: number, seconds: number): Vector3Like {
  const ahead = Number(keys.forward) - Number(keys.back);
  const side = Number(keys.right) - Number(keys.left);
  const vertical = Number(keys.up) - Number(keys.down);
  const length = Math.hypot(ahead, side, vertical);
  if (length === 0) return { x: 0, y: 0, z: 0 };
  // Diagonals are not faster than straight lines.
  const step = (WALK_SPEED * (keys.fast ? FAST_FACTOR : 1) * seconds) / length;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return {
    x: (-sin * ahead + cos * side) * step,
    y: vertical * step,
    z: (-cos * ahead - sin * side) * step,
  };
}

/** Horizontal heading of a look direction, as used by `displacement`. */
export function yawOf(direction: Vector3Like): number {
  return Math.atan2(-direction.x, -direction.z);
}

/** How far back from the centre the camera starts, in scene radii. */
export const START_PULLBACK = 0.5;

/**
 * Starting camera position, looking straight ahead (towards -Z) at the scene's centre.
 * The model is shown turned upside up (PLY x, y, z become x, -y, -z), so the centre is
 * converted the same way. Unknown extent: the origin.
 */
export function startPosition(extent: SceneExtent | null): Vector3Like {
  if (extent === null) return { x: 0, y: 0, z: 0 };
  const { center, radius } = extent;
  return { x: center.x, y: -center.y, z: -center.z + START_PULLBACK * radius };
}
