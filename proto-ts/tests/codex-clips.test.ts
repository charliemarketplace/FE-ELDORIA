import { describe, expect, it } from 'vitest';
import { CLIPS } from '../src/data/codex/clips';
import { entry } from '../src/rpg/codex';
import { playClip } from '../src/rpg/codexClips';

// The Encyclopedia's fight clips run the real battle rules. A rule change can quietly make a clip show
// something else (a miss where the caption explains a hit). Fix a clip that fails here with
// `npx vite-node scripts/clip-seeds.ts write`, or change the clip.
describe('encyclopedia fight clips', () => {
  it('each clip still shows what its caption says, and sits on pages that exist, one clip a page', () => {
    const seen = new Set<string>();
    for (const spec of CLIPS) {
      expect(spec.shows(playClip(spec)), spec.id).toBe(true);
      for (const id of spec.entries) {
        expect(entry(id), `${spec.id}: ${id}`).toBeTruthy();
        expect(seen.has(id), `${id} has two clips`).toBe(false);
        seen.add(id);
      }
    }
  });
});
