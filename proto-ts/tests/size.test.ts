import { describe, expect, it } from 'vitest';
import { BLACK_BEAR, DIRE_WOLF, OGRE, OWLBEAR } from '../src/data/bestiary';
import { GIANT_CROCODILE } from '../src/data/depths';
import { monster } from '../src/data/roster';
import { autoBattle } from '../src/rules/ai';
import { Battle, closeRange, enlargeRounds, largerDice } from '../src/rules/battle';
import { flanks, footprint, GridMap, key, spaceDistance, withinReach } from '../src/rules/grid';
import { reachOf, spaceOf, UnitDef } from '../src/rules/units';
import { castSpells } from '../src/rpg/character';
import { planAt, planCommands, planTap } from '../src/game/tapPlan';
import { ARENA_FOE_SQUARES, ARENA_HERO_SQUARES, TUTORIAL_ARENA } from '../src/rpg/tutorialArena';
import { aooLines, at, brannoc, gorza, ilsabet, pell, rigged, tamsin } from './helpers';

// Creature size (D-332) and Enlarge Person (D-333).

const ogre = monster(OGRE, 'o', 'Ogre', 'O');
const wolf = monster(DIRE_WOLF, 'w', 'Dire Wolf', 'W');
const OPEN9 = Array.from({ length: 9 }, () => '.........');
const huge: UnitDef = { ...monster(BLACK_BEAR, 'h', 'Huge test beast', 'H'), size: 'huge' };

/** A level-1 sorcerer with Enlarge Person (four 1st-level slots: 3, and one bonus spell from Cha 16). */
const sorcerer: UnitDef = {
  ...tamsin, id: 'sorc', name: 'Sorc', short: 'Sorc',
  spells: castSpells('sorcerer', 1, { str: 10, dex: 14, con: 12, int: 10, wis: 10, cha: 16 }),
};

describe('size: space and reach', () => {
  it('gives the bestiary its SRD sizes; the giant crocodiles are Huge and long (D-335)', () => {
    expect([spaceOf(OGRE), reachOf(OGRE)]).toEqual([2, 10]);
    expect([spaceOf(DIRE_WOLF), reachOf(DIRE_WOLF)]).toEqual([2, 5]);
    expect([spaceOf(OWLBEAR), reachOf(OWLBEAR)]).toEqual([2, 5]);
    expect([spaceOf(GIANT_CROCODILE), reachOf(GIANT_CROCODILE)]).toEqual([3, 10]);
    expect([spaceOf(brannoc), reachOf(brannoc)]).toEqual([1, 5]);
    expect([spaceOf(huge), reachOf(huge)]).toEqual([3, 15]);
  });

  it('a Large creature fills 4 squares and a Huge one 9: every square of the space holds it', () => {
    const b = rigged(OPEN9, [{ def: brannoc, pos: at(0, 0) }, { def: ogre, pos: at(2, 2) }, { def: huge, pos: at(5, 5) }]);
    for (const p of [at(2, 2), at(3, 2), at(2, 3), at(3, 3)]) expect(b.unitAt(p)?.id).toBe('o');
    expect(b.unitAt(at(4, 4))).toBeUndefined();
    for (let y = 5; y < 8; y++) for (let x = 5; x < 8; x++) expect(b.unitAt(at(x, y))?.id).toBe('h');
  });

  it('a big creature set up where its space does not fit moves to the nearest place that fits, keeping its square', () => {
    const rows = ['.....', '.....', '..###', '.....'];
    const b = rigged(rows, [{ def: brannoc, pos: at(0, 0) }, { def: ogre, pos: at(3, 1) }]);
    // (3,1) as top-left would put the ogre on the wall at (3,2). (2,0) and (3,0) both hold the set-up square and fit:
    // the top-left one wins the tie.
    expect(b.unit('o').pos).toEqual(at(2, 0));
  });

  it('distance and range count from the nearest square of each space', () => {
    expect(spaceDistance(at(0, 0), 1, at(3, 0), 2)).toBe(3);
    expect(spaceDistance(at(0, 0), 2, at(3, 0), 1)).toBe(2);
    const b = rigged(OPEN9, [{ def: brannoc, pos: at(0, 0) }, { def: ogre, pos: at(2, 0) }]);
    expect(b.distFt(b.unit('brannoc'), b.unit('o'))).toBe(10);
    expect(b.touching(b.unit('brannoc'), b.unit('o'))).toBe(false);
    expect(b.touching(b.unit('brannoc'), b.unit('o'), at(1, 1))).toBe(true);
  });
});

describe('size: threatened squares and attacks of opportunity', () => {
  it('a tall Large creature (10 ft.) threatens 2 squares out, diagonals too; a long one only the squares next to it', () => {
    expect(withinReach(at(2, 2), 2, 10, at(0, 0))).toBe(true); // the SRD reach-10 diagonal
    expect(withinReach(at(2, 2), 2, 10, at(6, 2))).toBe(false);
    const b = rigged(OPEN9, [{ def: brannoc, pos: at(8, 8) }, { def: ogre, pos: at(3, 3) }, { def: wolf, pos: at(0, 7) }]);
    const o = b.unit('o'), w = b.unit('w');
    expect(b.threatensSquare(o, at(1, 3))).toBe(true);
    expect(b.threatensSquare(o, at(1, 1))).toBe(true);
    expect(b.threatensSquare(o, at(6, 3))).toBe(true);
    expect(b.threatensSquare(o, at(7, 3))).toBe(false);
    expect(b.threatensSquare(w, at(2, 7))).toBe(true);
    expect(b.threatensSquare(w, at(3, 7))).toBe(false);
    // The red overlay: the ogre's band of 2 squares around its 2 x 2 space (6 x 6 less the space), inside the map.
    const theirs = [...b.threatened('haterades')].filter(([, ids]) => ids.includes('o')).length;
    expect(theirs).toBe(32);
  });

  it('walking up to an ogre provokes: leaving a square 10 ft. from it is leaving a threatened square', () => {
    const b = rigged(OPEN9, [{ def: gorza, pos: at(0, 3) }, { def: ogre, pos: at(4, 3) }], [1]);
    const reach = b.moveOptions(b.unit('gorza')).get(key(at(3, 3)));
    expect(reach?.provokers).toEqual(['o']);
    b.exec({ t: 'move', to: at(3, 3) });
    expect(aooLines(b)).toHaveLength(1);
  });

  it('the ogre attacks a foe 10 ft. away; a medium hero needs to stand next to it to swing back', () => {
    const b = rigged(OPEN9, [{ def: ogre, pos: at(3, 3) }, { def: brannoc, pos: at(1, 3) }]);
    const o = b.unit('o'), br = b.unit('brannoc');
    expect(b.canAttack(o, br, o.attacks[0])).toBe(true);
    expect(b.canAttack(br, o, br.attacks[0])).toBe(false);
    expect(b.canAttack(br, o, br.attacks[0], at(2, 4))).toBe(true); // next to the ogre's lower-left square
  });
});

describe('size: moving a big creature', () => {
  it('a Large creature cannot squeeze through a 1-square gap; a Medium one can', () => {
    const rows = ['....#....', '....#....', '.........', '....#....', '....#....'];
    const b = rigged(rows, [{ def: ogre, pos: at(0, 0) }, { def: brannoc, pos: at(6, 2) }]);
    const o = b.unit('o');
    // Past the wall the ogre's space never fits: every top-left square with x 4 would need (4,1) or (4,3).
    expect([...b.moveOptions(o).keys()].some((k) => Number(k.split(',')[0]) >= 4)).toBe(false);
    b.exec({ t: 'end' });
    expect([...b.moveOptions(b.unit('brannoc')).keys()].some((k) => Number(k.split(',')[0]) < 4)).toBe(true);
  });

  it('an enemy under any square of the space blocks the move', () => {
    const b = rigged(OPEN9, [{ def: ogre, pos: at(0, 0) }, { def: brannoc, pos: at(3, 1) }]);
    expect(b.moveOptions(b.unit('o')).has(key(at(2, 0)))).toBe(false);
    expect(b.moveOptions(b.unit('o')).has(key(at(2, 2)))).toBe(true);
  });

  it('three Large creatures set up on the arena\'s 1-square foe squares spread out so no two spaces overlap', () => {
    const big = [ogre, { ...ogre, id: 'o2', short: 'O2' }, { ...wolf, id: 'w2', short: 'W2' }];
    const b = new Battle(TUTORIAL_ARENA, [
      { def: brannoc, pos: ARENA_HERO_SQUARES[0] }, { def: gorza, pos: ARENA_HERO_SQUARES[1] },
      ...big.map((def, i) => ({ def, pos: ARENA_FOE_SQUARES[i] })),
    ], 5);
    const seen = new Set<string>();
    for (const u of b.units) for (const p of footprint(u.pos, spaceOf(u))) {
      expect(TUTORIAL_ARENA.passable(p), `${u.id} at ${key(p)}`).toBe(true);
      expect(seen.has(key(p)), `${u.id} shares ${key(p)}`).toBe(false);
      seen.add(key(p));
    }
  });

  it('a Large creature walks, attacks and fights to an end under the AI without errors', () => {
    const b = new Battle(new GridMap('arena', OPEN9), [
      { def: brannoc, pos: at(0, 4) }, { def: gorza, pos: at(0, 6) }, { def: ogre, pos: at(6, 4) }, { def: wolf, pos: at(6, 0) },
    ], 3);
    expect(['haterades', 'monsters', 'draw']).toContain(autoBattle(b));
    // Nobody ever shares a square with a big creature.
    for (const u of b.living()) for (const v of b.living()) if (u !== v) expect(b.unitAt(u.pos)).toBe(u);
  });
});

describe('size: picking a big creature as the target (owner report, 2026-12-20)', () => {
  const targets: Array<[string, UnitDef, number]> = [
    ['Medium bear', monster(BLACK_BEAR, 't', 'Bear', 'T'), 1],
    ['Large ogre', { ...ogre, id: 't', short: 'T' }, 4],
    ['Huge giant crocodile', monster(GIANT_CROCODILE, 't', 'Giant Crocodile', 'T'), 9],
  ];
  it.each(targets)('a tap or A on any square of a %s plans and confirms the same longsword attack', (_, def, squares) => {
    const b = rigged(OPEN9, [{ def: brannoc, pos: at(2, 3) }, { def, pos: at(3, 3) }]);
    const u = b.unit('brannoc'), t = b.unit('t');
    const space = footprint(t.pos, spaceOf(t));
    expect(space).toHaveLength(squares);
    const o = { mode: 'move' as const, weapon: 0, avoid: false };
    const first = planTap(b, u, space[0], o)!;
    expect(first).toMatchObject({ kind: 'attack', target: 't', weapon: 0 });
    for (const p of space) {
      expect(planTap(b, u, p, o), key(p)).toEqual(first);
      expect(planAt(b, u, first, p), key(p)).toBe(true); // A there confirms, not the square menu
    }
    expect(planAt(b, u, first, at(0, 0))).toBe(false);
    for (const c of planCommands(b, u, first, { avoid: false, full: false })) b.exec(c);
    expect(b.log.some((l) => l.text.startsWith(`Brannoc ${brannoc.attacks[0].name} at T`))).toBe(true);
  });
});

describe('size: spells and lay on hands on a big creature (owner report, 2026-12-20)', () => {
  const sizes: Array<[string, UnitDef['size'], number]> = [['Medium', undefined, 1], ['Large', 'large', 4], ['Huge', 'huge', 9]];
  const cleric: UnitDef = {
    ...brannoc, id: 'cleric', name: 'Cleric', short: 'Cl',
    spells: [{ id: 'cureLightWounds', uses: 3, dc: 13, level: 1, cl: 1 }, { id: 'magicMissile', uses: 3, dc: 0, level: 1 }],
    layOnHands: { uses: 10, level: 5, cha: 2 },
  };

  it.each(sizes)('Cure Light Wounds and lay on hands reach a %s ally from next to it, aimed at any of its squares', (_, size, squares) => {
    const ally: UnitDef = { ...gorza, size };
    const b = rigged(OPEN9, [{ def: cleric, pos: at(2, 4) }, { def: ally, pos: at(3, 3) }, { def: ogre, pos: at(8, 8) }]);
    const u = b.unit('cleric'), g = b.unit('gorza');
    g.hp = 1;
    const space = footprint(g.pos, spaceOf(g));
    expect(space).toHaveLength(squares);
    const o = { mode: 'spell' as const, weapon: 0, avoid: false, spell: 'cureLightWounds' as const };
    const first = planTap(b, u, space[0], o)!;
    expect(first).toMatchObject({ kind: 'cast', spell: 'cureLightWounds', at: g.pos });
    for (const p of space) {
      expect(b.spellArea(u, 'cureLightWounds', p), key(p)).not.toBeNull();
      expect(planTap(b, u, p, o), key(p)).toEqual(first);
      expect(planAt(b, u, first, p), key(p)).toBe(true);
      expect(b.canLayOnHands(u, p), key(p)).toBe(true);
    }
    b.exec({ t: 'cast', spell: 'cureLightWounds', at: space[space.length - 1] });
    expect(g.hp).toBeGreaterThan(1);
  });

  it.each(sizes)('Magic Missile hits a %s foe aimed at any of its squares, in range to its nearest square', (_, size, squares) => {
    const foe: UnitDef = { ...ogre, size };
    const b = rigged(OPEN9, [{ def: cleric, pos: at(0, 0) }, { def: foe, pos: at(5, 5) }]);
    const u = b.unit('cleric'), f = b.unit('o');
    const space = footprint(f.pos, spaceOf(f));
    expect(space).toHaveLength(squares);
    for (const p of space) expect(b.spellArea(u, 'magicMissile', p), key(p)).not.toBeNull();
    const hp = f.hp;
    b.exec({ t: 'cast', spell: 'magicMissile', at: space[space.length - 1] });
    expect(f.hp).toBeLessThan(hp);
  });

  it('an enlarged ally (4 squares) can be healed from any square next to its space', () => {
    const wiz = { ...ilsabet, spells: [{ id: 'enlargePerson' as const, uses: 1, dc: 14, level: 1, cl: 1 }] };
    const b = rigged(OPEN9, [{ def: wiz, pos: at(2, 2) }, { def: gorza, pos: at(4, 4) }, { def: cleric, pos: at(6, 4) }, { def: ogre, pos: at(0, 7) }]);
    b.exec({ t: 'cast', spell: 'enlargePerson', at: at(4, 4) });
    const g = b.unit('gorza');
    expect(spaceOf(g)).toBe(2);
    for (let i = 0; i < 6 && b.current().id !== 'cleric'; i++) b.exec({ t: 'end' });
    g.hp = 1;
    // The cleric stands next to the right side of Gorza's 2 x 2 space; every square of it can be picked.
    for (const p of footprint(g.pos, 2)) expect(b.spellArea(b.unit('cleric'), 'cureLightWounds', p), key(p)).not.toBeNull();
  });
});

describe('size: spells, flanking and splash', () => {
  it('Grease over two squares of an ogre asks it for one Reflex save, not two', () => {
    const b = rigged(OPEN9, [{ def: tamsin, pos: at(0, 4) }, { def: ogre, pos: at(4, 4) }]);
    b.exec({ t: 'cast', spell: 'grease', at: at(4, 3) });
    expect(b.log.filter((l) => l.text.startsWith('O Reflex save vs grease')).length).toBe(1);
  });

  it('flanking a big creature: the line between the allies crosses opposite sides of its space', () => {
    expect(flanks(at(1, 2), 1, at(4, 2), 1, at(2, 2), 2)).toBe(true); // west and east of a 2 x 2
    expect(flanks(at(1, 2), 1, at(2, 1), 1, at(2, 2), 2)).toBe(false); // west and north
    expect(flanks(at(1, 1), 1, at(4, 4), 1, at(2, 2), 2)).toBe(true); // corner to corner
    expect(flanks(at(0, 1), 1, at(2, 1), 1, at(1, 1), 1)).toBe(true); // the 1-square rule as before
    const b = rigged(OPEN9, [{ def: brannoc, pos: at(1, 3) }, { def: gorza, pos: at(4, 3) }, { def: ogre, pos: at(2, 3) }]);
    expect(b.flanked(b.unit('brannoc'), b.unit('o'))).toBe(true);
  });
});

describe('Enlarge Person (D-333)', () => {
  it('a caster with four 1st-level slots knows it, and Magic Missile keeps two; with fewer, Magic Missile and Grease as before', () => {
    expect(sorcerer.spells?.map((s) => [s.id, s.uses])).toEqual([['magicMissile', 2], ['grease', 1], ['enlargePerson', 1]]);
    const int16 = { str: 10, dex: 14, con: 12, int: 16, wis: 10, cha: 10 };
    expect(castSpells('wizard', 3, int16).map((s) => s.id)).toEqual(['magicMissile', 'grease', 'acidArrow']);
    expect(castSpells('wizard', 4, int16).map((s) => [s.id, s.uses])).toEqual([['magicMissile', 2], ['grease', 1], ['enlargePerson', 1], ['acidArrow', 3]]);
    expect(castSpells('wizard', 4, int16).find((s) => s.id === 'enlargePerson')?.cl).toBe(4);
    expect(closeRange(1)).toBe(25);
    expect(closeRange(4)).toBe(35);
    expect(largerDice({ count: 1, sides: 8, mod: 0 })).toEqual({ count: 2, sides: 6, mod: 0 });
  });

  it('casting it on an ally takes the whole turn and makes the ally Large: 2 x 2 squares, reach 10, bigger weapon, -1 AC for size and -1 for Dex', () => {
    const b = rigged(OPEN9, [{ def: sorcerer, pos: at(0, 4) }, { def: gorza, pos: at(2, 4) }, { def: ogre, pos: at(6, 0) }]);
    const g = b.unit('gorza');
    const before = { ac: b.forecast(b.unit('o'), g, b.unit('o').attacks[0], false).ac, dice: g.attacks[0].dice };
    expect(b.spellArea(b.unit('sorc'), 'enlargePerson', at(2, 4))).toHaveLength(4);
    b.exec({ t: 'cast', spell: 'enlargePerson', at: at(2, 4) });
    expect(b.budget).toMatchObject({ standard: false, move: false, fullRound: true });
    expect([spaceOf(g), reachOf(g), g.pos]).toEqual([2, 10, at(2, 4)]);
    for (const p of [at(2, 4), at(3, 4), at(2, 5), at(3, 5)]) expect(b.unitAt(p)?.id).toBe('gorza');
    expect(g.attacks[0].dice).toEqual(largerDice(before.dice));
    expect(b.forecast(b.unit('o'), g, b.unit('o').attacks[0], false).ac).toBe(before.ac - 2);
    expect(g.enlarged?.rounds).toBe(enlargeRounds(1));
  });

  it('the forecast shows the size and Strength changes on a melee attack, and +1 melee damage', () => {
    const b = rigged(OPEN9, [{ def: sorcerer, pos: at(0, 4) }, { def: gorza, pos: at(2, 4) }, { def: ogre, pos: at(4, 4) }]);
    const g = b.unit('gorza');
    const dmgBefore = b.forecast(g, b.unit('o'), g.attacks[0], false).min;
    b.exec({ t: 'cast', spell: 'enlargePerson', at: at(2, 4) });
    const f = b.forecast(g, b.unit('o'), g.attacks[0], false);
    expect(f.mods.map((m) => m.label)).toEqual(expect.arrayContaining(['Large size', 'Enlarged (+2 Str)']));
    // The greataxe's 1d12 is 3d6 Large (least roll 3, was 1); +2 Str is +1 modifier, times 1.5 in two hands.
    const s = g.strMod;
    expect(f.min).toBe(dmgBefore + 2 + (Math.floor(1.5 * (s + 1)) - Math.floor(1.5 * s)));
  });

  it('it needs room: no cast where no 2 x 2 open space holds the ally', () => {
    const rows = ['#.#', '#.#', '#.#'];
    const b = rigged(rows, [{ def: sorcerer, pos: at(1, 0) }, { def: gorza, pos: at(1, 2) }]);
    expect(b.spellArea(b.unit('sorc'), 'enlargePerson', at(1, 2))).toBeNull();
  });

  it('it ends after its rounds: the creature is Medium again in the top-left square of its space', () => {
    const b = rigged(OPEN9, [{ def: sorcerer, pos: at(0, 4) }, { def: gorza, pos: at(2, 4) }, { def: ogre, pos: at(8, 0) }]);
    b.exec({ t: 'cast', spell: 'enlargePerson', at: at(2, 4) });
    const g = b.unit('gorza');
    g.enlarged!.rounds = 1;
    for (let i = 0; i < 6 && b.current().id !== 'gorza'; i++) b.exec({ t: 'end' });
    expect([spaceOf(g), reachOf(g), g.enlarged]).toEqual([1, 5, undefined]);
    expect(g.attacks[0].dice).toEqual(gorza.attacks[0].dice);
  });
});

describe('Bless (owner check, 2026-12-19)', () => {
  it('a blessed hero gets +1 on the attack roll, and the forecast lists it', () => {
    const b = rigged(OPEN9, [{ def: pell, pos: at(3, 3) }, { def: ogre, pos: at(4, 3) }]);
    const p = b.unit('pell');
    const before = b.forecast(p, b.unit('o'), p.attacks[0], false);
    p.blessed = true;
    const after = b.forecast(p, b.unit('o'), p.attacks[0], false);
    expect(after.bonus).toBe(before.bonus + 1);
    expect(after.mods.map((m) => m.label)).toContain('Bless');
  });

  it('next to a support partner Bless still adds its +1 (HR-SUPPORT, D-336)', () => {
    const b = rigged(OPEN9, [{ def: { ...pell, supports: { brannoc: 1 } }, pos: at(3, 3) }, { def: brannoc, pos: at(3, 4) }, { def: ogre, pos: at(4, 2) }]);
    const p = b.unit('pell');
    const supported = b.forecast(p, b.unit('o'), p.attacks[0], false);
    p.blessed = true;
    const both = b.forecast(p, b.unit('o'), p.attacks[0], false);
    expect(both.bonus).toBe(supported.bonus + 1);
    expect(both.mods.map((m) => m.label)).toEqual(expect.arrayContaining(['Support', 'Bless']));
  });
});

describe('the existing scenario, where nobody is big, plays as before', () => {
  it('a Medium creature on its own square: unitAt and threat work as for 1-square creatures', () => {
    const b = rigged(OPEN9, [{ def: brannoc, pos: at(1, 1) }, { def: monster(BLACK_BEAR, 'bb', 'Bear', 'B'), pos: at(2, 1) }]);
    expect(b.unitAt(at(2, 1))?.id).toBe('bb');
    expect(b.unitAt(at(3, 1))).toBeUndefined();
    expect(b.threatensSquare(b.unit('bb'), at(3, 2))).toBe(true);
    expect(b.threatensSquare(b.unit('bb'), at(4, 1))).toBe(false);
  });
});
