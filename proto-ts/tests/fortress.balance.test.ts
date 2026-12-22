/**
 * Win-rate bands for the two fortress fights (Act 2, D-340), with both sides on the AI. The suggested party at level 5,
 * about where the trials leave it. The AI party never uses the supply door's head start the way a player would, so
 * these bands are a floor for the fight.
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

function results(id: string, difficulty: 'story' | 'normal' | 'hard', mapActions: string[] = [], n = 20): { won: number; lost: number } {
  let won = 0;
  let lost = 0;
  for (let s = 1; s <= n; s++) {
    const r = autoBattle(startFieldBattle(id, party(5), difficulty, s, { mapActions }));
    if (r === 'haterades') won++;
    else if (r === 'monsters') lost++;
  }
  return { won, lost };
}

describe('balance: the fortress yard (D-340)', () => {
  it('given the level-5 party on Normal, then it wins most fights by either way in', () => {
    expect(results('fortress_yard', 'normal').won).toBeGreaterThanOrEqual(15);
    expect(results('fortress_yard', 'normal', ['enter_by_supply_door']).won).toBeGreaterThanOrEqual(15);
  }, 120_000);

  it('given Story, then it nearly always wins; given Hard, then it loses some', () => {
    expect(results('fortress_yard', 'story').won).toBeGreaterThanOrEqual(18);
    // At least 2 of 20 lost: level-5 casters fire 3 missiles since D-343, which tips about one fight in 40 (4 of 40 lost before, 3 after).
    expect(results('fortress_yard', 'hard').lost).toBeGreaterThanOrEqual(2);
  }, 120_000);
});

describe('balance: the inner keep (D-340)', () => {
  it('given the level-5 party on Normal, then it wins most fights, and fewer when the keep was alerted', () => {
    const calm = results('fortress_keep', 'normal');
    const ready = results('fortress_keep', 'normal', ['keep_alerted']);
    expect(calm.won).toBeGreaterThanOrEqual(15);
    expect(ready.won).toBeGreaterThanOrEqual(11);
    expect(ready.won).toBeLessThanOrEqual(calm.won);
  }, 120_000);

  it('given Story, then it nearly always wins; with Whereza, then it wins more', () => {
    expect(results('fortress_keep', 'story').won).toBeGreaterThanOrEqual(18);
    expect(results('fortress_keep', 'normal', ['whereza_joins']).won).toBeGreaterThanOrEqual(results('fortress_keep', 'normal').won);
  }, 120_000);
});
