/**
 * Seeded multi-fight runs moved out of golden.test.ts (default run keeps the single golden replay).
 * Run when rules or balance data change.
 */
import { describe, expect, it } from 'vitest';
import { autoBattle } from '../src/rules/ai';
import { newBattle } from '../src/scenario';

describe('golden replay', () => {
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
