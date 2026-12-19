/**
 * Acceptance checks for the battle grid and the fights (docs/acceptance.md, questions 2, 3 and 14).
 * Each describe names the question it answers.
 */
import { describe, expect, it } from 'vitest';
import { FIELD_BATTLES, startFieldBattle } from '../src/rpg/battles';
import { startingBag, suggestedParty } from '../src/rpg/character';
import type { Party } from '../src/rpg/types';
import { autoBattle } from '../src/rules/ai';
import type { Battle } from '../src/rules/battle';
import { footprint, GridMap, key, Pos, reachable, spaceFits, walkPath } from '../src/rules/grid';
import { squaresOf } from '../src/rules/units';
import { Rng } from '../src/rules/rng';
import { DEFAULT_SEED, FIGHTS, FightId, newBattle } from '../src/scenario';

/** A random map from open ground, rough ground, walls and water, so paths have to go round things. */
function randomMap(rng: Rng, n: number): GridMap {
  const pick = (): string => {
    const r = rng.next();
    return r < 0.55 ? '.' : r < 0.7 ? 'T' : r < 0.8 ? '^' : r < 0.9 ? '#' : '~';
  };
  const w = 4 + rng.die(10);
  const h = 4 + rng.die(10);
  return new GridMap(`random ${n}`, Array.from({ length: h }, () => Array.from({ length: w }, pick).join('')));
}

/** Every live creature stands on its own passable squares (all 4 or 9 of a big one's, D-332). One line per problem. */
function standing(b: Battle): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const u of b.living()) {
    for (const p of squaresOf(u)) {
      if (!b.map.passable(p)) out.push(`${u.id} stands on ${b.map.terrainId(p)} at ${key(p)}`);
      if (seen.has(key(p))) out.push(`two creatures share ${key(p)}`);
      seen.add(key(p));
    }
  }
  return out;
}

const party = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};

describe('Q2: movement on seeded random maps', () => {
  it('never crosses a wall, cuts a blocked corner or spends more than the budget, and agrees with the hand-picked route cost', () => {
    const rng = new Rng(20261217);
    for (let n = 0; n < 300; n++) {
      const map = randomMap(rng, n);
      const open = [...map.squares()].filter((p) => map.passable(p));
      if (!open.length) continue;
      const start = open[Math.floor(rng.next() * open.length)];
      const budget = 1 + rng.die(8);
      const reach = reachable(map, start, budget, () => null);
      expect(reach.has(key(start)), `map ${n}: the start square`).toBe(true);
      for (const [k, r] of reach) {
        const where = `map ${n} start ${key(start)} budget ${budget} square ${k}`;
        expect(r.cost, where).toBeLessThanOrEqual(budget);
        expect(key(r.path[0]), where).toBe(key(start));
        expect(key(r.path[r.path.length - 1]), where).toBe(k);
        for (let i = 1; i < r.path.length; i++) {
          const a: Pos = r.path[i - 1];
          const c: Pos = r.path[i];
          expect(map.passable(c), `${where}: step ${i} enters ${map.terrainId(c)}`).toBe(true);
          const dx = c.x - a.x;
          const dy = c.y - a.y;
          expect(Math.max(Math.abs(dx), Math.abs(dy)), `${where}: step ${i} jumps`).toBe(1);
          if (dx && dy) expect(map.passable({ x: a.x + dx, y: a.y }) && map.passable({ x: a.x, y: a.y + dy }), `${where}: step ${i} cuts a corner`).toBe(true);
        }
        if (r.path.length > 1) expect(walkPath(map, r.path, budget, { blocked: () => null })?.cost, where).toBe(r.cost);
      }
    }
  });

  it('moves a Large (2 x 2) or Huge (3 x 3) creature only where its whole space fits, corners included (D-332)', () => {
    const rng = new Rng(20261219);
    for (let n = 0; n < 200; n++) {
      const map = randomMap(rng, n);
      const size = 2 + (n % 2);
      const open = [...map.squares()].filter((p) => spaceFits(map, p, size));
      if (!open.length) continue;
      const start = open[Math.floor(rng.next() * open.length)];
      const budget = 1 + rng.die(8);
      const reach = reachable(map, start, budget, { blocked: () => null, size });
      for (const [k, r] of reach) {
        const where = `map ${n} size ${size} start ${key(start)} square ${k}`;
        expect(r.cost, where).toBeLessThanOrEqual(budget);
        for (let i = 1; i < r.path.length; i++) {
          const a: Pos = r.path[i - 1];
          const c: Pos = r.path[i];
          expect(footprint(c, size).every((q) => map.passable(q)), `${where}: step ${i} puts the space on a wall or water`).toBe(true);
          const dx = c.x - a.x, dy = c.y - a.y;
          if (dx && dy) expect(spaceFits(map, { x: a.x + dx, y: a.y }, size) && spaceFits(map, { x: a.x, y: a.y + dy }, size), `${where}: step ${i} cuts a corner`).toBe(true);
        }
        if (r.path.length > 1) expect(walkPath(map, r.path, budget, { blocked: () => null, size })?.cost, where).toBe(r.cost);
      }
    }
  });
});

describe('Q3: every fight loads and plays', () => {
  it('builds each prototype fight and plays one round with every creature on its own passable square', () => {
    for (const id of Object.keys(FIGHTS) as FightId[]) {
      const b = newBattle(DEFAULT_SEED, id);
      expect(standing(b), `${id} at the start`).toEqual([]);
      autoBattle(b, 1);
      expect(standing(b), `${id} after round 1`).toEqual([]);
    }
  });

  it('builds each field battle for a new party and plays one round with every creature on its own passable square', () => {
    for (const id of Object.keys(FIELD_BATTLES)) {
      const b = startFieldBattle(id, party(), 'normal', DEFAULT_SEED);
      expect(new Set(b.living().map((u) => u.side)).size, `${id} has two sides`).toBeGreaterThanOrEqual(2);
      expect(standing(b), `${id} at the start`).toEqual([]);
      autoBattle(b, 1);
      expect(standing(b), `${id} after round 1`).toEqual([]);
    }
  });
});

describe('Q14: a fight with no graphics is fast', () => {
  it('plays each prototype fight to its end in under 1 s', () => {
    for (const id of Object.keys(FIGHTS) as FightId[]) {
      newBattle(DEFAULT_SEED, id); // warm up the code once
      const t = performance.now();
      const b = newBattle(DEFAULT_SEED, id);
      autoBattle(b);
      const ms = performance.now() - t;
      expect(b.outcome(), `${id} ends`).not.toBeNull();
      expect(ms, `${id} took ${ms.toFixed(0)} ms`).toBeLessThan(1000);
    }
  });
});
