/**
 * Win-rate band for the owl_roost field battle (moved unchanged from owl-egg.test.ts). Many seeded auto-battles:
 * run when rules or balance data change, not on every test run.
 */
import { describe, expect, it } from 'vitest';
import { startFieldBattle } from '../src/rpg/battles';
import { startingBag, suggestedParty } from '../src/rpg/character';
import type { Party } from '../src/rpg/types';
import { autoBattle } from '../src/rules/ai';

const party = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};

describe('the owl_roost battle', () => {
  const custom = (): Party => party();

  it('the suggested party usually wins on Normal, but the hen draws blood', () => {
    let wins = 0;
    let hurt = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const b = startFieldBattle('owl_roost', custom(), 'normal', seed);
      if (autoBattle(b) === 'haterades') wins++;
      if (b.units.some((u) => u.side === 'haterades' && u.hp < u.maxHp)) hurt++;
    }
    expect(wins).toBeGreaterThanOrEqual(14);
    expect(hurt).toBeGreaterThanOrEqual(10);
  });
});
