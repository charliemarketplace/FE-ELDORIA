import { describe, expect, it } from 'vitest';
import { goRoundPlan, planCommands, planTap } from '../src/game/tapPlan';
import { at, beetle, brannoc, rigged } from './helpers';

// D-264: a move takes the shortest route; when that route provokes, the preview offers a route round.
describe('Go round', () => {
  // Brannoc (speed 20 ft.) at (1,4); the beetle at (4,4) threatens x 3..5, y 3..5.
  const setup = () => rigged(Array(9).fill('.........'), [{ def: brannoc, pos: at(1, 4) }, { def: beetle, pos: at(4, 4) }]);
  const opts = { mode: 'move' as const, weapon: 0, avoid: false };

  it('the direct route provokes; going round reaches the same square with no attack of opportunity', () => {
    const b = setup();
    const u = b.current();
    const pl = planTap(b, u, at(4, 5), opts)!;
    expect(pl).toMatchObject({ kind: 'move', provokers: ['b'] });
    const alt = goRoundPlan(b, u, pl)!;
    expect(alt).toMatchObject({ kind: 'move', to: at(4, 5), provokers: [], goRound: true, feet: 20 });
    expect(alt).not.toHaveProperty('mid');
    expect(goRoundPlan(b, u, alt)).toBeNull();
  });

  it('the route round runs with avoid on and its own path, and the hero takes no attack', () => {
    const b = setup();
    const u = b.current();
    const alt = goRoundPlan(b, u, planTap(b, u, at(4, 5), opts)!)!;
    const cmds = planCommands(b, u, alt, { avoid: false, full: false });
    expect(cmds).toEqual([{ t: 'move', to: at(4, 5), avoid: true, path: alt.kind === 'move' ? alt.path : [] }]);
    for (const c of cmds) b.exec(c);
    expect(b.unit('brannoc').pos).toEqual(at(4, 5));
    expect(b.log.some((l) => /attack of opportunity/i.test(l.text))).toBe(false);
  });

  it('a double move that provokes gets a double move round', () => {
    const b = setup();
    const u = b.current();
    const pl = planTap(b, u, at(5, 4), opts)!;
    expect(pl).toMatchObject({ kind: 'move', provokers: ['b'] });
    expect(pl).toHaveProperty('mid');
    expect(goRoundPlan(b, u, pl)).toMatchObject({ goRound: true, provokers: [], mid: expect.anything() });
  });

  it('a move that provokes nothing, or a step, offers nothing', () => {
    const b = setup();
    const u = b.current();
    expect(goRoundPlan(b, u, planTap(b, u, at(1, 1), opts)!)).toBeNull();
    expect(goRoundPlan(b, u, planTap(b, u, at(2, 4), opts)!)).toBeNull();
  });
});
