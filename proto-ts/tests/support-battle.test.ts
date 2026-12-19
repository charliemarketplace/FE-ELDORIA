// Camp supports in battle (decision D-183): the rules engine adds a circumstance bonus (HR-SUPPORT, D-336) to attack rolls
// while an ally the attacker has a support with stands next to the attacker.
import { describe, expect, it } from 'vitest';
import { stack, total } from '../src/rules/bonus';
import { withSupports } from '../src/rpg/arenas';
import { at, brannoc, ghoul, OPEN, pell, rigged } from './helpers';

const support = (b: ReturnType<typeof rigged>) => b.attackBonuses(b.unit('brannoc'), b.unit('g'), b.unit('brannoc').attacks[0]).find((m) => m.label === 'Support');

describe('camp supports in battle', () => {
  it('given a +1 support with an adjacent ally, then the attack roll gains a +1 circumstance Support bonus', () => {
    const b = rigged(OPEN, [{ def: { ...brannoc, supports: { pell: 1 } }, pos: at(1, 1) }, { def: pell, pos: at(1, 2) }, { def: ghoul, pos: at(2, 1) }], []);
    expect(support(b)?.value).toBe(1);
    expect(support(b)?.type).toBe('circumstance');
  });

  it('given the ally is not adjacent, then there is no Support bonus', () => {
    const b = rigged(OPEN, [{ def: { ...brannoc, supports: { pell: 2 } }, pos: at(1, 1) }, { def: pell, pos: at(5, 5) }, { def: ghoul, pos: at(2, 1) }], []);
    expect(support(b)).toBeUndefined();
  });

  it('given two adjacent friends, then only the best support counts, and it adds to a morale bonus', () => {
    const b = rigged(OPEN, [{ def: { ...brannoc, supports: { pell: 1, wren: 2 } }, pos: at(1, 1) }, { def: pell, pos: at(1, 2) }, { def: { ...pell, id: 'wren', name: 'Wren', short: 'Wren' }, pos: at(0, 1) }, { def: ghoul, pos: at(2, 1) }], []);
    const mods = b.attackBonuses(b.unit('brannoc'), b.unit('g'), b.unit('brannoc').attacks[0]);
    expect(mods.filter((m) => m.label === 'Support').map((m) => m.value)).toEqual([2]);
    const withOther = [...mods, { label: 'Other morale', value: 2, type: 'morale' as const }];
    expect(total(stack(withOther)) - total(stack(mods))).toBe(2);
  });

  it('withSupports gives each hero only its own table', () => {
    const out = withSupports([{ def: brannoc, pos: at(0, 0) }, { def: pell, pos: at(1, 0) }], { brannoc: { pell: 1 } });
    expect(out[0].def.supports).toEqual({ pell: 1 });
    expect(out[1].def.supports).toBeUndefined();
  });
});
