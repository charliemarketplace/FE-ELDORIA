/**
 * Small pure helpers for battle feel (D-254): which way a figure faces, where the cursor goes,
 * the outline of a set of squares, and when a round banner shows. BattleScene draws and animates;
 * these decide, so they can be unit tested without Phaser.
 */
import type { Facing } from '../rpg/types';

export interface Sq {
  x: number;
  y: number;
}

/** The way a figure faces to look from one square to another. Ties (a diagonal) face left or right. */
export function facingFor(from: Sq, to: Sq, current: Facing = 'down'): Facing {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (!dx && !dy) return current;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

export type CursorKey = 'up' | 'down' | 'left' | 'right';

/** Move the battle cursor one square, kept inside the map. */
export function cursorStep(at: Sq, dir: CursorKey, w: number, h: number): Sq {
  const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
  return { x: Math.min(w - 1, Math.max(0, at.x + d[0])), y: Math.min(h - 1, Math.max(0, at.y + d[1])) };
}

/** Keys the battle cursor reads (arrows and WASD move, Enter/Space/Z act, Esc/X/Backspace cancel). */
export function cursorKey(key: string): CursorKey | 'act' | 'cancel' | null {
  switch (key) {
    case 'ArrowUp': case 'w': case 'W': return 'up';
    case 'ArrowDown': case 's': case 'S': return 'down';
    case 'ArrowLeft': case 'a': case 'A': return 'left';
    case 'ArrowRight': case 'd': case 'D': return 'right';
    case 'Enter': case ' ': case 'z': case 'Z': return 'act';
    case 'Escape': case 'x': case 'X': case 'Backspace': return 'cancel';
    default: return null;
  }
}

/** One side of a square on the outline of a set: from (x1,y1) to (x2,y2) in square units. */
export interface Edge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * The outline of a set of squares ("x,y" keys): every square side that has no square of the set beyond it.
 * Drawn once around the move range, it reads as one area instead of a grid of boxes.
 */
export function outline(keys: Iterable<string>): Edge[] {
  const set = new Set(keys);
  const out: Edge[] = [];
  for (const k of set) {
    const [x, y] = k.split(',').map(Number);
    if (!set.has(`${x},${y - 1}`)) out.push({ x1: x, y1: y, x2: x + 1, y2: y });
    if (!set.has(`${x},${y + 1}`)) out.push({ x1: x, y1: y + 1, x2: x + 1, y2: y + 1 });
    if (!set.has(`${x - 1},${y}`)) out.push({ x1: x, y1: y, x2: x, y2: y + 1 });
    if (!set.has(`${x + 1},${y}`)) out.push({ x1: x + 1, y1: y, x2: x + 1, y2: y + 1 });
  }
  return out;
}

/** A round banner shows when a new round starts, once per round, and never at Instant battle speed. */
export function roundBanner(round: number, lastShown: number, speed: 'normal' | 'fast' | 'instant'): boolean {
  return speed !== 'instant' && round > lastShown;
}

/** How hard the camera shakes for a hit: none for a miss or a plain hit, a little for a crit, more for a crit that downs. */
export function shakeFor(r: { hit: boolean; critConfirmed: boolean; downed?: boolean }): number {
  if (!r.hit) return 0;
  if (r.critConfirmed) return r.downed ? 0.012 : 0.008;
  return r.downed ? 0.005 : 0;
}

/** The verb for map hints: "Click" with a mouse, "Tap" on a touch screen (as the tutorial does, D-222). */
export function pointVerb(fine: boolean): 'Click' | 'Tap' {
  return fine ? 'Click' : 'Tap';
}

/** The speed the foes' turns switch to when the player taps to hurry them (D-256): one step faster, never slower. */
export function rushSpeed(speed: 'normal' | 'fast' | 'instant'): 'normal' | 'fast' | 'instant' {
  return speed === 'normal' ? 'fast' : 'instant';
}
