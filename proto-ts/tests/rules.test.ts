import { describe, expect, it } from 'vitest';
import { Battle, hash, rollInitiative } from '../src/rules/battle';
import { bonus, stack, total } from '../src/rules/bonus';
import { parseCrit, parseDice, rollDice } from '../src/rules/dice';
import { distanceFeet, GridMap, hasCover, key, lineOfSight, reachable } from '../src/rules/grid';
import { Rng } from '../src/rules/rng';
import { missileCount } from '../src/rules/units';
import { aooLines, at, beetle, beetle2, brannoc, ghoul, gorza, ilsabet, OPEN, pell, rigged, tamsin, turnOf, wren } from './helpers';

describe('seeded dice', () => {
  it('given the same seed, when rolling, then the rolls repeat', () => {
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
  it("match the level-3 Haterades stat blocks, and give Tamsin Grease and Ilsabet Magic Missile and a scroll of Melf's Acid Arrow", () => {
    expect([brannoc.hp, brannoc.ac, brannoc.touchAc, brannoc.flatFootedAc, brannoc.speedFt, brannoc.attacks[0].bonus]).toEqual([25, 18, 11, 17, 20, 7]);
    expect(pell.sneakAttack).toEqual({ count: 2, sides: 6, mod: 0 });
    expect(wren.feats).toEqual(expect.arrayContaining(['Point Blank Shot', 'Precise Shot', 'Rapid Shot']));
    expect([tamsin.hp, tamsin.ac, tamsin.spells]).toEqual([13, 15, [{ id: 'grease', uses: 2, dc: 13, level: 1 }]]);
    expect([ilsabet.hp, ilsabet.ac, ilsabet.spells?.map((s) => s.id)]).toEqual([10, 12, ['magicMissile', 'acidArrow']]);
  });
});

describe('initiative', () => {
  it('given equal totals, then the higher modifier goes first, then the higher tie roll', () => {
    const rolls = [10, 3, 7, 1, 10, 18]; // a: total then tie, b, c
    const order = rollInitiative([{ id: 'a', init: 2 }, { id: 'b', init: 5 }, { id: 'c', init: 2 }], { d20: () => rolls.shift()! });
    expect(order).toEqual([{ id: 'b', total: 12 }, { id: 'c', total: 12 }, { id: 'a', total: 12 }]);
  });

  it('given a new battle, then every creature starts flat-footed until its first turn', () => {
    const b = new Battle(new GridMap('t', OPEN), [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }], 5);
    expect(b.current().flatFooted).toBe(false);
    expect(b.units.filter((u) => u.id !== b.current().id).every((u) => u.flatFooted)).toBe(true);
  });
});

describe('movement on the grid', () => {
  it('counts every second diagonal as 2 squares', () => {
    expect(distanceFeet(at(0, 0), at(2, 2))).toBe(15);
    expect(distanceFeet(at(0, 0), at(4, 1))).toBe(20);
  });

  it('charges 2 squares for difficult terrain and 3 on a diagonal', () => {
    const map = new GridMap('t', ['.TT', '.T.', '...']);
    const r = reachable(map, at(0, 0), 6, () => null);
    expect(r.get('1,0')!.cost).toBe(2);
    expect(r.get('1,1')!.cost).toBe(3);
  });

  it('does not cut the corner of a wall', () => {
    const map = new GridMap('t', ['.#', '..']);
    expect(reachable(map, at(0, 0), 1, () => null).has('1,1')).toBe(false);
    expect(reachable(map, at(0, 0), 2, () => null).get('1,1')!.cost).toBe(2);
  });

  it('passes through allies but stops at enemies', () => {
    const map = new GridMap('t', ['....']);
    const r = reachable(map, at(0, 0), 3, (p) => (key(p) === '1,0' ? 'ally' : key(p) === '3,0' ? 'enemy' : null));
    expect([...r.keys()].sort()).toEqual(['0,0', '2,0']);
  });

  it('lets walls block line of sight', () => {
    const map = new GridMap('t', ['.#.', '...']);
    expect(lineOfSight(map, at(0, 0), at(2, 0))).toBe(false);
    expect(lineOfSight(map, at(0, 1), at(2, 1))).toBe(true);
  });
});

describe('3.5e action budget', () => {
  it('given an attack, when the creature moves after it, then the move is allowed and no second attack', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }], [2]);
    const u = b.unit('brannoc');
    b.exec({ t: 'attack', target: 'b', weapon: 0, full: false });
    expect(b.moveOptions(u).size).toBeGreaterThan(1);
    b.exec({ t: 'move', to: at(0, 3) });
    expect(b.canStandard(u)).toBe(false);
  });

  it('given a move, when the creature moves again, then it is a double move with no attack left', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }]);
    const u = b.unit('brannoc');
    b.exec({ t: 'move', to: at(0, 4) });
    expect(b.canMove(u)).toBe(true);
    b.exec({ t: 'move', to: at(3, 4) });
    expect([b.canMove(u), b.canStandard(u)]).toEqual([false, false]);
  });

  it('given a full turn, then a double move reaches twice the speed in one plan', () => {
    const b = rigged(['..........'], [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(9, 0) }]);
    const u = b.unit('brannoc');
    const far = b.doubleMoveOptions(u).get('8,0')!;
    expect(far.mid).toEqual(at(4, 0));
    expect(b.doubleMoveOptions(u).has('3,0')).toBe(false); // one move already reaches it
    b.exec({ t: 'move', to: far.mid });
    b.exec({ t: 'move', to: at(8, 0) });
    expect(u.pos).toEqual(at(8, 0));
  });

  it('given a full attack, then the ghoul bites and claws twice and may still take a 5-foot step', () => {
    const b = rigged(OPEN, [{ def: ghoul, pos: at(1, 1) }, { def: brannoc, pos: at(2, 1) }], [1, 1, 1]);
    b.exec({ t: 'attack', target: 'brannoc', weapon: 0, full: true });
    expect(b.log.filter((l) => l.text.startsWith('G ')).map((l) => l.text.split(' ')[1])).toEqual(['Bite', 'Claw', 'Claw']);
    const g = b.unit('g');
    expect(b.canMove(g)).toBe(false);
    expect(b.stepOptions(g).length).toBeGreaterThan(0);
  });

  it('given a move of any distance, then no 5-foot step is left', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }]);
    b.exec({ t: 'move', to: at(1, 0) });
    expect(b.stepOptions(b.unit('brannoc'))).toEqual([]);
  });

  it('given a 5-foot step, then no other move is left this turn', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }]);
    b.exec({ t: 'step', to: at(1, 1) });
    expect(b.canMove(b.unit('brannoc'))).toBe(false);
    expect(b.canStandard(b.unit('brannoc'))).toBe(true);
  });

  it('given difficult terrain all around, then a 5-foot step is not possible', () => {
    const b = rigged(['TTT', 'T.T', 'TTT'], [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(0, 0) }]);
    expect(b.stepOptions(b.unit('brannoc'))).toEqual([]);
  });

  it('given a move then another command, when undone, then the same dice come out again', () => {
    const setup = [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }];
    const b = new Battle(new GridMap('t', OPEN), setup, 42);
    turnOf(b, 'brannoc');
    const before = b.log.length;
    b.exec({ t: 'attack', target: 'b', weapon: 0, full: false });
    const first = b.log.slice(before);
    const again = b.undo();
    expect(again.canUndo()).toBe(false);
    again.exec({ t: 'attack', target: 'b', weapon: 0, full: false });
    expect(again.log.slice(before)).toEqual(first);
    expect(hash(again.snapshot())).toBe(hash(b.snapshot()));
  });

  it('given an ended turn, then undo cannot reach back into it', () => {
    const b = new Battle(new GridMap('t', OPEN), [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }], 3);
    b.exec({ t: 'end' });
    expect(b.canUndo()).toBe(false);
    expect(() => b.undo()).toThrow(/nothing to undo/);
  });

  it('given a seed and a command list, when replayed, then the state is the same', () => {
    const setup = [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(3, 3) }];
    const b = new Battle(new GridMap('t', OPEN), setup, 9);
    for (let i = 0; i < 6; i++) {
      const u = b.current();
      const t = b.foesOf(u)[0];
      if (b.canAttack(u, t, u.attacks[0])) b.exec({ t: 'attack', target: t.id, weapon: 0, full: false });
      b.exec({ t: 'end' });
    }
    expect(hash(Battle.replay(new GridMap('t', OPEN), setup, 9, b.history).snapshot())).toBe(hash(b.snapshot()));
  });
});

describe('attacks of opportunity', () => {
  it('given a creature leaves a threatened square, then the foe gets one attack of opportunity', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(2, 1) }], [5]);
    expect(b.moveOptions(b.unit('brannoc')).get('1,3')!.provokers).toEqual(['b']);
    b.exec({ t: 'move', to: at(1, 3) });
    expect(aooLines(b)).toHaveLength(1);
    expect(b.unit('b').aooUsed).toBe(1);
  });

  it('given a 5-foot step out of a threatened square, then nobody gets an attack', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(2, 1) }]);
    b.exec({ t: 'step', to: at(0, 1) });
    expect(aooLines(b)).toEqual([]);
  });

  it('given a withdraw, then leaving the start square provokes nothing', () => {
    const b = rigged(OPEN, [{ def: wren, pos: at(1, 1) }, { def: beetle, pos: at(2, 1) }]);
    expect(b.withdrawOptions(b.unit('wren')).get('0,4')!.provokers).toEqual([]);
    b.exec({ t: 'withdraw', to: at(0, 4) });
    expect(aooLines(b)).toEqual([]);
    expect(b.canStandard(b.unit('wren'))).toBe(false);
  });

  it('given a flat-footed foe, then it makes no attack of opportunity', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(2, 1) }]);
    b.unit('b').flatFooted = true;
    expect(b.moveOptions(b.unit('brannoc')).get('1,3')!.provokers).toEqual([]);
    b.exec({ t: 'move', to: at(1, 3) });
    expect(aooLines(b)).toEqual([]);
  });

  it('given the avoid option is off, when the shortest route passes through threat, then the move is allowed and flagged', () => {
    const b = rigged(OPEN, [{ def: wren, pos: at(0, 2) }, { def: beetle, pos: at(2, 1) }], [5]);
    const r = b.moveOptions(b.unit('wren')).get('4,2')!;
    expect(r.cost).toBe(4);
    expect(r.path.map((p) => `${p.x},${p.y}`)).toEqual(['0,2', '1,2', '2,2', '3,2', '4,2']);
    expect(r.provokers).toEqual(['b']);
    b.exec({ t: 'move', to: at(4, 2) });
    expect(b.unit('wren').pos).toEqual(at(4, 2));
    expect(aooLines(b)).toHaveLength(1);
  });

  it('given the avoid option is on, when a route around the threat exists, then the planner takes it and provokes nothing', () => {
    const b = rigged(OPEN, [{ def: wren, pos: at(0, 2) }, { def: beetle, pos: at(2, 1) }]);
    const r = b.moveOptions(b.unit('wren'), true).get('4,2')!;
    expect(r.provokers).toEqual([]);
    expect(r.cost).toBe(5);
    expect(r.path.some((p) => p.y === 1 || (p.y === 2 && p.x >= 1 && p.x <= 3))).toBe(false);
    b.exec({ t: 'move', to: at(4, 2), avoid: true });
    expect(b.unit('wren').pos).toEqual(at(4, 2));
    expect(aooLines(b)).toEqual([]);
  });

  it('given the avoid option is on, when every route provokes, then the move is still allowed and flagged', () => {
    const b = rigged(['.....', '.....', '#####'], [{ def: wren, pos: at(0, 0) }, { def: beetle, pos: at(2, 1) }]);
    const r = b.moveOptions(b.unit('wren'), true).get('4,0')!;
    expect(r).toBeDefined();
    expect(r.provokers).toEqual(['b']);
  });

  it('given a shot from a threatened square, then the shooter provokes first', () => {
    const b = rigged(OPEN, [{ def: wren, pos: at(1, 1) }, { def: beetle, pos: at(2, 1) }], [5, 10]);
    expect(b.forecast(b.unit('wren'), b.unit('b'), b.unit('wren').attacks[0], false).provokes).toEqual(['b']);
    b.exec({ t: 'attack', target: 'b', weapon: 0, full: false });
    const texts = b.log.map((l) => l.text);
    expect(texts.findIndex((t) => t.startsWith('Attack of opportunity'))).toBeLessThan(texts.findIndex((t) => t.startsWith('Wren Longbow')));
  });

  it('given a shooter next to a ghoul, when the ghoul\'s attack of opportunity paralyzes the shooter, then the log says the attack is lost and the target takes no harm', () => {
    const b = rigged(OPEN, [{ def: wren, pos: at(1, 1) }, { def: ghoul, pos: at(2, 1) }, { def: beetle, pos: at(4, 4) }], [17, 1]);
    const hp = b.unit('b').hp;
    b.exec({ t: 'attack', target: 'b', weapon: 0, full: false });
    const texts = b.log.map((l) => l.text);
    expect(b.unit('wren').paralyzedRounds).toBeGreaterThan(0);
    expect(texts).toContain('Wren is paralyzed and loses the attack with the Longbow');
    expect(texts.some((t) => t.startsWith('Wren Longbow'))).toBe(false);
    expect(b.unit('b').hp).toBe(hp);
  });

  it('given a full attack from a threatened square, when the attack of opportunity paralyzes the shooter, then the log says the full attack is lost', () => {
    const b = rigged(OPEN, [{ def: wren, pos: at(1, 1) }, { def: ghoul, pos: at(2, 1) }, { def: beetle, pos: at(4, 4) }], [17, 1]);
    b.exec({ t: 'attack', target: 'b', weapon: 0, full: true });
    expect(b.log.map((l) => l.text)).toContain('Wren is paralyzed and loses the full attack with the Longbow');
  });

  it('given a shooter next to a ghoul, when the attack of opportunity misses, then no lost-attack line is logged', () => {
    const b = rigged(OPEN, [{ def: wren, pos: at(1, 1) }, { def: ghoul, pos: at(2, 1) }, { def: beetle, pos: at(4, 4) }], [2]);
    b.exec({ t: 'attack', target: 'b', weapon: 0, full: false });
    expect(b.log.map((l) => l.text).some((t) => t.includes('loses the'))).toBe(false);
  });

  it('given a wall corner between two diagonal squares, then the foe does not threaten across it', () => {
    const b = rigged(['.#', '..'], [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 1) }]);
    expect(b.threatensSquare(b.unit('b'), at(0, 0))).toBe(false);
    expect(b.provokersAt(b.unit('brannoc'), at(0, 0))).toEqual([]);
  });

  it('a foe makes one attack of opportunity a round; Combat Reflexes adds one per point of Dex bonus', () => {
    const afterOne = (def: typeof beetle) => {
      const b = rigged(OPEN, [{ def: brannoc, pos: at(1, 1) }, { def, pos: at(2, 1) }, { def: wren, pos: at(1, 2) }], [5]);
      b.exec({ t: 'move', to: at(0, 4) });
      expect(b.unit('b').aooUsed).toBe(1);
      return b.provokersAt(b.unit('wren'), at(1, 2));
    };
    expect(afterOne(beetle)).toEqual([]);
    expect(afterOne({ ...beetle, feats: ['Combat Reflexes'], dexMod: 1 })).toEqual(['b']);
  });
});

describe('casting in melee', () => {
  it('given a hit while casting, when the Concentration check fails, then the spell is lost and used up', () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }], [19, 1]);
    b.exec({ t: 'cast', spell: 'magicMissile', at: at(1, 0) });
    expect(b.log.some((l) => l.text.includes('the spell is lost'))).toBe(true);
    expect(b.unit('ilsabet').spells![0].uses).toBe(5);
    expect(b.unit('b').hp).toBe(4);
  });

  it('given a hit while casting, when the Concentration check passes, then the missiles fly', () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }], [12, 20, 20]);
    b.exec({ t: 'cast', spell: 'magicMissile', at: at(1, 0) });
    expect(b.log.filter((l) => l.text.includes('force (Magic Missile)'))).toHaveLength(2);
  });

  it('given a hit while casting, then the Concentration DC is 10 + damage + spell level', () => {
    const dcFor = (level: number) => {
      const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }], [19, 1]);
      b.unit('ilsabet').spells![0].level = level;
      const hpBefore = b.unit('ilsabet').hp;
      b.exec({ t: 'cast', spell: 'magicMissile', at: at(1, 0) });
      const dmg = hpBefore - b.unit('ilsabet').hp;
      const line = b.log.find((l) => l.text.includes('Concentration'));
      const dc = Number(/vs DC (\d+)/.exec(line?.text ?? '')?.[1]);
      return { dmg, dc };
    };
    const low = dcFor(0);
    const high = dcFor(4);
    expect(low.dmg).toBeGreaterThan(0);
    expect(low.dc).toBe(10 + low.dmg);
    expect(high.dc).toBe(10 + high.dmg + 4);
  });
});

describe('attack rolls', () => {
  it('given a target whose AC the total cannot reach, when the d20 shows a natural 20, then the attack still hits', () => {
    const b = rigged(OPEN, [{ def: beetle, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }], [20, 1]);
    b.unit('brannoc').ac = 99;
    const r = b.resolve(b.unit('b'), b.unit('brannoc'), b.unit('b').attacks[0]);
    expect(r.natural).toBe(20);
    expect(r.total).toBeLessThan(r.targetAc);
    expect(r.hit).toBe(true);
    expect(r.damage).toBeGreaterThan(0);
  });

  it('given a target the total would hit, when the d20 shows a natural 1, then the attack misses', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }], [1]);
    b.unit('b').ac = -50;
    const r = b.resolve(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[0]);
    expect(r.natural).toBe(1);
    expect(r.total).toBeGreaterThanOrEqual(r.targetAc);
    expect(r.hit).toBe(false);
    expect(b.unit('b').hp).toBe(b.unit('b').maxHp);
  });

  it('given a total exactly equal to the AC, then the attack hits; one less misses', () => {
    for (const [roll, hit] of [[10, true], [9, false]] as const) {
      const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }], [roll]);
      const u = b.unit('brannoc');
      const t = b.unit('b');
      const a = u.attacks[0];
      // Set the beetle's AC so that a roll of 10 exactly meets it.
      t.ac += 10 + total(stack(b.attackBonuses(u, t, a))) - total(stack(b.acBonuses(t, a, u.pos)));
      const r = b.resolve(u, t, a);
      expect(r.total - r.targetAc).toBe(roll - 10);
      expect(r.hit).toBe(hit);
    }
  });

  it('given a hit whose dice and modifier add up to less than 1, then it still deals 1 damage', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }], [18]);
    const t = b.unit('b');
    t.ac = 0;
    const weak = { ...b.unit('brannoc').attacks[0], dmgMod: -30 };
    const r = b.resolve(b.unit('brannoc'), t, weak);
    expect(r.hit).toBe(true);
    expect(r.damage).toBe(1);
    expect(t.hp).toBe(t.maxHp - 1);
  });

  it('confirms a longsword critical on 19 and doubles the dice', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }], [19, 15]);
    b.unit('g').type = 'humanoid';
    const r = b.resolve(b.unit('brannoc'), b.unit('g'), b.unit('brannoc').attacks[0]);
    expect(r.critConfirmed).toBe(true);
    expect(r.damageRolls).toHaveLength(2);
  });

  it('never crits undead and gives them no sneak attack damage', () => {
    const b = rigged(OPEN, [{ def: pell, pos: at(0, 1) }, { def: ghoul, pos: at(1, 1) }, { def: brannoc, pos: at(2, 1) }], [20, 20]);
    const r = b.resolve(b.unit('pell'), b.unit('g'), b.unit('pell').attacks[0]);
    expect(r.mods.map((m) => m.label)).toContain('Flanking');
    expect(r.critThreat).toBe(false);
    expect(r.sneak).toBeUndefined();
  });

  it('adds sneak attack against a flanked beetle', () => {
    const b = rigged(OPEN, [{ def: pell, pos: at(0, 1) }, { def: beetle, pos: at(1, 1) }, { def: brannoc, pos: at(2, 1) }], [15]);
    expect(b.resolve(b.unit('pell'), b.unit('b'), b.unit('pell').attacks[0]).sneak).toHaveLength(2);
  });

  it('adds sneak attack against a flat-footed beetle at the start of the battle', () => {
    const b = rigged(OPEN, [{ def: pell, pos: at(0, 1) }, { def: beetle, pos: at(1, 1) }], [15]);
    b.unit('b').flatFooted = true;
    const r = b.resolve(b.unit('pell'), b.unit('b'), b.unit('pell').attacks[0]);
    expect(r.targetAc).toBe(16);
    expect(r.sneak).toHaveLength(2);
  });

  it('loses a hit to undergrowth concealment on 20 or less', () => {
    const b = rigged(['.T'], [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }], [18], [20]);
    const r = b.resolve(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[0]);
    expect(r.hit).toBe(false);
    expect(r.missChance).toEqual({ chance: 20, roll: 20 });
  });

  it('paralyzes on a failed Fortitude save and makes the target helpless', () => {
    const b = rigged(OPEN, [{ def: ghoul, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }], [17, 1]);
    const r = b.resolve(b.unit('g'), b.unit('brannoc'), b.unit('g').attacks[0]);
    expect(r.paralysis?.paralyzed).toBe(true);
    expect(b.unit('brannoc').paralyzedRounds).toBeGreaterThanOrEqual(2);
    expect(total(b.acBonuses(b.unit('brannoc'), b.unit('g').attacks[0], at(0, 0)))).toBe(18 - 1 - 5);
    expect(b.attackBonuses(b.unit('g'), b.unit('brannoc'), b.unit('g').attacks[0]).map((m) => m.label)).toContain('Helpless target');
  });

  it('given a ghoul hit and a failed save roll, then an elf is not paralyzed but a human is', () => {
    const elf = { ...brannoc, id: 'elfy', name: 'Elfy', short: 'Elfy', race: 'Elf' };
    const elfB = rigged(OPEN, [{ def: ghoul, pos: at(0, 0) }, { def: elf, pos: at(1, 0) }], [17, 1]);
    const er = elfB.resolve(elfB.unit('g'), elfB.unit('elfy'), elfB.unit('g').attacks[0]);
    expect(er.hit).toBe(true);
    expect(elfB.unit('elfy').down).toBe(false);
    expect(er.paralysis?.immune).toBe(true);
    expect(er.paralysis?.paralyzed).toBe(false);
    expect(elfB.unit('elfy').paralyzedRounds).toBe(0);
    expect(er.text).toContain('immune to paralysis');

    const humanB = rigged(OPEN, [{ def: ghoul, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }], [17, 1]);
    expect(humanB.unit('brannoc').race).not.toBe('Elf');
    const hr = humanB.resolve(humanB.unit('g'), humanB.unit('brannoc'), humanB.unit('g').attacks[0]);
    expect(hr.hit).toBe(true);
    expect(hr.paralysis?.paralyzed).toBe(true);
    expect(humanB.unit('brannoc').paralyzedRounds).toBeGreaterThan(0);
  });

  it('applies the range penalty and Point Blank Shot', () => {
    const row = ['..............'];
    const b = rigged(row, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(13, 0) }]);
    const far = b.attackBonuses(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[1]);
    expect(far).toContainEqual(expect.objectContaining({ label: 'Range', value: -4 }));
    expect(far.map((m) => m.label)).not.toContain('Point Blank Shot');
    const near = rigged(row, [{ def: wren, pos: at(0, 0) }, { def: beetle, pos: at(5, 0) }]);
    expect(near.attackBonuses(near.unit('wren'), near.unit('b'), near.unit('wren').attacks[0])).toContainEqual(expect.objectContaining({ label: 'Point Blank Shot', value: 1 }));
    // Point Blank Shot damage: +1 within 30 ft. (6 squares), none beyond.
    const minDmg = (x: number) => { const r = rigged(row, [{ def: wren, pos: at(0, 0) }, { def: beetle, pos: at(x, 0) }]); return r.forecast(r.unit('wren'), r.unit('b'), r.unit('wren').attacks[0], false).min; };
    expect(minDmg(6) - minDmg(7)).toBe(1);
  });

  it('given Cleave, when Brannoc drops a beetle, then he swings at the next one', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }, { def: beetle2, pos: at(0, 1) }], [15, 15]);
    b.rng.die = (sides) => sides;
    b.exec({ t: 'attack', target: 'b', weapon: 0, full: false });
    expect([b.unit('b').down, b.unit('b2').down]).toEqual([true, true]);
    expect(b.log.some((l) => l.text.includes('Longsword (Cleave)'))).toBe(true);
  });
});

describe('Power Attack (D-228)', () => {
  it('takes up to the base attack bonus off the roll and adds it to damage, twice with a two-handed weapon', () => {
    const b = rigged(OPEN, [{ def: gorza, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: beetle, pos: at(0, 1) }]);
    const f = (id: string, p: number) => b.forecast(b.unit(id), b.unit('b'), b.unit(id).attacks[0], false, p);
    expect([f('gorza', 2).bonus - f('gorza', 0).bonus, f('gorza', 2).max - f('gorza', 0).max]).toEqual([-2, 4]); // greataxe
    expect([f('brannoc', 2).bonus - f('brannoc', 0).bonus, f('brannoc', 2).max - f('brannoc', 0).max]).toEqual([-2, 2]); // longsword
    expect(b.powerAttackMax(b.unit('gorza'), b.unit('gorza').attacks[0])).toBe(3);
    expect(b.powerAttackMax(b.unit('gorza'), b.unit('gorza').attacks[1])).toBe(0); // javelin: melee only
    expect(b.powerAttackMax(b.unit('b'), b.unit('b').attacks[0])).toBe(0); // no feat
    expect(() => b.exec({ t: 'attack', target: 'b', weapon: 0, full: false, power: 4 })).toThrow(/Power Attack/);
  });

  it('picks the trade with the most average damage: points against a soft foe, none against a hard one', () => {
    const b = rigged(OPEN, [{ def: gorza, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }, { def: { ...beetle2, ac: 26 }, pos: at(0, 1) }]);
    const g = b.unit('gorza');
    expect(b.bestPower(g, b.unit('b'), g.attacks[0], false)).toBeGreaterThan(0);
    expect(b.bestPower(g, b.unit('b2'), g.attacks[0], false)).toBe(0);
  });
});

describe('casting defensively and Combat Casting (D-229)', () => {
  it('provokes nothing, rolls Concentration against DC 15 + spell level, and Combat Casting adds +4', () => {
    const cast = (d20: number, def = ilsabet) => {
      const b = rigged(OPEN, [{ def, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }], [d20]);
      b.exec({ t: 'cast', spell: 'magicMissile', at: at(1, 0), defensive: true });
      return b;
    };
    const kept = cast(5); // 5 + 7 Concentration + 4 Combat Casting = 16 vs DC 16
    expect(['magicMissile', 'acidArrow'].map((id) => kept.defensiveCast(kept.unit('ilsabet'), id as 'acidArrow').dc)).toEqual([16, 17]); // spell level 1 and 2
    expect(aooLines(kept)).toEqual([]);
    expect(kept.log.filter((l) => l.text.includes('force (Magic Missile)'))).toHaveLength(2);
    const plain = cast(5, { ...ilsabet, feats: ilsabet.feats.filter((f) => f !== 'Combat Casting') }); // 12 vs DC 16
    expect(plain.log.some((l) => l.text.includes('the spell is lost'))).toBe(true);
    expect(plain.unit('ilsabet').spells![0].uses).toBe(5);
    expect(aooLines(plain)).toEqual([]);
  });
});

describe('forecast', () => {
  it('says what the d20 needs and the chance, as "needs N+ (P%)"', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }]);
    expect(b.forecast(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[0], false).odds).toBe('needs 9+ (60%)');
  });

  it('takes concealment off the chance', () => {
    const b = rigged(['.T'], [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }]);
    expect(b.forecast(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[0], false).odds).toBe('needs 9+ (48%)');
  });

  it('keeps a natural 1 a miss and a natural 20 a hit', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }]);
    const t = b.unit('b');
    t.ac = 5;
    expect(b.forecast(b.unit('brannoc'), t, b.unit('brannoc').attacks[0], false).odds).toBe('needs 2+ (95%)');
    t.ac = 40;
    expect(b.forecast(b.unit('brannoc'), t, b.unit('brannoc').attacks[0], false).odds).toBe('needs 20+ (5%)');
  });

  it('counts the attacks in a full attack', () => {
    const b = rigged(OPEN, [{ def: wren, pos: at(0, 0) }, { def: beetle, pos: at(4, 0) }]);
    expect(b.forecast(b.unit('wren'), b.unit('b'), b.unit('wren').attacks[0], true).attacks).toBe(2);
  });
});

describe('typed bonuses', () => {
  it('stack penalties, dodge and untyped bonuses but only the best of one type; circumstance only from different sources; wall cover not with soft cover', () => {
    expect(total([bonus('a', 2, 'morale'), bonus('b', 1, 'morale'), bonus('c', 1, 'dodge'), bonus('d', 1, 'dodge'), bonus('e', -2), bonus('f', -1)]), 'best of one type').toBe(1);
    expect(total([bonus('a', 2, 'circumstance', 'x'), bonus('b', 2, 'circumstance', 'x'), bonus('c', 1, 'circumstance', 'y')]), 'circumstance sources').toBe(3);
    expect(stack([bonus('Cover', 4, 'cover', 'wall'), bonus('Soft cover', 4, 'cover', 'creatures')]), 'cover types').toHaveLength(1);
  });
});

describe('cover and high ground', () => {
  it('given a wall under the target, then a ranged attack sees +4 cover', () => {
    const rows = ['.....', '...#.', '.....'];
    const map = new GridMap('t', rows);
    expect(lineOfSight(map, at(0, 1), at(3, 0))).toBe(true);
    expect(hasCover(map, at(0, 1), at(3, 0), (p) => map.blocksSight(p))).toBe(true);
    const b = rigged(rows, [{ def: wren, pos: at(0, 1) }, { def: beetle, pos: at(3, 0) }]);
    expect(b.forecast(b.unit('wren'), b.unit('b'), b.unit('wren').attacks[0], false).acMods).toContainEqual(expect.objectContaining({ label: 'Cover', value: 4 }));
  });

  it('given a creature in the way, then a ranged attack sees soft cover and a melee attack does not', () => {
    const b = rigged(['.....'], [{ def: wren, pos: at(0, 0) }, { def: beetle, pos: at(2, 0) }, { def: brannoc, pos: at(1, 0) }]);
    const shot = b.forecast(b.unit('wren'), b.unit('b'), b.unit('wren').attacks[0], false);
    expect(shot.acMods.map((m) => m.label)).toContain('Soft cover');
    expect(shot.mods.map((m) => m.label)).not.toContain('Into melee'); // Precise Shot
    const swing = b.forecast(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[0], false);
    expect(swing.acMods.map((m) => m.label)).not.toContain('Soft cover');
  });

  it('given the attacker on a hill, then melee gets +1 for higher ground', () => {
    const b = rigged(['^.'], [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }]);
    expect(b.attackBonuses(b.unit('brannoc'), b.unit('b'), b.unit('brannoc').attacks[0])).toContainEqual(expect.objectContaining({ label: 'Higher ground', value: 1 }));
  });
});

describe('doors and objects', () => {
  it('given a closed door, then it blocks sight and moves until opened with a move action', () => {
    const b = rigged(['.+..'], [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(3, 0) }]);
    const u = b.unit('brannoc');
    expect(b.canAttack(u, b.unit('b'), u.attacks[1])).toBe(false);
    expect(b.moveOptions(u).has('2,0')).toBe(false);
    b.exec({ t: 'door', at: at(1, 0) });
    expect(b.map.terrainId(at(1, 0))).toBe('doorOpen');
    expect(b.canAttack(u, b.unit('b'), u.attacks[1])).toBe(true);
    expect(b.budget.move).toBe(false);
    expect(b.moveOptions(u).has('2,0')).toBe(true);
  });

  it('given a palisade, then each hit loses its hardness and the last one leaves rubble', () => {
    const b = rigged(['.w.'], [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(2, 0) }], [20]);
    b.rng.die = (sides) => sides; // longsword 8 + 2 = 10, minus hardness 5
    b.objectHp.set('1,0', 5);
    b.exec({ t: 'smash', at: at(1, 0), weapon: 0 });
    expect(b.log.some((l) => l.text.includes('10 - hardness 5 = 5'))).toBe(true);
    expect(b.map.terrainId(at(1, 0))).toBe('rubble');
  });

  it('given a prone creature, then standing up is a move action that provokes', () => {
    const b = rigged(OPEN, [{ def: beetle, pos: at(1, 0) }, { def: brannoc, pos: at(0, 0) }], [2]);
    const u = b.unit('b');
    u.prone = true;
    b.exec({ t: 'standUp' });
    expect(aooLines(b)).toHaveLength(1);
    expect(u.prone).toBe(false);
    expect(b.budget.move).toBe(false);
  });
});

describe('spells and alchemist\'s fire', () => {
  it('given Grease on a beetle, when the save fails, then it falls prone and the squares cost double', () => {
    const b = rigged(OPEN, [{ def: tamsin, pos: at(0, 0) }, { def: beetle, pos: at(3, 3) }], [5]);
    b.exec({ t: 'cast', spell: 'grease', at: at(2, 2) });
    expect(b.unit('b').prone).toBe(true);
    expect([...b.fields.keys()].sort()).toEqual(['2,2', '2,3', '3,2', '3,3']);
    expect(b.enterCost(at(2, 2))).toBe(2);
    const mods = b.acBonuses(b.unit('b'), b.unit('tamsin').attacks[0], at(2, 3));
    expect(mods).toContainEqual(expect.objectContaining({ label: 'Prone', value: -4 }));
    expect(b.acBonuses(b.unit('b'), b.unit('tamsin').attacks[1], at(0, 0))).toContainEqual(expect.objectContaining({ label: 'Prone', value: 4 }));
  });

  it('given Grease on a beetle, when the save roll plus Reflex exactly equals the DC, then it saves; one less fails', () => {
    for (const [off, prone] of [[0, false], [-1, true]] as const) {
      const ref = rigged(OPEN, [{ def: tamsin, pos: at(0, 0) }, { def: beetle, pos: at(3, 3) }]).unit('b').ref;
      const dc = tamsin.spells![0].dc;
      const roll = dc - ref + off;
      expect(roll).toBeGreaterThan(1);
      expect(roll).toBeLessThan(20);
      const b = rigged(OPEN, [{ def: tamsin, pos: at(0, 0) }, { def: beetle, pos: at(3, 3) }], [roll]);
      b.exec({ t: 'cast', spell: 'grease', at: at(2, 2) });
      expect(b.unit('b').prone).toBe(prone);
      expect(b.log.some((l) => l.text.includes(`vs DC ${dc}, ${prone ? 'failed' : 'saved'}`))).toBe(true);
    }
  });

  it('given Grease, then it lasts 3 rounds', () => {
    const b = rigged(OPEN, [{ def: tamsin, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }]);
    b.exec({ t: 'cast', spell: 'grease', at: at(2, 2) });
    for (let i = 0; i < 6; i++) b.exec({ t: 'end' });
    expect(b.fields.size).toBe(0);
  });

  it("given Melf's Acid Arrow on a ghoul, when the ranged touch hits, then 2d4 acid now and 2d4 at the start of its next turn (caster level 3)", () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: ghoul, pos: at(4, 4) }], [19]);
    b.exec({ t: 'cast', spell: 'acidArrow', at: at(4, 4) });
    const t = b.unit('g');
    expect(b.log.some((l) => l.text.includes("Melf's Acid Arrow (scroll)") || l.text.includes("casts Melf's Acid Arrow"))).toBe(true);
    expect(b.log.some((l) => /touch AC \d+, hit/.test(l.text))).toBe(true);
    expect(b.log.filter((l) => l.text.includes("acid (Melf's Acid Arrow)"))).toHaveLength(1);
    expect(t.acidRounds).toBe(1);
    b.exec({ t: 'end' });
    expect(b.current().id).toBe('g');
    expect(b.log.filter((l) => l.text.includes("acid (Melf's Acid Arrow)"))).toHaveLength(2);
    expect(t.acidRounds).toBe(0);
  });

  it("given Melf's Acid Arrow, when the ranged touch misses, then no acid at all", () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: ghoul, pos: at(4, 4) }], [1]);
    b.exec({ t: 'cast', spell: 'acidArrow', at: at(4, 4) });
    expect(b.log.some((l) => l.text.includes('acid'))).toBe(false);
    expect(b.unit('g').acidRounds).toBe(0);
  });

  it('given Magic Missile, then two missiles hit without an attack roll', () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: ghoul, pos: at(4, 0) }]);
    b.exec({ t: 'cast', spell: 'magicMissile', at: at(4, 0) });
    expect(b.log.filter((l) => l.text.includes('force (Magic Missile)'))).toHaveLength(2);
    expect(b.unit('g').hp).toBeLessThanOrEqual(13 - 4);
  });

  it('given Magic Missile, then the missiles follow caster level: 1, 2, 3, 4, then at most 5 (D-343)', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20].map(missileCount)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5]);
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: { ...ghoul, hp: 99 }, pos: at(4, 0) }]);
    b.unit('ilsabet').spells![0].cl = 7;
    b.exec({ t: 'cast', spell: 'magicMissile', at: at(4, 0) });
    expect(b.log.filter((l) => l.text.includes('force (Magic Missile)'))).toHaveLength(4);
  });

  it('given a direct hit with alchemist\'s fire, then 1d6 now, 1d6 next turn and 1 splash next to it', () => {
    const b = rigged(['.....', '.....'], [{ def: pell, pos: at(0, 0) }, { def: ghoul, pos: at(3, 0) }, { def: beetle, pos: at(4, 0) }], [15]);
    b.exec({ t: 'throw', at: at(3, 0) });
    expect(b.log.some((l) => l.text.includes('direct hit'))).toBe(true);
    expect(b.unit('b').hp).toBe(3);
    expect(b.unit('g').burning).toBe(true);
    expect(b.unit('pell').alchemistsFire).toBe(1);
  });
});
