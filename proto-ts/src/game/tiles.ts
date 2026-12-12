import Phaser from 'phaser';

/**
 * Map tiles from public/tiles (made by scripts/slice_tiles.py from the Muse sheets in tiles-src/).
 * modules.json gives each terrain id a list of tiles with weights. A square picks one from a hash of its
 * position, so a map looks the same on every load. A terrain id with no tiles keeps its code-drawn texture.
 */
export const TILE_ATLAS = 'tiles';
const MODULES = 'tile-modules';

type Options = Array<[string, number]>;
interface Modules {
  terrain: Record<string, Options>;
}

const hasTileSet = (): boolean => typeof __TILE_SET__ !== 'undefined' && __TILE_SET__;

export function preloadTiles(scene: Phaser.Scene): void {
  if (!hasTileSet() || scene.textures.exists(TILE_ATLAS)) return;
  scene.load.atlas(TILE_ATLAS, 'tiles/tiles.png', 'tiles/tiles.json');
  scene.load.json(MODULES, 'tiles/modules.json');
}

/** A weighted pick from a hash of the square. scripts/slice_tiles.py (pick) makes the same choice for its preview. */
export function pickTile(options: Options, x: number, y: number): string {
  const total = options.reduce((s, [, w]) => s + w, 0);
  let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  let roll = ((h ^ (h >>> 16)) >>> 0) % total;
  for (const [name, w] of options) {
    if (roll < w) return name;
    roll -= w;
  }
  return options[options.length - 1][0];
}

/** Texture key and frame for a terrain square: a tile when the tile set has one, else `fallback` (no frame). */
export function terrainTexture(scene: Phaser.Scene, id: string, x: number, y: number, fallback: string): [string, string | undefined] {
  const modules = scene.cache.json.get(MODULES) as Modules | undefined;
  const options = modules?.terrain?.[id];
  if (!options?.length || !scene.textures.exists(TILE_ATLAS)) return [fallback, undefined];
  const frame = pickTile(options, x, y);
  return scene.textures.get(TILE_ATLAS).has(frame) ? [TILE_ATLAS, frame] : [fallback, undefined];
}
