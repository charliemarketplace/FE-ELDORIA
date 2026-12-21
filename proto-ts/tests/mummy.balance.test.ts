/**
 * Win-rate band for the mummy fight, moved out of mummy.test.ts. Run when rules or balance data change.
 */
import { describe, expect, it } from 'vitest';
import { autoBattle, takeAiTurn } from '../src/rules/ai';
import { startFieldBattle } from '../src/rpg/battles';
import { levelUp, premadeParty, startingBag, suggestedParty, xpForLevel } from '../src/rpg/character';
import type { Party } from '../src/rpg/types';
import { newBattle } from '../src/scenario';

describe('balance', () => {
  it('given 20 seeded mummy fights with both sides on the AI, then the Haterades win most but not all', () => {
    let wins = 0;
    for (let s = 1; s <= 20; s++) {
      const b = newBattle(s, 'mummy');
      while (!b.outcome() && b.round <= 30) takeAiTurn(b);
      if (b.outcome() === 'haterades') wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(12);
    expect(wins).toBeLessThanOrEqual(19);
  });
});

describe('balance: the Gravewatch Crypt in the story (HR-MUMMY)', () => {
  const party = (level: 3 | 4): Party => {
    let m = suggestedParty();
    if (level === 4) m = m.map((c) => levelUp({ ...c, xp: xpForLevel(4) }, { ability: 'str' }));
    return { mode: 'custom', members: m, bag: startingBag(m) };
  };
  const wins = (level: 3 | 4, difficulty: 'normal' | 'hard', n = 30): number => {
    let w = 0;
    for (let s = 1; s <= n; s++) if (autoBattle(startFieldBattle('gravewatch_crypt', party(level), difficulty, s)) === 'haterades') w++;
    return w;
  };

  it('given the suggested party at full hit points on Normal, then it usually wins at level 3 and nearly always at level 4', () => {
    const l3 = wins(3, 'normal');
    expect(l3).toBeGreaterThanOrEqual(24);
    expect(l3).toBeLessThanOrEqual(29);
    expect(wins(4, 'normal')).toBeGreaterThanOrEqual(27);
  });

  it('given each four-hero group of the Haterades on Normal (D-264), then they usually win, with some risk', () => {
    const all = premadeParty();
    let w = 0;
    let n = 0;
    for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) for (let c = b + 1; c < 7; c++) for (let d = c + 1; d < 7; d++) {
      const m = [all[a], all[b], all[c], all[d]];
      for (let s = 1; s <= 10; s++, n++) if (autoBattle(startFieldBattle('gravewatch_crypt', { mode: 'haterades', members: m, bag: startingBag(m) }, 'normal', s)) === 'haterades') w++;
    }
    expect(w / n).toBeGreaterThanOrEqual(0.75);
    expect(w / n).toBeLessThanOrEqual(0.97);
  }, 60_000);

  it('given Hard, then the SRD mummy beats the level-3 party clearly more often than on Normal', () => {
    // D-338: the level-3 wizard's 2nd-level slots now hold Melf's Acid Arrow (acid gets past damage reduction 5/-),
    // where Web did nothing against a lone foe. Over 60 seeds the party wins about 6 in 10 on Hard (before: 2 in 10).
    // Normal stays at 24 to 29 wins in 30.
    expect(wins(3, 'hard')).toBeLessThanOrEqual(20);
  });
});
