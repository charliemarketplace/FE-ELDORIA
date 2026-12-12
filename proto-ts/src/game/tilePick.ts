/**
 * Which tile frames draw a map square: pure choice logic for src/game/tiles.ts (no Phaser, so tests run it).
 *
 * terrain.json (built by scripts/slice_tiles.py) gives each terrain id a list of weighted variant frames and,
 * for some ids, an edge: a see-through overlay that blends the square into a different neighbour
 * (a sand shore on water, grass creeping over a road).
 */
export interface TileEdge {
  /** Frame name prefix: the frame is `${prefix}${sides}-${corners}`. */
  prefix: string;
  /** Terrain ids that count as the same ground: no edge is drawn toward them. */
  same: string[];
}

export interface TileSpec {
  /** Frame name and weight. */
  variants: Array<[string, number]>;
  edge?: TileEdge;
}

export type TileSet = Record<string, TileSpec>;

/** Terrain id at a square, or null off the map (no edge is drawn toward the map's border). */
export type TerrainAt = (x: number, y: number) => string | null;

/** A fixed hash of a square, so a map looks the same on every load. */
export function squareHash(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** One of the spec's variants, by weight, fixed for the square. */
export function pickVariant(spec: TileSpec, x: number, y: number): string {
  const total = spec.variants.reduce((s, [, w]) => s + w, 0);
  let r = squareHash(x, y) * total;
  for (const [name, w] of spec.variants) {
    r -= w;
    if (r < 0) return name;
  }
  return spec.variants[spec.variants.length - 1][0];
}

/**
 * The edge overlay frame for a square, or null. Sides: N 1, E 2, S 4, W 8, set where the neighbour is
 * other ground. Corners: NE 1, SE 2, SW 4, NW 8, set where the diagonal is other ground and both of its
 * sides are the same ground.
 */
export function edgeFrame(id: string, edge: TileEdge, x: number, y: number, at: TerrainAt): string | null {
  const other = (dx: number, dy: number): boolean => {
    const t = at(x + dx, y + dy);
    return t !== null && t !== id && !edge.same.includes(t);
  };
  const n = other(0, -1), e = other(1, 0), s = other(0, 1), w = other(-1, 0);
  const sides = (n ? 1 : 0) | (e ? 2 : 0) | (s ? 4 : 0) | (w ? 8 : 0);
  let corners = 0;
  if (!n && !e && other(1, -1)) corners |= 1;
  if (!s && !e && other(1, 1)) corners |= 2;
  if (!s && !w && other(-1, 1)) corners |= 4;
  if (!n && !w && other(-1, -1)) corners |= 8;
  return sides || corners ? `${edge.prefix}${sides}-${corners}` : null;
}

/** Base and edge frames for a square, or null when the set has no tiles for the id. */
export function tileFrames(set: TileSet | null, id: string, x: number, y: number, at: TerrainAt): { base: string; edge: string | null } | null {
  const spec = set?.[id];
  if (!spec || !spec.variants.length) return null;
  return { base: pickVariant(spec, x, y), edge: spec.edge ? edgeFrame(id, spec.edge, x, y, at) : null };
}
