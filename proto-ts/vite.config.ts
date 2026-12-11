import { existsSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Character art is not committed (it comes from the private campaign repo). List what this build
// has, so the game loads only art that exists and logs no errors for the rest.
const artDir = new URL('./public/art/', import.meta.url);
const artFiles = existsSync(artDir) ? readdirSync(artDir).filter((f) => f.endsWith('.png')).sort() : [];

export default defineConfig({
  base: './',
  define: { __ART_FILES__: JSON.stringify(artFiles) },
  build: { outDir: 'dist', chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts'] },
});
