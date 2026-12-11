/**
 * Win-rate band for the Gravewatch Ford field battle, moved out of battles.test.ts.
 * Run when rules or balance data change.
 */
import { describe, expect, it } from 'vitest';
import { autoBattle } from '../src/rules/ai';
import { startFieldBattle } from '../src/rpg/battles';
import { startingBag, suggestedParty } from '../src/rpg/character';
import type { Party } from '../src/rpg/types';

const custom = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};

describe('field battles', () => {
  it('the suggested party usually wins on Normal (AI plays both sides, 12 seeds)', () => {
    let wins = 0;
    for (let s = 1; s <= 12; s++) if (autoBattle(startFieldBattle('gravewatch_ford', custom(), 'normal', s)) === 'haterades') wins++;
    expect(wins).toBeGreaterThanOrEqual(10);
  });
});
