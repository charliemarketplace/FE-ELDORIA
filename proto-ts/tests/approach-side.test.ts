import { describe, expect, it } from 'vitest';
import { approachOptions, planCommands, planTap } from '../src/game/tapPlan';
import { adjacent, distanceFeet } from '../src/rules/grid';
import { at, beetle, brannoc, ilsabet, OPEN, rigged } from './helpers';

// D-272: Attack on a foe out of reach walks to the nearest square from which the chosen weapon or spell reaches it.
describe('attack walks to the nearest square in reach', () => {
  const opts = { mode: 'move' as const, weapon: 0, avoid: false };

  it('melee: the nearest square next to the foe, then the attack', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(3, 3) }]);
    const u = b.current();
    const all = approachOptions(b, u, b.unit('b'), 0, opts);
    for (const w of all) expect(adjacent(w.to, at(3, 3))).toBe(true);
    for (let i = 1; i < all.length; i++) expect(all[i].feet).toBeGreaterThanOrEqual(all[i - 1].feet);
    const pl = planTap(b, u, at(3, 3), opts)!;
    expect(pl).toMatchObject({ kind: 'attack', approach: { to: all[0].to, feet: all[0].feet } });
    const cmds = planCommands(b, u, pl, { avoid: false, full: true });
    expect(cmds[0]).toMatchObject({ t: 'move', to: all[0].to, path: all[0].path });
    for (const c of cmds) b.exec(c);
    expect(b.unit('brannoc').pos).toEqual(all[0].to);
    expect(b.log.some((l) => l.text.startsWith('Brannoc ') && l.text.includes(': d20 '))).toBe(true);
  });

  it('ranged: a javelin with no line of sight walks to the nearest square that has one', () => {
    const rows = ['.......', '.#.....', '.#.....', '.#.....', '.......'];
    const b = rigged(rows, [{ def: brannoc, pos: at(0, 2) }, { def: beetle, pos: at(5, 2) }]);
    const u = b.current();
    const javelin = { ...opts, weapon: 1 };
    expect(b.canAttack(u, b.unit('b'), u.attacks[1])).toBe(false);
    const pl = planTap(b, u, at(5, 2), javelin)!;
    expect(pl).toMatchObject({ kind: 'attack', weapon: 1 });
    const w = pl.kind === 'attack' ? pl.approach! : null;
    expect(w).toBeTruthy();
    expect(b.canAttack(u, b.unit('b'), u.attacks[1], w!.to)).toBe(true);
    expect(w!.feet).toBe(approachOptions(b, u, b.unit('b'), 1, javelin)[0].feet);
  });

  it('a spell out of range or sight: walk into range, then cast', () => {
    const rows = ['.......', '.#.....', '.#.....', '.#.....', '.......'];
    const b = rigged(rows, [{ def: ilsabet, pos: at(0, 2) }, { def: beetle, pos: at(5, 2) }]);
    const u = b.current();
    const spell = { mode: 'spell' as const, weapon: 0, avoid: false, spell: 'magicMissile' as const };
    const pl = planTap(b, u, at(5, 2), spell)!;
    expect(pl).toMatchObject({ kind: 'cast', spell: 'magicMissile', at: at(5, 2), area: [at(5, 2)] });
    const w = pl.kind === 'cast' ? pl.approach! : null;
    expect(w).toBeTruthy();
    expect(distanceFeet(w!.to, at(5, 2))).toBeLessThanOrEqual(130);
    for (const c of planCommands(b, u, pl, { avoid: false, full: true })) b.exec(c);
    expect(b.unit('ilsabet').pos).toEqual(w!.to);
    expect(b.log.some((l) => l.text.includes('casts Magic Missile'))).toBe(true);
  });

  it('no walk when the foe is already in reach', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(2, 2) }]);
    expect(planTap(b, b.current(), at(2, 2), opts)).toEqual({ kind: 'attack', target: 'b', weapon: 0 });
  });
});
