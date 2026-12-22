/**
 * Win-rate bands for the road bandits (D-345), with both sides on the AI. Each band at the party level it opens at:
 * the North Road after the ford (level 4), Gravewatch Approach at rank D (level 5), the fortress road at rank C (level 6).
 * A band by the road is meant to be easier than a story fight: the party should win nearly every time.
 */
import { describe, expect, it } from 'vitest';
import { autoBattle } from '../src/rules/ai';
import { startFieldBattle } from '../src/rpg/battles';
import { levelUp, startingBag, suggestedParty, xpForLevel } from '../src/rpg/character';
import type { Party } from '../src/rpg/types';

const party = (level: number): Party => {
  let m = suggestedParty();
  for (let l = 4; l <= level; l++) m = m.map((c) => levelUp({ ...c, xp: xpForLevel(l) }, { ability: 'str' }));
  return { mode: 'custom', members: m, bag: startingBag(m) };
};

function won(id: string, level: number, difficulty: 'story' | 'normal' | 'hard', n = 20): number {
  let w = 0;
  for (let s = 1; s <= n; s++) if (autoBattle(startFieldBattle(id, party(level), difficulty, s)) === 'haterades') w++;
  return w;
}

describe('balance: road bandits (D-345)', () => {
  it('given each band at its party level on Normal or Hard, then the party wins at least 18 of 20', () => {
    for (const [id, level] of [['bandits_north_road', 4], ['bandits_approach', 5], ['bandits_fortress_road', 6]] as const) {
      expect(won(id, level, 'normal'), id).toBeGreaterThanOrEqual(18);
      expect(won(id, level, 'hard'), id).toBeGreaterThanOrEqual(18);
    }
  }, 300_000);
});
