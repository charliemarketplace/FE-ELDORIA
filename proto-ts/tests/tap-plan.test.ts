import { describe, expect, it } from 'vitest';
import { noStepReason, planCommands, planTap, type Plan } from '../src/game/tapPlan';
import type { Battle } from '../src/rules/battle';
import { aooLines, at, beetle, brannoc, ghoul, OPEN, rigged } from './helpers';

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
