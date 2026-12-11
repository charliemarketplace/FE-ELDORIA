import { existsSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Character art is not committed (it comes from the private campaign repo). List what this build
// has, so the game loads only art that exists and logs no errors for the rest.
const artDir = new URL('./public/art/', import.meta.url);
const artFiles = existsSync(artDir) ? readdirSync(artDir).filter((f) => f.endsWith('.png')).sort() : [];
// Sprite sheets and portraits that replace the code-drawn figures (public/sprites/README.md). These are committed.
const spriteDir = new URL('./public/sprites/', import.meta.url);
const spriteFiles = existsSync(spriteDir) ? readdirSync(spriteDir).filter((f) => /\.(png|json)$/.test(f)).sort() : [];

export default defineConfig({
  base: './',
  define: { __ART_FILES__: JSON.stringify(artFiles), __SPRITE_FILES__: JSON.stringify(spriteFiles) },
  build: { outDir: 'dist', chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts'] },
});
