import { describe, expect, it } from 'vitest';
import { edgeFrame, pickVariant, tileFrames, type TileSet } from '../src/game/tilePick';

const SET: TileSet = {
  grass: { variants: [['grass/0', 6], ['grass/1', 1], ['grass/2', 1]] },
  water: { variants: [['water/0', 1]], edge: { prefix: 'water/edge-', same: ['bridge'] } },
};

/** A map from rows of letters: g grass, w water, b bridge. */
const grid = (rows: string[]) => (x: number, y: number): string | null => {
  const c = rows[y]?.[x];
  return c === undefined ? null : ({ g: 'grass', w: 'water', b: 'bridge' } as Record<string, string>)[c];
};

describe('tile frames', () => {
  it('picks the same variant for a square on every call, and uses every variant somewhere', () => {
    const seen = new Set<string>();
    for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
      const v = pickVariant(SET.grass, x, y);
      expect(pickVariant(SET.grass, x, y)).toBe(v);
      seen.add(v);
    }
    expect(seen).toEqual(new Set(['grass/0', 'grass/1', 'grass/2']));
  });

  it('weights the variants', () => {
    let common = 0;
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) if (pickVariant(SET.grass, x, y) === 'grass/0') common++;
    expect(common / 1600).toBeGreaterThan(0.65);
    expect(common / 1600).toBeLessThan(0.85);
  });

  it('marks the sides that meet other ground', () => {
    const at = grid(['ggg', 'gww', 'gww']);
    // (1,1): grass to the north and west.
    expect(edgeFrame('water', SET.water.edge!, 1, 1, at)).toBe('water/edge-9-0');
    // (2,2): water all round, grass only on the far diagonal: no edge.
    expect(edgeFrame('water', SET.water.edge!, 2, 2, at)).toBeNull();
  });

  it('marks a corner only where both of its sides are the same ground', () => {
    const at = grid(['gww', 'www', 'www']);
    expect(edgeFrame('water', SET.water.edge!, 1, 1, at)).toBe('water/edge-0-8');
  });

  it('draws no edge toward a bridge or the map border', () => {
    const at = grid(['wbw', 'www']);
    expect(edgeFrame('water', SET.water.edge!, 0, 0, at)).toBeNull();
    expect(edgeFrame('water', SET.water.edge!, 1, 1, at)).toBeNull();
  });

  it('gives null for an id with no tiles', () => {
    expect(tileFrames(SET, 'lava', 0, 0, () => null)).toBeNull();
    expect(tileFrames(null, 'grass', 0, 0, () => null)).toBeNull();
    expect(tileFrames(SET, 'grass', 3, 4, () => null)?.edge).toBeNull();
  });
});
