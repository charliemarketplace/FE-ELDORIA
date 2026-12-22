import { describe, expect, it } from 'vitest';
import { autoBattle } from '../src/rules/ai';
import { Battle } from '../src/rules/battle';
import { GridMap } from '../src/rules/grid';
import { at, brannoc, ghoul } from './helpers';
import { monster, GHOUL } from '../src/data/roster';

// A hall on the west and a room on the east behind a wall with one closed door at 8,2.
const ROOMS = [
  '..........#.....',
  '..........#.....',
  '..........+.....',
  '..........#.....',
  '..........#.....',
];
const g2 = monster(GHOUL, 'g2', 'Ghoul', 'G2');
const g3 = monster(GHOUL, 'g3', 'Ghoul', 'G3');

function battle(seed = 1): Battle {
  return new Battle(new GridMap('rooms', ROOMS), [
    { def: brannoc, pos: at(1, 2) },
    { def: ghoul, pos: at(2, 2) },
    { def: g2, pos: at(13, 1), pod: 'east' },
    { def: g3, pos: at(13, 3), pod: 'east' },
  ], seed);
}

describe('hidden groups (D-347)', () => {
  it('a dormant pod is hidden from the heroes, takes no turns and threatens nothing', () => {
    const b = battle();
    const g = b.unit('g2');
    expect(g.dormant).toBe(true);
    expect(b.foesOf(b.unit('brannoc')).map((f) => f.id)).toEqual(['g']);
    expect(b.hiddenFoes().map((f) => f.id)).toEqual(['g2', 'g3']);
    expect(b.threatensSquare(g, at(12, 1))).toBe(false);
    for (let i = 0; i < 12; i++) {
      expect(['g2', 'g3']).not.toContain(b.current().id);
      b.exec({ t: 'end' });
      if (!b.hiddenFoes().length) break;
    }
  });

  it('the battle is not won while a pod sleeps', () => {
    const b = battle();
    b.unit('g').hp = 0;
    b.unit('g').down = true;
    expect(b.outcome()).toBeNull();
  });

  it('a pod wakes, all members at once, when a member sees a hero within 60 ft.', () => {
    const b = new Battle(new GridMap('open', ['................', '................', '................']), [
      { def: brannoc, pos: at(1, 1) },
      { def: g2, pos: at(10, 1), pod: 'p' },
      { def: g3, pos: at(15, 2), pod: 'p' },
    ], 3);
    expect(b.unit('g2').dormant).toBe(false); // 45 ft. away, in sight
    expect(b.unit('g3').dormant).toBe(false); // 70 ft. away, but its pod woke
    const far = new Battle(new GridMap('open', ['................', '................', '................']), [
      { def: brannoc, pos: at(0, 1) }, { def: g2, pos: at(14, 1), pod: 'p' },
    ], 3);
    expect(far.unit('g2').dormant).toBe(true); // 70 ft.
  });

  it('a pod wakes when a member is hurt', () => {
    const b = battle();
    b.unit('g3').hp -= 1;
    b.exec({ t: 'end' });
    expect(b.unit('g2').dormant).toBe(false);
    expect(b.unit('g3').dormant).toBe(false);
    expect(b.log.some((l) => /wake, hurt/.test(l.text))).toBe(true);
  });

  it('noise behind a closed door: a Listen roll at the start of each round against DC 0 +1 per 2 squares +10', () => {
    const b = battle(5);
    b.rng.d20 = () => 20;
    while (b.current().id !== 'brannoc') b.exec({ t: 'end' });
    b.exec({ t: 'attack', target: 'g', weapon: 0, full: false });
    while (b.hiddenFoes().length && b.round < 3) b.exec({ t: 'end' });
    expect(b.hiddenFoes().length).toBe(0);
    expect(b.log.some((l) => /Listen 20/.test(l.text) && /hears the fight/.test(l.text))).toBe(true);
  });

  it('on the AI, a hero opens the door to search the room, and a pod that woke behind a door comes out: no fight stalls', () => {
    const out = new Set<string>();
    for (let seed = 1; seed <= 10; seed++) out.add(autoBattle(battle(seed), 40));
    expect(out.has('draw')).toBe(false);
    expect(out.has('haterades')).toBe(true);
  });

  it('a battle without pods uses no extra dice', () => {
    const a = new Battle(new GridMap('rooms', ROOMS), [{ def: brannoc, pos: at(1, 2) }, { def: ghoul, pos: at(3, 2) }], 9);
    const s = a.rng.getState();
    a.exec({ t: 'end' });
    expect(a.rng.getState()).toBe(s);
  });
});
