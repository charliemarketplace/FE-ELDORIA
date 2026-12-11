import { describe, expect, it } from 'vitest';
import { GRAVEWATCH_FORD } from '../src/data/maps';
import { SCENARIO_UNITS } from '../src/data/roster';
import { GridMap, key } from '../src/rules/grid';
import { TERRAIN } from '../src/rules/terrain';

describe('Gravewatch Ford map', () => {
  it('is 16 x 12 squares', () => {
    expect([GRAVEWATCH_FORD.width, GRAVEWATCH_FORD.height]).toEqual([16, 12]);
  });

  it('gives every square a known terrain', () => {
    let count = 0;
    for (const p of GRAVEWATCH_FORD.squares()) {
      expect(TERRAIN[GRAVEWATCH_FORD.terrainId(p)], key(p)).toBeDefined();
      count++;
    }
    expect(count).toBe(16 * 12);
  });

  it('refuses a map with an unknown or missing square', () => {
    expect(() => new GridMap('bad', ['..', '.?'])).toThrow(/unknown terrain/);
    expect(() => new GridMap('short', ['...', '..'])).toThrow(/row 1/);
  });

  it('starts every unit on its own passable square', () => {
    const seen = new Set<string>();
    for (const { def, pos } of SCENARIO_UNITS) {
      expect(GRAVEWATCH_FORD.passable(pos), `${def.short} at ${key(pos)}`).toBe(true);
      expect(seen.has(key(pos)), `${def.short} shares ${key(pos)}`).toBe(false);
      seen.add(key(pos));
    }
  });

  it('keeps the bridge as the only dry crossing of the river', () => {
    const crossings = [];
    for (let y = 0; y < GRAVEWATCH_FORD.height; y++) {
      if (GRAVEWATCH_FORD.passable({ x: 7, y }) && GRAVEWATCH_FORD.passable({ x: 8, y })) crossings.push(y);
    }
    expect(crossings).toEqual([5]);
  });
});
