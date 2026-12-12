import { describe, expect, it } from 'vitest';
import { extendTrail, trailTo } from '../src/game/route';
import { planCommands, planTap } from '../src/game/tapPlan';
import { at, beetle, brannoc, OPEN, rigged } from './helpers';

// D-261: the player can draw the hero's route with the d-pad cursor or a drag that starts on the hero.
describe('drawing a route', () => {
  it('grows square by square, cuts a loop and fills a jump with king steps', () => {
    let t = [at(0, 0)];
    t = extendTrail(t, at(1, 0));
    t = extendTrail(t, at(1, 1));
    t = extendTrail(t, at(1, 0)); // back onto the route: the loop goes
    expect(t).toEqual([at(0, 0), at(1, 0)]);
    expect(extendTrail([at(0, 0)], at(3, 1))).toEqual([at(0, 0), at(1, 1), at(2, 1), at(3, 1)]);
    expect(trailTo([at(0, 0), at(1, 0)], at(0, 0), at(1, 0))).toEqual([at(0, 0), at(1, 0)]);
    expect(trailTo([at(0, 0), at(1, 0)], at(0, 0), at(2, 0))).toBeNull();
  });
});

describe('a drawn route in battle (rules unchanged)', () => {
  // Brannoc (speed 20 ft., 4 squares) at (0,0); the beetle at (2,3) threatens x 1..3, y 2..4.
  const setup = () => rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(2, 3) }]);
  const opts = (trail: ReturnType<typeof at>[] | null) => ({ mode: 'move' as const, weapon: 0, avoid: false, trail });

  it('a legal drawn route is the plan, with its own cost and attacks of opportunity', () => {
    const b = setup();
    const own = [at(0, 0), at(1, 1), at(2, 2), at(3, 1)];
    expect(planTap(b, b.current(), at(3, 1), opts(null))).toMatchObject({ kind: 'move', provokers: [] });
    const pl = planTap(b, b.current(), at(3, 1), opts(own));
    expect(pl).toMatchObject({ kind: 'move', route: true, path: own, provokers: ['b'], feet: 20 });
    const cmds = planCommands(b, b.current(), pl!, { avoid: false, full: true });
    expect(cmds).toEqual([{ t: 'move', to: at(3, 1), avoid: false, path: own }]);
  });

  it('the hero walks the drawn route: it costs the diagonal 1, 2, 1 and provokes where it leaves a threatened square', () => {
    const b = setup();
    b.exec({ t: 'move', to: at(3, 1), path: [at(0, 0), at(1, 1), at(2, 2), at(3, 1)] });
    expect(b.unit('brannoc').pos).toEqual(at(3, 1));
    expect(b.log.some((l) => l.text.includes('moves 20 ft.'))).toBe(true);
  });

  it('a route too long for one move, through a foe or over a square twice is not a plan; the game route stands', () => {
    const b = setup();
    const u = b.current();
    expect(b.pathReach(u, [at(0, 0), at(0, 1), at(0, 2), at(0, 3), at(0, 4), at(1, 4)])).toBeNull();
    expect(b.pathReach(u, [at(0, 0), at(1, 1), at(2, 2), at(2, 3)])).toBeNull();
    expect(b.pathReach(u, [at(0, 0), at(1, 0), at(0, 0), at(1, 0)])).toBeNull();
    expect(planTap(b, u, at(1, 4), opts([at(0, 0), at(0, 1), at(0, 2), at(0, 3), at(0, 4), at(1, 4)]))).not.toHaveProperty('route');
    expect(() => b.exec({ t: 'move', to: at(1, 4), path: [at(0, 0), at(0, 1), at(0, 2), at(0, 3), at(0, 4), at(1, 4)] })).toThrow(/route/);
  });
});
