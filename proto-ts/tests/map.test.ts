import { describe, expect, it } from 'vitest';
import { GRAVEWATCH_FORD, MAPS } from '../src/data/maps';
import { SCENARIO_UNITS } from '../src/data/roster';
import { FIGHTS } from '../src/scenario';
import { GridMap, key, neighbors, Pos } from '../src/rules/grid';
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
  it('is 16 x 12 squares', () => {
    expect([GRAVEWATCH_FORD.width, GRAVEWATCH_FORD.height]).toEqual([16, 12]);
  });

  it('refuses a map with an unknown or missing square', () => {
    expect(() => new GridMap('bad', ['..', '.?'])).toThrow(/unknown terrain/);
    expect(() => new GridMap('short', ['...', '..'])).toThrow(/row 1/);
  });

  it('starts every unit of every fight on its own passable square', () => {
    for (const [id, fight] of Object.entries(FIGHTS)) {
      const seen = new Set<string>();
      for (const { def, pos } of fight.units) {
        expect(GRAVEWATCH_FORD.passable(pos), `${id}: ${def.short} at ${key(pos)}`).toBe(true);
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

  it('has a palisade with a closed door around the graveyard', () => {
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
