import { describe, expect, it } from 'vitest';
import type { AttackResult } from '../src/rules/battle';
import { equipRows, nextSpeed, rollLine, statusLines, unitRows } from '../src/game/battleScreens';
import { at, beetle, beetle2, gorza, rigged } from './helpers';

// D-277: the map menu's Units and Status screens, the Equip screen, the roll line and the speed choice.
const fight = () => rigged(Array(9).fill('.........'), [{ def: gorza, pos: at(1, 1) }, { def: beetle, pos: at(5, 5) }, { def: beetle2, pos: at(6, 6) }]);

const res = (b: ReturnType<typeof fight>, over: Partial<AttackResult>): AttackResult => {
  const u = b.units.find((x) => x.side === 'haterades')!;
  const t = b.units.find((x) => x.side !== 'haterades')!;
  return {
    attacker: u.id, target: t.id, attack: 'Sword', aoo: false, natural: 14, mods: [], acMods: [], total: 19, targetAc: 16, hit: true,
    critThreat: false, critConfirmed: false, damageRolls: [7], damage: 7, downed: false, text: '', ...over,
  };
};

describe('battle screens', () => {
  it('Units: heroes first, then foes, down units at the end of their side, one marked as acting now', () => {
    const b = fight();
    b.units.find((u) => u.id === 'b')!.down = true;
    const rows = unitRows(b);
    expect(rows.map((r) => r.side)).toEqual(['ally', 'foe', 'foe']);
    expect(rows[2]).toMatchObject({ id: 'b', state: 'Down' });
    expect(rows.filter((r) => r.now)).toHaveLength(1);
    expect(rows.find((r) => r.now)!.id).toBe(b.current().id);
    const g = rows[0];
    const gu = b.units.find((u) => u.side === 'haterades')!;
    expect(g).toMatchObject({ hp: gu.hp, maxHp: gu.maxHp, ac: gu.ac });
    expect(g.weapon.startsWith(gu.attacks[0].name)).toBe(true);
  });

  it('Status: the fight name, round, win and lose, who stands and who acts next', () => {
    const b = fight();
    b.units.find((u) => u.id === 'b2')!.down = true;
    const lines = Object.fromEntries(statusLines(b, 'The beetle pit'));
    expect(lines.Fight).toBe('The beetle pit');
    expect(lines.Round).toBe(String(b.round));
    expect(lines.Win).toBe('Every foe down');
    expect(lines.Heroes).toBe('1 of 1 standing');
    expect(lines.Foes).toBe('1 of 2 standing');
    expect(lines['Turn order'].split(', ')).toHaveLength(2);
    expect(lines['Turn order'].startsWith(b.current().short)).toBe(true);
  });

  it('Equip: one row for each weapon, with to-hit, damage, crit and reach', () => {
    const b = fight();
    const u = b.units.find((x) => x.side === 'haterades')!;
    const rows = equipRows(u);
    expect(rows).toHaveLength(u.attacks.length);
    const a = u.attacks[0];
    expect(rows[0].name).toBe(a.name);
    expect(rows[0].text).toContain(`${a.bonus >= 0 ? '+' : ''}${a.bonus} to hit`);
    expect(rows[0].text).toContain(`×${a.crit.mult}`);
  });

  it('roll line: die, bonus, total against AC and the result', () => {
    const b = fight();
    const who = b.units.find((x) => x.side === 'haterades')!.short;
    const foe = b.units.find((x) => x.side !== 'haterades')!.short;
    expect(rollLine(res(b, {}), b)).toBe(`${who}: d20 14 +5 = 19 vs AC 16. Hit, 7 damage.`);
    expect(rollLine(res(b, { natural: 3, total: 8, hit: false, damage: 0 }), b)).toBe(`${who}: d20 3 +5 = 8 vs AC 16. Miss.`);
    expect(rollLine(res(b, { natural: 1, total: 6, hit: false, damage: 0 }), b)).toContain('Natural 1, miss.');
    expect(rollLine(res(b, { natural: 20, total: 25, critConfirmed: true, damage: 14, downed: true }), b))
      .toBe(`${who}: d20 20 +5 = 25 vs AC 16. Natural 20, critical hit, 14 damage. ${foe} falls.`);
    expect(rollLine(res(b, { hit: false, damage: 0, missChance: { chance: 20, roll: 7 } }), b)).toContain('Hit, but lost to 20% concealment.');
    expect(rollLine(res(b, { aoo: true, natural: 10, total: 8, hit: false, damage: 0 }), b)).toBe(`Attack of opportunity. ${who}: d20 10 -2 = 8 vs AC 16. Miss.`);
  });

  it('speed: Normal, Fast, Instant, then back to Normal', () => {
    expect(nextSpeed('normal')).toBe('fast');
    expect(nextSpeed('fast')).toBe('instant');
    expect(nextSpeed('instant')).toBe('normal');
  });
});
