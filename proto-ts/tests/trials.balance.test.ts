/**
 * Win-rate bands for the five trial floors (D-325), with both sides on the AI. The AI party only wins by felling
 * foes (or, on floor 5, the commander): it never walks to a floor exit, which is the player's easier way through.
 * So these bands are a floor for the fight, not the whole trial.
 */
import { describe, expect, it } from 'vitest';
import { autoBattle } from '../src/rules/ai';
import { startFieldBattle } from '../src/rpg/battles';
import { levelUp, startingBag, suggestedParty, xpForLevel } from '../src/rpg/character';
import type { Party } from '../src/rpg/types';

const party = (level: 3 | 4): Party => {
  let m = suggestedParty();
  if (level === 4) m = m.map((c) => levelUp({ ...c, xp: xpForLevel(4) }, { ability: 'str' }));
  return { mode: 'custom', members: m, bag: startingBag(m) };
};

function results(id: string, level: 3 | 4, difficulty: 'story' | 'normal' | 'hard', n = 20): { won: number; lost: number } {
  let won = 0;
  let lost = 0;
  for (let s = 1; s <= n; s++) {
    const r = autoBattle(startFieldBattle(id, party(level), difficulty, s));
    if (r === 'haterades') won++;
    else if (r === 'monsters') lost++;
  }
  return { won, lost };
}

describe('balance: trial floors 1 to 4 (D-325)', () => {
  it.each(['storm_cavern', 'fungal_mire', 'frozen_hall', 'ember_rift'])(
    'given the suggested level-3 party on Normal at %s, then it wins most fights',
    (id) => {
      expect(results(id, 3, 'normal').won).toBeGreaterThanOrEqual(13);
    },
    60_000,
  );

  it('given Story, then the level-3 party nearly always wins floors 1 to 4', () => {
    for (const id of ['storm_cavern', 'fungal_mire', 'frozen_hall', 'ember_rift']) expect(results(id, 3, 'story').won, id).toBeGreaterThanOrEqual(17);
  }, 120_000);

  it('given Hard, then the SRD crocodiles of floor 2 beat the level-3 party more often than not', () => {
    expect(results('fungal_mire', 3, 'hard').won).toBeLessThan(10);
  }, 60_000);
});

describe('balance: trial floor 5, the Sandstorm Crypt (D-325)', () => {
  it('given the level-4 party on Normal, then it wins some fights by force and loses at most half', () => {
    // D-338: without Web the wizard holds no crowd back, so fewer fights end in a draw: more wins and more losses.
    const r = results('sandstorm_crypt', 4, 'normal');
    expect(r.won).toBeGreaterThanOrEqual(5);
    expect(r.lost).toBeLessThanOrEqual(10);
  }, 60_000);

  it('given Story, then the level-3 party usually wins it by force', () => {
    expect(results('sandstorm_crypt', 3, 'story').won).toBeGreaterThanOrEqual(12);
  }, 60_000);
});
