import { describe, expect, it } from 'vitest';
import { actParts, heroActs, powerPoints } from '../src/game/actionBar';
import { at, beetle, brannoc, gorza, OPEN, rigged } from './helpers';

// D-274: the Power Attack pick takes the full amount, so the bar and the forecast change when the player picks it.
describe('Power Attack pick (D-274)', () => {
  const b = rigged(OPEN, [{ def: gorza, pos: at(0, 0) }, { def: brannoc, pos: at(2, 0) }, { def: beetle, pos: at(1, 0) }]);

  it('the bar shows a lower attack bonus and more damage than the plain swing', () => {
    const g = b.unit('gorza');
    const acts = heroActs(b, g).filter((a) => a.kind === 'weapon' && a.index === 0);
    expect(acts.length).toBe(2);
    const [plain, power] = acts.map((a) => actParts(g, a));
    expect(powerPoints(g, acts[1])).toBe(3);
    expect(power.effect).not.toBe(plain.effect);
    expect(power.name).toContain('Power 3');
    const bonus = (e: string) => Number(e.match(/^([+-]\d+)/)![1]);
    expect(bonus(power.effect)).toBe(bonus(plain.effect) - 3);
    // A greataxe is two-handed: 3 points add 6 damage.
    const flat = (e: string) => Number(e.match(/d\d+([+-]\d+)/)?.[1] ?? 0);
    expect(flat(power.effect) - flat(plain.effect)).toBe(6);
  });

  it('the forecast with those points hits less often and harder', () => {
    const g = b.unit('gorza');
    const t = b.unit('b');
    const p = b.powerAttackMax(g, g.attacks[0]);
    const f0 = b.forecast(g, t, g.attacks[0], false, 0);
    const f1 = b.forecast(g, t, g.attacks[0], false, p);
    expect(f1.bonus).toBe(f0.bonus - 3);
    expect(f1.max).toBe(f0.max + 6);
  });

  it('a hero without the feat, or a thrown weapon, takes no points', () => {
    const r = b.unit('b');
    expect(heroActs(b, r).some((a) => a.kind === 'weapon' && a.power)).toBe(false);
    expect(powerPoints(b.unit('gorza'), { kind: 'weapon', index: 1, power: true })).toBe(0);
  });
});
