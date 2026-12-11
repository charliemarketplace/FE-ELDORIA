/**
 * Win-rate bands for the market duel, moved out of duel.test.ts. Run when rules or balance data change.
 */
import { describe, expect, it } from 'vitest';
import { startFieldBattle } from '../src/rpg/battles';
import { premadeParty, startingBag, suggestedParty } from '../src/rpg/character';
import type { Party, Settings } from '../src/rpg/types';
import { autoBattle } from '../src/rules/ai';

const custom = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};
const premade = (): Party => ({ mode: 'haterades', members: premadeParty(), bag: {} });

const wins = (party: () => Party, d: Settings['difficulty'], seeds = 50): number => {
  let n = 0;
  for (let s = 1; s <= seeds; s++) if (autoBattle(startFieldBattle('market_duel', party(), d, s)) === 'haterades') n++;
  return n;
};

describe('market duel play', () => {
  for (const [name, party] of [['Maren Holt (suggested lead)', custom], ['Brannoc Hale (premade first fighter)', premade]] as const) {
    it(`${name} wins 55-80% on Normal, more on Story, fewer on Hard (50 seeds)`, () => {
      const normal = wins(party, 'normal');
      expect(normal).toBeGreaterThanOrEqual(28);
      expect(normal).toBeLessThanOrEqual(40);
      expect(wins(party, 'story')).toBeGreaterThan(normal);
      expect(wins(party, 'hard')).toBeLessThan(normal);
    });
  }
});
