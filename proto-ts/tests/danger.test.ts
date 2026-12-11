/**
 * Danger area (tap a foe that is out of reach): every square that foe could hit in melee on its next turn,
 * after one move action. It must match what the foe can really do when its turn comes.
 */
import { describe, expect, it } from 'vitest';
import { hasCover, key, neighbors } from '../src/rules/grid';
import { at, beetle, brannoc, ghoul, rigged, turnOf } from './helpers';

const ROW = (s: string, n = 3) => Array.from({ length: n }, () => s);

describe('danger area of a foe', () => {
  it('reaches one move plus one square, and no further', () => {
    const b = rigged(ROW('....................'), [{ def: brannoc, pos: at(19, 0) }, { def: ghoul, pos: at(0, 1) }]);
    const g = b.unit('g');
    const sq = b.speedSquares(g);
    const d = b.dangerFrom(g);
    expect(d.has(key(at(sq + 1, 1)))).toBe(true);
    expect(d.has(key(at(sq + 2, 1)))).toBe(false);
  });

  it('walls stop it: nothing behind a wall the foe cannot walk round', () => {
    const rows = ['....#....', '....#....', '....#....'];
    const b = rigged(rows, [{ def: brannoc, pos: at(8, 0) }, { def: ghoul, pos: at(1, 1) }]);
    const d = b.dangerFrom(b.unit('g'));
    for (const k of d) expect(Number(k.split(',')[0])).toBeLessThan(4);
    expect(d.has(key(at(3, 1)))).toBe(true);
    // Nor across a wall corner: a stuck ghoul cannot strike round the corner of the wall beside it.
    const c = rigged(['...', '.#.', '...'], [{ def: brannoc, pos: at(2, 2) }, { def: ghoul, pos: at(0, 1) }]);
    c.unit('g').stuck = true;
    const dc = c.dangerFrom(c.unit('g'));
    expect([dc.has(key(at(0, 0))), dc.has(key(at(1, 0)))]).toEqual([true, false]);
  });

  it('a downed or paralyzed foe is no danger', () => {
    const b = rigged(ROW('.........'), [{ def: brannoc, pos: at(8, 0) }, { def: ghoul, pos: at(1, 1) }]);
    const g = b.unit('g');
    g.paralyzedRounds = 2;
    expect(b.dangerFrom(g).size).toBe(0);
    g.paralyzedRounds = 0;
    g.down = true;
    expect(b.dangerFrom(g).size).toBe(0);
  });

  it('matches what the foe can really reach when its turn comes', () => {
    const rows = ['..........', '...#~~....', '...#..T...', '..........', '....^^....'];
    const b = rigged(rows, [{ def: brannoc, pos: at(0, 0) }, { def: beetle, pos: at(7, 3) }]);
    const foe = b.unit('b');
    const before = b.dangerFrom(foe);
    turnOf(b, 'b');
    const real = new Set<string>();
    for (const r of b.moveOptions(foe).values()) {
      const from = r.path[r.path.length - 1];
      for (const p of neighbors(from)) if (b.map.inBounds(p) && b.map.passable(p) && !hasCover(b.map, from, p, (q) => b.map.blocksSight(q), true)) real.add(key(p));
    }
    expect([...before].sort()).toEqual([...real].sort());
  });
});
