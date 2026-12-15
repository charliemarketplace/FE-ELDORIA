import { describe, expect, it } from 'vitest';
import {
  CRYPT_HERO_SQUARES, CRYPT_MUMMY_SQUARE, FORD_SHALLOWS, GRAVEWATCH_CRYPT, GRAVEWATCH_FORD, MAPS, SHALLOWS_FOE_SQUARES, SHALLOWS_HERO_SQUARES,
} from '../src/data/maps';
import { SCENARIO_UNITS } from '../src/data/roster';
import { FIGHTS } from '../src/scenario';
import { GridMap, key, lineOfSight, neighbors, Pos } from '../src/rules/grid';
import { TERRAIN } from '../src/rules/terrain';
import { Battle } from '../src/rules/battle';

/** Squares reachable on foot from a start square, with every door open. */
function flood(map: GridMap, start: Pos): Set<string> {
  const open = (p: Pos) => map.inBounds(p) && (map.passable(p) || !!map.terrain(p).door);
  const seen = new Set([key(start)]);
  const stack = [start];
  while (stack.length) {
    const p = stack.pop()!;
    for (const n of neighbors(p)) if (open(n) && !seen.has(key(n))) {
      seen.add(key(n));
      stack.push(n);
    }
  }
  return seen;
}

describe.each(MAPS.map((m) => [m.name, m] as const))('map %s', (_name, map) => {
  it('gives every square a known terrain with sane costs', () => {
    let count = 0;
    for (const p of map.squares()) {
      const t = TERRAIN[map.terrainId(p)];
      expect(t, key(p)).toBeDefined();
      expect(t.passable ? t.cost >= 1 && Number.isFinite(t.cost) : t.cost === Infinity, `${key(p)} ${t.id}`).toBe(true);
      if (t.object) expect(TERRAIN[t.object.breaksTo].passable, `${t.id} breaks into open ground`).toBe(true);
      if (t.burnsTo) expect(TERRAIN[t.burnsTo].passable, `${t.id} burns into open ground`).toBe(true);
      count++;
    }
    expect(count).toBe(map.width * map.height);
  });

  it('lets every open square be reached from every other one (doors opened)', () => {
    const open = [...map.squares()].filter((p) => map.passable(p) || map.terrain(p).door);
    const reach = flood(map, open[0]);
    for (const p of open) expect(reach.has(key(p)), key(p)).toBe(true);
  });
});

describe('Gravewatch Ford', () => {
  it('refuses a map with an unknown or missing square', () => {
    expect(() => new GridMap('bad', ['..', '.?'])).toThrow(/unknown terrain/);
    expect(() => new GridMap('short', ['...', '..'])).toThrow(/row 1/);
  });

  it('starts every unit of every fight on its own passable square of that fight\'s map', () => {
    for (const [id, fight] of Object.entries(FIGHTS)) {
      const seen = new Set<string>();
      for (const { def, pos } of fight.units) {
        expect(fight.map.passable(pos), `${id}: ${def.short} at ${key(pos)}`).toBe(true);
        expect(seen.has(key(pos)), `${id}: ${def.short} shares ${key(pos)}`).toBe(false);
        seen.add(key(pos));
      }
    }
  });

  it('keeps the bridge as the only dry crossing of the river', () => {
    const crossings = [];
    for (let y = 0; y < GRAVEWATCH_FORD.height; y++) {
      if (GRAVEWATCH_FORD.passable({ x: 7, y }) && GRAVEWATCH_FORD.passable({ x: 8, y })) crossings.push(y);
    }
    expect(crossings).toEqual([5]);
  });

  it('is 16 x 12 squares and has a palisade with a closed door around the graveyard', () => {
    expect([GRAVEWATCH_FORD.width, GRAVEWATCH_FORD.height]).toEqual([16, 12]);
    expect([0, 2, 4].map((y) => GRAVEWATCH_FORD.terrainId({ x: 11, y }))).toEqual(['woodwall', 'woodwall', 'woodwall']);
    expect(GRAVEWATCH_FORD.terrainId({ x: 11, y: 3 })).toBe('doorClosed');
  });

  it('given the start of the fight, when Tamsin moves to the shed, then she can open its door in the same turn with her second action', () => {
    const b = new Battle(GRAVEWATCH_FORD.clone(), SCENARIO_UNITS, 1);
    b.turnIndex = b.order.indexOf('tamsin');
    const door = { x: 2, y: 9 };
    expect(b.map.terrainId(door)).toBe('doorClosed');
    const tamsin = b.unit('tamsin');
    expect(b.moveOptions(tamsin).has('3,9')).toBe(true);
    b.exec({ t: 'move', to: { x: 3, y: 9 } });
    expect(b.doorAt(tamsin, door)).toBe(true);
    b.exec({ t: 'door', at: door });
    expect(b.map.terrainId(door)).toBe('doorOpen');
    expect(b.canStandard(tamsin)).toBe(false); // the door is a move action: it used her standard action
    expect(GRAVEWATCH_FORD.terrainId(door)).toBe('doorClosed');
  });
});

describe('Gravewatch Crypt', () => {
  it('is 15 x 12 squares, the mummy waits on the dais, and the party starts on the stair', () => {
    expect([GRAVEWATCH_CRYPT.width, GRAVEWATCH_CRYPT.height]).toEqual([15, 12]);
    expect(GRAVEWATCH_CRYPT.terrainId(CRYPT_MUMMY_SQUARE)).toBe('dais');
    expect(GRAVEWATCH_CRYPT.terrainId({ x: 7, y: 1 })).toBe('coffin');
    for (const p of CRYPT_HERO_SQUARES) expect(p.y, key(p)).toBeGreaterThanOrEqual(10);
    expect(new Set(CRYPT_HERO_SQUARES.map(key)).size).toBe(CRYPT_HERO_SQUARES.length);
  });

  it('lets the mummy see down the arch lane but not past the stone screen: west of the lane the stair is hidden from its despair', () => {
    const seen = CRYPT_HERO_SQUARES.filter((p) => lineOfSight(GRAVEWATCH_CRYPT, p, CRYPT_MUMMY_SQUARE));
    expect(seen.map(key).sort()).toEqual(['10,11', '7,11', '8,10', '9,10']);
    for (let y = 7; y <= 9; y++) expect(lineOfSight(GRAVEWATCH_CRYPT, { x: 2, y }, CRYPT_MUMMY_SQUARE), `2,${y}`).toBe(false);
  });

  it('has fuel for a fire and higher ground on both sides', () => {
    const ids = [...GRAVEWATCH_CRYPT.squares()].map((p) => GRAVEWATCH_CRYPT.terrainId(p));
    expect(ids.filter((t) => TERRAIN[t].flammable).length).toBeGreaterThanOrEqual(10);
    const coffins = [...GRAVEWATCH_CRYPT.squares()].filter((p) => GRAVEWATCH_CRYPT.terrainId(p) === 'coffin');
    expect(coffins.some((p) => p.x < 7)).toBe(true);
    expect(coffins.some((p) => p.x > 7)).toBe(true);
  });
});

describe('Ford Shallows', () => {
  it('puts the party west and the beetles east of the river, with the road and the shallows beside it as the ways across', () => {
    for (const p of SHALLOWS_HERO_SQUARES) expect(FORD_SHALLOWS.passable(p) && p.x < 5, key(p)).toBe(true);
    for (const p of SHALLOWS_FOE_SQUARES) expect(FORD_SHALLOWS.passable(p) && p.x > 7, key(p)).toBe(true);
    const crossings = [];
    for (let y = 0; y < FORD_SHALLOWS.height; y++) if ([5, 6, 7].every((x) => FORD_SHALLOWS.passable({ x, y }))) crossings.push(y);
    expect(crossings).toEqual([3, 4, 5]);
    expect(FORD_SHALLOWS.terrainId({ x: 6, y: 4 })).toBe('road');
    expect([3, 5].map((y) => FORD_SHALLOWS.terrainId({ x: 6, y }))).toEqual(['shallows', 'shallows']);
  });
});
