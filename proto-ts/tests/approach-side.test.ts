import { describe, expect, it } from 'vitest';
import { approachAt, approachOptions, nextApproach, planCommands, planTap, type Plan } from '../src/game/tapPlan';
import { adjacent, key } from '../src/rules/grid';
import { at, beetle, brannoc, OPEN, rigged } from './helpers';

// D-272: an attack that needs a walk first can come from any open side of the foe; up and down on the pad pick it.
describe('approach side', () => {
  const opts = { mode: 'move' as const, weapon: 0, avoid: false };

  it('lists each square next to the foe once, the safest first', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(3, 3) }]);
    const u = b.current();
    const all = approachOptions(b, u, b.unit('b'), 0, opts);
    expect(all.length).toBeGreaterThan(1);
    expect(new Set(all.map((w) => key(w.to))).size).toBe(all.length);
    for (const w of all) expect(adjacent(w.to, at(3, 3))).toBe(true);
    const pl = planTap(b, u, at(3, 3), opts)!;
    expect(pl.kind === 'attack' && pl.approach?.to).toEqual(all[0].to);
  });

  it('cycles round the foe and back to the first side', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(3, 3) }]);
    const u = b.current();
    const n = approachOptions(b, u, b.unit('b'), 0, opts).length;
    const first = planTap(b, u, at(3, 3), opts)!;
    let pl: Plan = first;
    const seen = new Set<string>();
    for (let i = 0; i < n; i++) {
      pl = nextApproach(b, u, pl, opts, 1)!;
      expect(pl.kind === 'attack' && pl.approach?.picked).toBe(true);
      if (pl.kind === 'attack' && pl.approach) seen.add(key(pl.approach.to));
    }
    expect(seen.size).toBe(n);
    expect(pl.kind === 'attack' && pl.approach?.to).toEqual(first.kind === 'attack' && first.approach?.to);
    // -1 undoes +1.
    const there = nextApproach(b, u, first, opts, 1)!;
    expect(nextApproach(b, u, there, opts, -1)).toMatchObject({ approach: { to: first.kind === 'attack' ? first.approach?.to : null } });
  });

  it('the hero walks to the picked side by the previewed path and attacks', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(3, 3) }]);
    const u = b.current();
    const first = planTap(b, u, at(3, 3), opts)!;
    const all = approachOptions(b, u, b.unit('b'), 0, opts);
    const last = all[all.length - 1];
    expect(last.to).not.toEqual(all[0].to);
    const far = approachAt(b, u, first, opts, last.to)!;
    expect(far).not.toBeNull();
    const to = far.kind === 'attack' ? far.approach!.to : null;
    const cmds = planCommands(b, u, far, { avoid: false, full: true });
    expect(cmds[0]).toMatchObject({ t: 'move', to, path: far.kind === 'attack' ? far.approach!.path : [] });
    for (const c of cmds) b.exec(c);
    expect(b.unit('brannoc').pos).toEqual(to);
    expect(b.log.some((l) => l.text.startsWith('Brannoc ') && l.text.includes(': d20 '))).toBe(true);
  });

  it('no side to pick when the foe is already in reach, or with a bow', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(2, 2) }]);
    const u = b.current();
    const pl = planTap(b, u, at(2, 2), opts)!;
    expect(nextApproach(b, u, pl, opts, 1)).toBeNull();
    expect(approachAt(b, u, pl, opts, at(3, 3))).toBeNull();
  });
});
