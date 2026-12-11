import { describe, expect, it } from 'vitest';
import { MUMMY, monster } from '../src/data/roster';
import { takeAiTurn } from '../src/rules/ai';
import { Battle } from '../src/rules/battle';
import { FIGHTS, newBattle, nextFight } from '../src/scenario';
import { at, brannoc, ilsabet, OPEN, pell, rigged } from './helpers';

const mummy = monster(MUMMY, 'm', 'Mummy', 'M');
const WIDE = ['............', '............', '............'];

/** Log lines written since index i. */
const since = (b: Battle, i: number): string[] => b.log.slice(i).map((l) => l.text);

/** Clear what the real dice did before the test's own dice took over. */
function fresh(b: Battle): number {
  for (const u of b.units) {
    u.despairFaced = [];
    u.paralyzedRounds = 0;
  }
  return b.log.length;
}

describe('SRD mummy', () => {
  it('given a weapon hit on the mummy, then DR 5/- takes 5 off the damage and the log says so', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: mummy, pos: at(1, 0) }], [19]);
    const m = b.unit('m');
    const r = b.resolve(b.unit('brannoc'), m, b.unit('brannoc').attacks[0]);
    expect(r.hit).toBe(true);
    expect(r.reduced).toBe(Math.min(5, r.damage + r.reduced!));
    expect(m.hp).toBe(55 - r.damage);
    expect(r.text).toContain('stopped by DR 5/-');
  });

  it('given the forecast against the mummy, then its damage range is 5 lower', () => {
    const b = rigged(OPEN, [{ def: brannoc, pos: at(0, 0) }, { def: mummy, pos: at(1, 0) }]);
    const a = b.unit('brannoc').attacks[0];
    const f = b.forecast(b.unit('brannoc'), b.unit('m'), a, false);
    expect(f.max).toBe(a.dice.count * a.dice.sides + a.dmgMod - 5);
  });

  it('given Magic Missile on the mummy, then DR does not stop force damage', () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: mummy, pos: at(4, 0) }]);
    const i = fresh(b);
    b.exec({ t: 'cast', spell: 'magicMissile', at: at(4, 0) });
    const dealt = since(b, i).map((t) => /^M takes (\d+) force/.exec(t)).filter(Boolean).reduce((s, m) => s + Number(m![1]), 0);
    expect(dealt).toBeGreaterThan(0);
    expect(b.unit('m').hp).toBe(55 - dealt);
  });

  it('given alchemist\'s fire on the mummy, then it takes half again as much fire damage', () => {
    const b = rigged(OPEN, [{ def: pell, pos: at(0, 0) }, { def: mummy, pos: at(3, 0) }], [19]);
    const i = fresh(b);
    b.exec({ t: 'throw', at: at(3, 0) });
    const line = since(b, i).find((t) => t.startsWith('M takes') && t.includes('vulnerable to fire'))!;
    const [, dmg, base] = /M takes (\d+) fire damage \((\d+) \+50%/.exec(line)!;
    expect(Number(dmg)).toBe(Math.floor(Number(base) * 1.5));
    expect(b.unit('m').hp).toBe(55 - Number(dmg));
  });

  it('given a hero who sees the mummy, when the Will save fails, then the hero is paralyzed with fear and never saves again', () => {
    const b = rigged(OPEN, [{ def: mummy, pos: at(4, 4) }, { def: brannoc, pos: at(0, 0) }], [1]);
    const i = fresh(b);
    b.exec({ t: 'end' });
    expect(b.current().id).toBe('brannoc');
    const hero = b.unit('brannoc');
    expect(hero.paralyzedRounds).toBeGreaterThanOrEqual(1);
    expect(since(b, i)).toContain(`Brannoc is paralyzed with fear for ${hero.paralyzedRounds} round${hero.paralyzedRounds > 1 ? 's' : ''}`);
    for (let k = 0; k < 12; k++) b.exec({ t: 'end' });
    expect(since(b, i).filter((t) => t.includes("M's despair")).length).toBe(1);
  });

  it('given a wall between a hero and the mummy, then the hero makes no despair save', () => {
    const b = rigged(['..#..', '..#..', '..#..'], [{ def: mummy, pos: at(4, 1) }, { def: brannoc, pos: at(0, 1) }], [1]);
    const i = fresh(b);
    b.exec({ t: 'end' });
    expect(b.current().id).toBe('brannoc');
    expect(since(b, i).some((t) => t.includes('despair'))).toBe(false);
    expect(b.unit('brannoc').paralyzedRounds).toBe(0);
  });

  it('given no foe within 4 squares and no wound, then the mummy holds its ground; once hurt, it advances', () => {
    const b = rigged(WIDE, [{ def: mummy, pos: at(11, 1) }, { def: brannoc, pos: at(0, 1) }]);
    fresh(b);
    takeAiTurn(b);
    expect(b.unit('m').pos).toEqual(at(11, 1));
    while (b.current().id !== 'm') b.exec({ t: 'end' });
    b.unit('m').hp -= 1;
    takeAiTurn(b);
    expect(b.unit('m').pos.x).toBeLessThan(11);
  });

  it('given Pell with flasks and the mummy in range, then the AI throws alchemist\'s fire at it', () => {
    const b = rigged(WIDE, [{ def: pell, pos: at(0, 1) }, { def: mummy, pos: at(5, 1) }]);
    fresh(b);
    takeAiTurn(b);
    expect(b.unit('pell').alchemistsFire).toBe(1);
  });
});

describe('fights at Gravewatch Ford', () => {
  it('given a won ghoul fight, then the next fight is the mummy; any other end replays the same fight', () => {
    expect(nextFight('ghouls', 'haterades')).toBe('mummy');
    expect(nextFight('ghouls', 'monsters')).toBe('ghouls');
    expect(nextFight('mummy', 'haterades')).toBe('mummy');
    expect(nextFight('mummy', 'monsters')).toBe('mummy');
  });

  it('given the mummy fight, then the seven Haterades face one mummy', () => {
    const b = newBattle(1, 'mummy');
    expect(b.units.filter((u) => u.side === 'haterades')).toHaveLength(7);
    expect(b.units.filter((u) => u.side === 'monsters').map((u) => u.race)).toEqual(['Mummy']);
    expect(Object.keys(FIGHTS)).toEqual(['ghouls', 'mummy']);
  });
});

describe('balance', () => {
  it('given 20 seeded mummy fights with both sides on the AI, then the Haterades win most but not all', () => {
    let wins = 0;
    for (let s = 1; s <= 20; s++) {
      const b = newBattle(s, 'mummy');
      while (!b.outcome() && b.round <= 30) takeAiTurn(b);
      if (b.outcome() === 'haterades') wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(12);
    expect(wins).toBeLessThanOrEqual(19);
  });
});
