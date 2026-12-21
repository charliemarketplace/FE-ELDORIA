import { describe, expect, it } from 'vitest';
import { actLabel, heroActs, nextAct } from '../src/game/actionBar';
import { noStepReason, planCommands, planTap, type Plan } from '../src/game/tapPlan';
import type { Battle } from '../src/rules/battle';
import { aooLines, at, beetle, brannoc, ghoul, ilsabet, OPEN, rigged } from './helpers';

/** What a tap on (x, y) plans for the creature whose turn it is. */
const tap = (b: Battle, x: number, y: number) => planTap(b, b.current(), at(x, y), { mode: 'move', weapon: 0, avoid: false });
/** Confirm a plan: run its commands, full attack on when it helps (the battle screen's default). */
const go = (b: Battle, pl: Plan) => {
  for (const c of planCommands(b, b.current(), pl, { avoid: false, full: true })) b.exec(c);
};
const swings = (b: Battle, who: string) => b.log.filter((l) => l.text.startsWith(`${who} `) && l.text.includes(': d20 ')).length;

describe('a tap on the battle map', () => {
  it('on a foe next to the hero: attacks where the hero stands', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(2, 2) }]);
    const pl = tap(b, 2, 2)!;
    expect(pl).toEqual({ kind: 'attack', target: 'b', weapon: 0 });
    go(b, pl);
    expect(b.unit('brannoc').pos).toEqual(at(1, 1));
    expect(swings(b, 'Brannoc')).toBe(1);
  });

  it('on a foe a move away: walks next to it and attacks, in one plan (it used to say "out of reach")', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(3, 0) }]);
    const pl = tap(b, 3, 0)!;
    expect(pl).toMatchObject({ kind: 'attack', target: 'b', approach: { kind: 'move', to: at(2, 0) } });
    go(b, pl);
    expect(b.unit('brannoc').pos).toEqual(at(2, 0));
    expect(swings(b, 'Brannoc')).toBe(1);
  });

  it('one square away: a 5-foot step that provokes nothing; after a move the same tap is a move that provokes', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(2, 1) }]);
    const pl = tap(b, 0, 1)!;
    expect(pl.kind).toBe('step');
    go(b, pl);
    expect(b.unit('brannoc').pos).toEqual(at(0, 1));
    expect(aooLines(b)).toEqual([]);

    const moved = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(2, 2) }]);
    moved.exec({ t: 'move', to: at(1, 1) });
    expect(tap(moved, 0, 1)).toMatchObject({ kind: 'move', provokers: ['b'] });
    expect(noStepReason(moved, moved.current(), at(0, 1))).toMatch(/already moved/);
  });

  it('full attack: in place and after a 5-foot step; one attack after a move', () => {
    const fight = (gx: number, bx: number) => {
      const b = rigged(OPEN, [{ def: ghoul, pos: at(gx, 1) }, { def: brannoc, pos: at(bx, 1) }]);
      const pl = tap(b, bx, 1)!;
      go(b, pl);
      return [pl.kind === 'attack' ? pl.approach?.kind ?? 'none' : pl.kind, swings(b, 'G')];
    };
    expect(fight(1, 2)).toEqual(['none', 3]); // bite, claw, claw
    expect(fight(0, 2)).toEqual(['step', 3]);
    expect(fight(0, 3)).toEqual(['move', 1]);
  });
});

describe('spells and the action bar (D-257)', () => {
  const opts = (mode: 'move' | 'spell', spell?: 'magicMissile' | 'acidArrow') => ({ mode, weapon: 0, avoid: false, spell });

  it('given Magic Missile picked, when the player taps a foe next to the caster, then it casts at that foe', () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }]);
    expect(planTap(b, b.current(), at(1, 0), opts('spell', 'magicMissile'))).toMatchObject({ kind: 'cast', spell: 'magicMissile', at: at(1, 0) });
  });

  it('given a spell picked, when the player taps an open square, then the hero walks there first and the spell stays picked', () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }]);
    const pl = planTap(b, b.current(), at(0, 2), opts('spell', 'magicMissile'));
    expect(pl).toMatchObject({ kind: 'move', to: at(0, 2) });
  });

  it('given no weapon reaches a foe, when the caster has Magic Missile ready, then a tap on the foe casts it', () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }]);
    const u = b.current();
    u.attacks = u.attacks.filter((a) => a.mode === 'melee');
    b.budget.move = false;
    expect(planTap(b, u, at(4, 4), opts('move'))).toMatchObject({ kind: 'cast', spell: 'magicMissile' });
  });

  it('lists each weapon, Power Attack where the hero has it, each ready spell, and cycles through them', () => {
    const caster = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }]);
    const u = caster.current();
    const acts = heroActs(caster, u);
    expect(acts.filter((a) => a.kind === 'spell').map((a) => (a.kind === 'spell' ? a.id : ''))).toEqual(['magicMissile', 'acidArrow']);
    expect(nextAct(acts, acts[acts.length - 1])).toEqual(acts[0]);
    expect(nextAct(acts, acts[0], -1)).toEqual(acts[acts.length - 1]);
    expect(actLabel(u, { kind: 'spell', id: 'magicMissile' })).toMatch(/Magic Missile ×\d+ · 130 ft\. · 2 × 1d4\+1, never misses/);

    const fighter = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }]);
    const f = fighter.current();
    const fa = heroActs(fighter, f);
    expect(fa.some((a) => a.kind === 'weapon' && a.power)).toBe(true);
    expect(actLabel(f, fa[0])).toMatch(/^⚔ Longsword · next to you · \+\d+ to hit, 1d8\+\d ▸$/);
  });
});
