/**
 * Win-rate bands for the market bet: the party against Theodogre and the Haterades (D-283). Run when rules or
 * balance data change. Seeded auto-battles, 60 seeds: the suggested party wins about 98 % on Story, 88 % on Normal
 * and 47 % on Hard; four premade Haterades about 95 %, 67 % and 45 %.
 */
import { describe, expect, it } from 'vitest';
import { startFieldBattle } from '../src/rpg/battles';
import { randomHaterades, startingBag, suggestedParty } from '../src/rpg/character';
import type { Party, Settings } from '../src/rpg/types';
import { autoBattle } from '../src/rules/ai';

const custom = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};
const premade = (): Party => ({ mode: 'haterades', members: randomHaterades(() => 0.3), bag: {} });

const wins = (party: () => Party, d: Settings['difficulty'], seeds = 50): number => {
  let n = 0;
  for (let s = 1; s <= seeds; s++) if (autoBattle(startFieldBattle('market_duel', party(), d, s)) === 'haterades') n++;
  return n;
};

describe('market bet play', () => {
  for (const [name, party] of [['suggested party', custom], ['four premade Haterades', premade]] as const) {
    it(`${name} wins 55-95% on Normal, more on Story, fewer on Hard (50 seeds)`, () => {
      const normal = wins(party, 'normal');
      expect(normal).toBeGreaterThanOrEqual(28);
      expect(normal).toBeLessThanOrEqual(47);
      expect(wins(party, 'story')).toBeGreaterThan(normal);
      expect(wins(party, 'hard')).toBeLessThan(normal);
    });
  }
});
