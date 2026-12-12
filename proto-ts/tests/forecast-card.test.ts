import { describe, expect, it } from 'vitest';
import { bestReply, critPct, duel } from '../src/game/forecastCard';
import { at, beetle, gorza, rigged } from './helpers';

// D-276: the two-sided forecast card.
describe('forecast card', () => {
  it('crit chance: a threat roll that hits, then a confirm that hits', () => {
    expect(critPct(11, 20, 50, false)).toBe(3); // 5% threat x 50% confirm
    expect(critPct(11, 19, 50, false)).toBe(5); // 10% x 50%
    expect(critPct(20, 19, 5, false)).toBe(0); // only a 20 hits: 5% x 5% rounds to 0
    expect(critPct(5, 20, 80, true)).toBe(0); // undead take no crits
  });

  it('both sides: the hero attack and the foe best reply, with the numbers the rules give', () => {
    const b = rigged(Array(9).fill('.........'), [{ def: gorza, pos: at(1, 1) }, { def: beetle, pos: at(2, 1) }]);
    const u = b.current();
    const t = b.units.find((x) => x.side !== u.side)!;
    const a = u.attacks[0];
    const d = duel(b, u, t, a, false, 0);
    const f = b.forecast(u, t, a, false, 0);
    expect(d.hero).toMatchObject({ name: u.short, hp: u.hp, maxHp: u.maxHp, hit: f.hitPct, times: 1, weapon: a.name });
    expect(d.hero.dmg).toBe(f.min === f.max ? `${f.min}` : `${f.min}-${f.max}`);
    expect(d.hero.after).toEqual([Math.max(0, t.hp - f.max), Math.max(0, t.hp - f.min)]);
    const r = bestReply(b, t, u)!;
    expect(d.foe).toMatchObject({ name: t.short, weapon: r.name, hit: b.forecast(t, u, r, false, 0).hitPct });
  });

  it('a downed foe gives no reply column', () => {
    const b = rigged(Array(9).fill('.........'), [{ def: gorza, pos: at(1, 1) }, { def: beetle, pos: at(2, 1) }]);
    const u = b.current();
    const t = b.units.find((x) => x.side !== u.side)!;
    t.down = true;
    expect(duel(b, u, t, u.attacks[0], false, 0).foe).toBeNull();
  });
});
