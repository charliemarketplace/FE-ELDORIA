import { describe, expect, it } from 'vitest';
import { autoBattle } from '../src/rules/ai';
import { hash } from '../src/rules/battle';
import { DEFAULT_SEED, newBattle } from '../src/scenario';

/**
 * Golden replay: the default seed plays the same fight every time.
 * If a rules change moves this hash on purpose, run `npx vite-node scripts/simulate.ts`,
 * read the new log, and update the values here.
 */
const GOLDEN = { outcome: 'haterades', rounds: 13, hash: 'f2e34ec3' };

describe('golden replay', () => {
  it(`seed ${DEFAULT_SEED} ends in the recorded state`, () => {
    const b = newBattle();
    const outcome = autoBattle(b);
    expect({ outcome, rounds: b.round, hash: hash(b.snapshot()) }).toEqual(GOLDEN);
  });

  it('gives the same log on a second run', () => {
    const a = newBattle(99), b = newBattle(99);
    autoBattle(a);
    autoBattle(b);
    expect(b.log).toEqual(a.log);
  });

  it('never leaves two creatures on one square, over 15 seeded fights', () => {
    for (let seed = 1; seed <= 15; seed++) {
      const b = newBattle(seed);
      b.onEvent = (e) => {
        if (e.kind !== 'turn') return; // a creature may pass through an ally's square mid-move
        const taken = b.living().map((u) => `${u.pos.x},${u.pos.y}`);
        expect(new Set(taken).size, `seed ${seed} round ${b.round}`).toBe(taken.length);
      };
      autoBattle(b);
    }
  });
});
