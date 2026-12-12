import { describe, expect, it } from 'vitest';
import { HATERADES_PLAYED, premadeParty, randomHaterades } from '../src/rpg/character';
import { Rng } from '../src/rules/rng';

describe('playing as the Haterades takes four of the seven (D-264)', () => {
  it('given any seed, then the party is four different premade heroes in stat block order', () => {
    const order = premadeParty().map((c) => c.id);
    for (let seed = 1; seed <= 50; seed++) {
      const rng = new Rng(seed);
      const party = randomHaterades(() => rng.next());
      expect(party).toHaveLength(HATERADES_PLAYED);
      expect(new Set(party.map((c) => c.id)).size).toBe(4);
      expect(party.every((c) => c.premadeId && c.method === 'premade')).toBe(true);
      const at = party.map((c) => order.indexOf(c.id));
      expect([...at].sort((a, b) => a - b)).toEqual(at);
    }
  });

  it('given many seeds, then every one of the seven can be picked', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) {
      const rng = new Rng(seed);
      for (const c of randomHaterades(() => rng.next())) seen.add(c.id);
    }
    expect(seen.size).toBe(7);
  });
});
