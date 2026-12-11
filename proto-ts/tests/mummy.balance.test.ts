/**
 * Win-rate band for the mummy fight, moved out of mummy.test.ts. Run when rules or balance data change.
 */
import { describe, expect, it } from 'vitest';
import { takeAiTurn } from '../src/rules/ai';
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
