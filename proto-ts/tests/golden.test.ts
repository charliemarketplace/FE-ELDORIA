import { describe, expect, it } from 'vitest';
import { autoBattle } from '../src/rules/ai';
import { hash } from '../src/rules/battle';
import { DEFAULT_SEED, FightId, FIGHTS, newBattle } from '../src/scenario';

/**
 * Golden replays: the default seed plays the same fight every time, one stored result per fight (docs/acceptance.md,
 * question 11). If a rules change moves a hash on purpose, run `npx vite-node scripts/simulate.ts <seed> <fight>`,
 * read the new log, and update the values here.
 */
const GOLDEN: Record<FightId, { outcome: string; rounds: number; hash: string }> = {
  ghouls: { outcome: 'haterades', rounds: 9, hash: '14c1be2b' }, // D-337: SRD Web (anchors, Strength or Escape Artist to move through)
  mummy: { outcome: 'haterades', rounds: 8, hash: 'a7e11e7e' },
};

describe('golden replay', () => {
  it('stores one result for every fight', () => {
    expect(Object.keys(GOLDEN).sort()).toEqual(Object.keys(FIGHTS).sort());
  });

  for (const id of Object.keys(FIGHTS) as FightId[]) {
    it(`${id}: seed ${DEFAULT_SEED} ends in the recorded state`, () => {
      const b = newBattle(DEFAULT_SEED, id);
      const outcome = autoBattle(b);
      expect({ outcome, rounds: b.round, hash: hash(b.snapshot()) }).toEqual(GOLDEN[id]);
    });
  }
});
