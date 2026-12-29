/**
 * Win-rate bands for the roaming foe groups (D-355), with both sides on the AI. Each group at the party level its map
 * opens at: level 4 for the rank E maps, level 5 for the rank D maps. A roaming group is meant to be an easy fight.
 */
import { describe, expect, it } from 'vitest';
import { autoBattle } from '../src/rules/ai';
import { startFieldBattle } from '../src/rpg/battles';
import { levelUp, startingBag, suggestedParty, xpForLevel } from '../src/rpg/character';
import type { Party } from '../src/rpg/types';
import { WILD_BATTLE_IDS } from '../src/rpg/wildIds';

const RANK_E = ['wild_reedwater_', 'wild_woods_', 'wild_hamlet_'];
const party = (level: number): Party => {
  let m = suggestedParty();
  for (let l = 4; l <= level; l++) m = m.map((c) => levelUp({ ...c, xp: xpForLevel(l) }, { ability: 'str' }));
  return { mode: 'custom', members: m, bag: startingBag(m) };
};
function won(id: string, difficulty: 'normal' | 'hard', n = 12): number {
  const level = RANK_E.some((p) => id.startsWith(p)) ? 4 : 5;
  let w = 0;
  for (let s = 1; s <= n; s++) if (autoBattle(startFieldBattle(id, party(level), difficulty, s)) === 'haterades') w++;
  return w;
}

describe('balance: roaming foe groups (D-355)', () => {
  it('given each group at its party level, then the party wins at least 11 of 12 on Normal and 10 of 12 on Hard', () => {
    const rows = WILD_BATTLE_IDS.map((id) => [id, won(id, 'normal'), won(id, 'hard')] as const);
    console.log(rows.map((r) => r.join(' ')).join('\n'));
    for (const [id, normal, hard] of rows) {
      expect(normal, id).toBeGreaterThanOrEqual(11);
      expect(hard, id).toBeGreaterThanOrEqual(10);
    }
  }, 600_000);
});
