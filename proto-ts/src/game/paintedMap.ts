/**
 * Painted map layers (public/maps/, built by scripts/paint_maps.py from Muse paintings).
 *
 * The tile map stays the functional layer: terrain, movement costs and line of sight come from the rules as before.
 * The painting is one image drawn over the tiles and under the grid, highlights and figures. It was painted for a
 * fixed layout (`rows`); a square whose terrain is different now (a door opened, a bridge burned, a map edited
 * since) draws its tile above the painting, so the picture never hides a change in the rules.
 */
import Phaser from 'phaser';

export interface PaintedMap {
  kind: 'battle' | 'field';
  /** GridMap name (battle) or world map id (field). */
  name: string;
  /** Full-size image (128 px a square) and half-size image, in public/maps/. */
  file: string;
  small: string;
  /** The layout the painting shows, one character a square, in the map's own legend. */
  rows: string[];
}

/** Depths: tiles 0, the painting, then changed squares' tiles above it. The grid and highlights are above these. */
export const PAINT_DEPTH = 0.5;
export const CHANGED_TILE_DEPTH = 0.6;

const PAINTED: Record<string, PaintedMap> = typeof __PAINTED_MAPS__ === 'undefined' ? {} : __PAINTED_MAPS__;

/** The painting for a map, if there is one. */
export function paintedMapFor(kind: PaintedMap['kind'], name: string): { id: string; map: PaintedMap } | null {
  for (const [id, map] of Object.entries(PAINTED)) if (map.kind === kind && map.name === name) return { id, map };
  return null;
}

/** High-density screens get the full-size image; others the half-size one, which stays smoother when drawn small. */
export function paintingFile(map: PaintedMap, devicePixelRatio: number): string {
  return devicePixelRatio >= 1.5 ? map.file : map.small;
}

const textureKey = (id: string): string => `paint-${id}`;

/** Queue the painting for a map. Call from a scene's preload(). */
export function preloadPaintedMap(scene: Phaser.Scene, kind: PaintedMap['kind'], name: string): void {
  const p = paintedMapFor(kind, name);
  if (!p || scene.textures.exists(textureKey(p.id))) return;
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  scene.load.image(textureKey(p.id), `maps/${paintingFile(p.map, dpr)}`);
}

/**
 * Draw the painting over a map `w` x `h` squares of `tile` px, when this build has one for the map and its size
 * matches. Returns the painted layout's character at a square (null off the painting), or null for no painting.
 */
export function addPaintedMap(scene: Phaser.Scene, kind: PaintedMap['kind'], name: string, w: number, h: number, tile: number):
  ((x: number, y: number) => string | null) | null {
  const p = paintedMapFor(kind, name);
  if (!p || !scene.textures.exists(textureKey(p.id))) return null;
  const rows = p.map.rows;
  if (rows.length !== h || rows[0]?.length !== w) return null;
  scene.add.image(0, 0, textureKey(p.id)).setOrigin(0, 0).setDisplaySize(w * tile, h * tile).setDepth(PAINT_DEPTH);
  return (x, y) => rows[y]?.[x] ?? null;
}
