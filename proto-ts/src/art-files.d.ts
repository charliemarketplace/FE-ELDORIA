/** File names in public/art at build time (art is not committed; a build without it has none). Set in vite.config.ts. */
declare const __ART_FILES__: string[];
/** File names in public/sprites at build time: sheets (<id>.png + <id>.json) and portraits (<id>-portrait.png). Set in vite.config.ts. */
declare const __SPRITE_FILES__: string[];
/** File names in public/tiles at build time: the map tile atlas (tiles.png, tiles.json, terrain.json). Set in vite.config.ts. */
declare const __TILE_FILES__: string[];
/** Painted map layers (public/maps/maps.json from scripts/paint_maps.py), keyed by painting id. Set in vite.config.ts. */
declare const __PAINTED_MAPS__: Record<string, { kind: 'battle' | 'field'; name: string; file: string; small: string; rows: string[] }>;
