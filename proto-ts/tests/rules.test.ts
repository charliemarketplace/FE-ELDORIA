import { describe, expect, it } from 'vitest';
import { GHOUL, FIRE_BEETLE, HATERADES, monster } from '../src/data/roster';
import { Battle } from '../src/rules/battle';
import { parseCrit, parseDice, rollDice } from '../src/rules/dice';
import { distanceFeet, GridMap, key, lineOfSight, reachable } from '../src/rules/grid';
import { Rng } from '../src/rules/rng';
import { UnitDef } from '../src/rules/units';

const brannoc = HATERADES.find((h) => h.id === 'brannoc')!;
const pell = HATERADES.find((h) => h.id === 'pell')!;
const wren = HATERADES.find((h) => h.id === 'wren')!;
const ghoul = monster(GHOUL, 'g', 'Ghoul', 'G');
const beetle = monster(FIRE_BEETLE, 'b', 'Giant Fire Beetle', 'B');

/** A battle on an open field where the given d20 results come out in order. */
function rigged(rows: string[], setup: Array<{ def: UnitDef; pos: { x: number; y: number } }>, d20s: number[], d100s: number[] = []): Battle {
  const b = new Battle(new GridMap('test', rows), setup, 1);
  b.turnIndex = b.order.indexOf(setup[0].def.id);
  b.moved = false;
  b.acted = false;
  b.rng.d20 = () => d20s.shift() ?? 10;
  b.rng.d100 = () => d100s.shift() ?? 100;
  return b;
}
const OPEN = ['.....', '.....', '.....', '.....', '.....'];

describe('seeded dice', () => {
  it('repeats the same rolls for the same seed', () => {
    const a = new Rng(7), b = new Rng(7);
    const ra = Array.from({ length: 50 }, () => a.d20());
    expect(Array.from({ length: 50 }, () => b.d20())).toEqual(ra);
    expect(ra.every((n) => n >= 1 && n <= 20)).toBe(true);
  });

  it('parses SRD dice and crit text', () => {
    expect(parseDice('2d4+1')).toEqual({ count: 2, sides: 4, mod: 1 });
    expect(parseCrit('19-20/x2')).toEqual({ threat: 19, mult: 2 });
    expect(parseCrit('x3')).toEqual({ threat: 20, mult: 3 });
    const r = rollDice(new Rng(3), parseDice('3d6'), 2);
    expect(r.total).toBe(r.rolls.reduce((s, n) => s + n, 0) + 2);
  });
});

describe('stats from the D&D repo', () => {
  it('match the level-3 Haterades stat blocks', () => {
    expect([brannoc.hp, brannoc.ac, brannoc.speedFt, brannoc.attacks[0].bonus]).toEqual([25, 18, 20, 7]);
    expect(pell.sneakAttack).toEqual({ count: 2, sides: 6, mod: 0 });
    expect(wren.feats).toEqual(expect.arrayContaining(['Point Blank Shot', 'Precise Shot', 'Rapid Shot']));
  });
});

describe('movement', () => {
  it('counts every second diagonal as 2 squares', () => {
    expect(distanceFeet({ x: 0, y: 0 }, { x: 2, y: 2 })).toBe(15);
    expect(distanceFeet({ x: 0, y: 0 }, { x: 4, y: 1 })).toBe(20);
  });

  it('charges 2 squares for difficult terrain and 3 on a diagonal', () => {
    const map = new GridMap('t', ['.TT', '.T.', '...']);
    const r = reachable(map, { x: 0, y: 0 }, 6, () => null);
    expect(r.get('1,0')!.cost).toBe(2);
    expect(r.get('1,1')!.cost).toBe(3);
  });

  it('does not cut the corner of a wall', () => {
    const map = new GridMap('t', ['.#', '..']);
    const r = reachable(map, { x: 0, y: 0 }, 1, () => null);
    expect(r.has('1,1')).toBe(false);
    expect(reachable(map, { x: 0, y: 0 }, 2, () => null).get('1,1')!.cost).toBe(2);
  });

  it('passes through allies but stops at enemies', () => {
    const map = new GridMap('t', ['....']);
    const r = reachable(map, { x: 0, y: 0 }, 3, (p) => (key(p) === '1,0' ? 'ally' : key(p) === '3,0' ? 'enemy' : null));
    expect([...r.keys()].sort()).toEqual(['0,0', '2,0']);
  });

  it('lets walls block line of sight', () => {
    const map = new GridMap('t', ['.#.', '...']);
    expect(lineOfSight(map, { x: 0, y: 0 }, { x: 2, y: 0 })).toBe(false);
    expect(lineOfSight(map, { x: 0, y: 1 }, { x: 2, y: 1 })).toBe(true);
  });
});

describe('attack rolls', () => {
  it('hits on a natural 20 and misses on a natural 1', () => {
    let b = rigged(OPEN, [{ def: beetle, pos: { x: 0, y: 0 } }, { def: brannoc, pos: { x: 1, y: 0 } }], [20, 1]);
    expect(b.attack(b.unit('b'), b.unit('brannoc'), b.unit('b').attacks[0])[0].hit).toBe(true);
    b = rigged(OPEN, [{ def: brannoc, pos: { x: 0, y: 0 } }, { def: beetle, pos: { x: 1, y: 0 } }], [1]);
    expect(b.attack(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[0])[0].hit).toBe(false);
  });

  it('confirms a longsword critical on 19 and doubles the dice', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: { x: 0, y: 0 } }, { def: beetle, pos: { x: 1, y: 0 } }], [19, 15]);
    const r = b.attack(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[0])[0];
    expect(r.critConfirmed).toBe(true);
    expect(r.damageRolls).toHaveLength(2);
  });

  it('never crits undead and gives them no sneak attack damage', () => {
    const b = rigged(OPEN, [
      { def: pell, pos: { x: 0, y: 1 } }, { def: ghoul, pos: { x: 1, y: 1 } }, { def: brannoc, pos: { x: 2, y: 1 } },
    ], [20, 20]);
    const r = b.attack(b.unit('pell'), b.unit('g'), b.unit('pell').attacks[0])[0];
    expect(r.mods.map((m) => m.label)).toContain('Flanking');
    expect(r.critThreat).toBe(false);
    expect(r.sneak).toBeUndefined();
  });

  it('adds sneak attack against a flanked beetle', () => {
    const b = rigged(OPEN, [
      { def: pell, pos: { x: 0, y: 1 } }, { def: beetle, pos: { x: 1, y: 1 } }, { def: brannoc, pos: { x: 2, y: 1 } },
    ], [15]);
    const r = b.attack(b.unit('pell'), b.unit('b'), b.unit('pell').attacks[0])[0];
    expect(r.sneak).toHaveLength(2);
  });

  it('loses a hit to undergrowth concealment on 20 or less', () => {
    const b = rigged(['.T'], [{ def: brannoc, pos: { x: 0, y: 0 } }, { def: beetle, pos: { x: 1, y: 0 } }], [18], [20]);
    const r = b.attack(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[0])[0];
    expect(r.hit).toBe(false);
    expect(r.missChance).toEqual({ chance: 20, roll: 20 });
  });

  it('paralyzes on a failed Fortitude save and makes the target helpless', () => {
    const b = rigged(OPEN, [{ def: ghoul, pos: { x: 0, y: 0 } }, { def: brannoc, pos: { x: 1, y: 0 } }], [17, 1]);
    b.moved = true; // a single bite, not the full attack
    const r = b.attack(b.unit('g'), b.unit('brannoc'), b.unit('g').attacks[0])[0];
    expect(r.paralysis?.paralyzed).toBe(true);
    expect(b.unit('brannoc').paralyzedRounds).toBeGreaterThanOrEqual(2);
    expect(b.targetAc(b.unit('brannoc'))).toBe(18 - 1 - 5);
  });

  it('applies the range penalty and Point Blank Shot', () => {
    const row = ['..............'];
    // Javelin, 30-ft. increment, at 65 ft.: two full increments, -4.
    const b = rigged(row, [{ def: brannoc, pos: { x: 0, y: 0 } }, { def: beetle, pos: { x: 13, y: 0 } }], [10]);
    expect(b.modifiers(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[1])).toContainEqual({ label: 'Range', value: -4 });
    expect(b.modifiers(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[1]).map((m) => m.label)).not.toContain('Point Blank Shot');
    const near = rigged(row, [{ def: wren, pos: { x: 0, y: 0 } }, { def: beetle, pos: { x: 5, y: 0 } }], [10]);
    expect(near.modifiers(near.unit('wren'), near.unit('b'), near.unit('wren').attacks[0])).toContainEqual({ label: 'Point Blank Shot', value: 1 });
  });
});
