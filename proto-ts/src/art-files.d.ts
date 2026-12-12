/** File names in public/art at build time (art is not committed; a build without it has none). Set in vite.config.ts. */
declare const __ART_FILES__: string[];
/** File names in public/sprites at build time: sheets (<id>.png + <id>.json) and portraits (<id>-portrait.png). Set in vite.config.ts. */
declare const __SPRITE_FILES__: string[];
/** True when public/tiles has a tile set (tiles.png, tiles.json, modules.json from scripts/slice_tiles.py). Set in vite.config.ts. */
declare const __TILE_SET__: boolean;
