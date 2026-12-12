import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { configDefaults, defineConfig } from 'vitest/config';

// Character art is not committed (it comes from the private campaign repo). List what this build
// has, so the game loads only art that exists and logs no errors for the rest.
const artDir = new URL('./public/art/', import.meta.url);
const artFiles = existsSync(artDir) ? readdirSync(artDir).filter((f) => f.endsWith('.png')).sort() : [];
// Sprite sheets and portraits that replace the code-drawn figures (public/sprites/README.md). These are committed.
const spriteDir = new URL('./public/sprites/', import.meta.url);
const spriteFiles = existsSync(spriteDir) ? readdirSync(spriteDir).filter((f) => /\.(png|json)$/.test(f)).sort() : [];
// The map tile atlas from scripts/slice_tiles.py (public/tiles/). Committed; a build without it draws tiles in code.
const tileDir = new URL('./public/tiles/', import.meta.url);
const tileFiles = existsSync(tileDir) ? readdirSync(tileDir).filter((f) => /\.(png|json)$/.test(f)).sort() : [];

// Painted map layers from scripts/paint_maps.py (public/maps/maps.json). Committed; a map with none shows its tiles.
const mapsIndex = new URL('./public/maps/maps.json', import.meta.url);
const paintedMaps = existsSync(mapsIndex) ? JSON.parse(readFileSync(mapsIndex, 'utf8')) : {};

export default defineConfig({
  base: './',
  define: { __ART_FILES__: JSON.stringify(artFiles), __SPRITE_FILES__: JSON.stringify(spriteFiles), __TILE_FILES__: JSON.stringify(tileFiles), __PAINTED_MAPS__: JSON.stringify(paintedMaps) },
  build: { outDir: 'dist', chunkSizeWarningLimit: 2000 },
  // Win-rate runs (many seeded auto-battles) live in tests/*.balance.test.ts and stay out of the default run.
  // `npm run test:balance` runs only them; CI runs them when rules, roster or battle data change, and on main.
  test: process.env.BALANCE
    ? { include: ['tests/**/*.balance.test.ts'] }
    : { include: ['tests/**/*.test.ts'], exclude: [...configDefaults.exclude, 'tests/**/*.balance.test.ts'] },
});
