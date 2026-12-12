/**
 * Finds a seed for each Encyclopedia fight clip (src/data/codex/clips.ts) that shows what the clip says it shows.
 *   npx vite-node scripts/clip-seeds.ts          list the clips whose seed fails, with the first seed that works
 *   npx vite-node scripts/clip-seeds.ts write    the same, and write those seeds into clips.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CLIPS } from '../src/data/codex/clips';
import { ClipSpec, playClip } from '../src/rpg/codexClips';

const FILE = new URL('../src/data/codex/clips.ts', import.meta.url);
const ok = (spec: ClipSpec, seed: number): boolean => {
  try {
    return spec.shows(playClip({ ...spec, seed }));
  } catch {
    return false;
  }
};
let src = readFileSync(FILE, 'utf8');
let changed = 0;
for (const spec of CLIPS) {
  if (ok(spec, spec.seed)) continue;
  let found = 0;
  for (let s = 1; s < 20000 && !found; s++) if (ok(spec, s)) found = s;
  console.log(`${spec.id}: seed ${spec.seed} fails; first that works: ${found || 'none'}`);
  if (!found || !process.argv.includes('write')) continue;
  const start = src.indexOf(`id: '${spec.id}'`);
  const at = src.indexOf(`seed: ${spec.seed},`, start);
  if (start < 0 || at < 0) continue;
  src = `${src.slice(0, at)}seed: ${found},${src.slice(at + `seed: ${spec.seed},`.length)}`;
  changed += 1;
}
if (changed) writeFileSync(FILE, src);
console.log(changed ? `Wrote ${changed} seeds.` : 'Every clip shows what it says.');
