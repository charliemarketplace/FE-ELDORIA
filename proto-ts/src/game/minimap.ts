/**
 * The battle map overview (D-331): a small picture of the whole field that the Map button opens over the map view.
 * Each square is one block of colour, heroes are green dots, foes red dots, the hero whose turn it is has a gold ring,
 * a trial floor's exit squares are gold, and a white frame shows what the camera shows now. A tap on the overview
 * moves the camera to that square and keeps the zoom.
 *
 * Tactics games that run on small screens do the same: Advance Wars and Wargroove have a whole-map view, Triangle
 * Strategy and Tactics Ogre Reborn a corner minimap you can tap to jump. Pure: no DOM, no Phaser. Tests:
 * tests/big-map-camera.test.ts.
 */
import type { Pos } from '../rules/grid';
import type { TerrainId } from '../rules/terrain';

/** Overview colour for each terrain: walls dark, water blue, open ground light, cover green or brown. */
export const MINI_COLOR: Record<TerrainId, string> = {
  grass: '#8fbf6a', road: '#d8c79a', forest: '#3f7a3a', rubble: '#9c8f80', hill: '#b49a62', water: '#3a78c2',
  wall: '#2b2d3a', bridge: '#a5763f', grave: '#8b8f7a', woodwall: '#6b4a2b', doorClosed: '#7a4a1e', doorOpen: '#c9a36b',
  doorway: '#c9a36b', ash: '#5c5652', charredBridge: '#5a4030', flagstone: '#b9b4a8', carpet: '#9c3b3b', coffin: '#5a4636',
  straw: '#e0c46a', fallen: '#7d6a50', dais: '#cfc6b0', shallows: '#7fb6e0', sand: '#e6d39a',
};

export interface MiniLayout {
  /** Size of one square on the overview, in css px. */
  cell: number;
  /** The overview's size, in css px. */
  w: number;
  h: number;
}

/** The smallest square that still reads on a phone: a dot in it is a fingertip-sized hint, not a tap target. */
export const MINI_MIN_CELL = 7;
const MINI_MAX_CELL = 18;

/**
 * Room for the overview over the map view: the map's width less a margin, and at most 3/4 of its height, so the
 * close button and the edges of the battlefield around it stay visible.
 */
export function miniRoom(area: { w: number; h: number }): { w: number; h: number } {
  return { w: Math.max(0, Math.min(area.w - 24, 420)), h: Math.max(0, Math.min(Math.round(area.h * 0.75) - 40, 340)) };
}

/** Whole css px per square that fit the map in the room, between MINI_MIN_CELL and MINI_MAX_CELL. */
export function miniLayout(mapW: number, mapH: number, room: { w: number; h: number }): MiniLayout {
  const fit = Math.floor(Math.min(room.w / mapW, room.h / mapH));
  const cell = Math.max(MINI_MIN_CELL, Math.min(MINI_MAX_CELL, fit));
  return { cell, w: cell * mapW, h: cell * mapH };
}

/** The square under a point on the overview (css px from its top left), or null off the map. */
export function miniSquare(px: number, py: number, lay: MiniLayout, mapW: number, mapH: number): Pos | null {
  const x = Math.floor(px / lay.cell), y = Math.floor(py / lay.cell);
  return x >= 0 && y >= 0 && x < mapW && y < mapH ? { x, y } : null;
}

/** The camera's frame on the overview, in css px, kept inside the overview. `view` is in squares. */
export function miniFrame(view: { x: number; y: number; w: number; h: number }, lay: MiniLayout): { x: number; y: number; w: number; h: number } {
  const x0 = Math.max(0, view.x * lay.cell), y0 = Math.max(0, view.y * lay.cell);
  const x1 = Math.min(lay.w, (view.x + view.w) * lay.cell), y1 = Math.min(lay.h, (view.y + view.h) * lay.cell);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}
