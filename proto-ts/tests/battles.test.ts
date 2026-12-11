import { describe, expect, it } from 'vitest';
import { autoBattle } from '../src/rules/ai';
import { battleSetup, foeCount, startFieldBattle } from '../src/rpg/battles';
import { premadeParty, startingBag, suggestedParty } from '../src/rpg/character';
import { GRAVEWATCH_FORD } from '../src/data/maps';
import type { Party } from '../src/rpg/types';

const custom = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};

describe('field battles', () => {
  it('scales foes to party size and difficulty', () => {
    expect(foeCount(7, 'normal')).toBe(8);
    expect(foeCount(4, 'normal')).toBe(5);
    expect(foeCount(4, 'story')).toBeLessThan(foeCount(4, 'normal'));
    expect(foeCount(4, 'hard')).toBeGreaterThan(foeCount(4, 'normal'));
    expect(foeCount(1, 'story')).toBeGreaterThanOrEqual(1);
  });

  for (const [name, party] of [['custom', custom()], ['premade', { mode: 'haterades', members: premadeParty(), bag: {} } as Party]] as const) {
    it(`puts every ${name} hero and foe on its own passable square`, () => {
      for (const d of ['story', 'normal', 'hard'] as const) {
        const setup = battleSetup('gravewatch_ford', party, d);
        const keys = setup.map((s) => `${s.pos.x},${s.pos.y}`);
        expect(new Set(keys).size).toBe(keys.length);
        for (const s of setup) expect(GRAVEWATCH_FORD.passable(s.pos), `${s.def.id} at ${keys}`).toBe(true);
        expect(setup.filter((s) => s.def.side === 'haterades').length).toBe(party.members.length);
      }
    });
  }

  it('leaves downed heroes at camp', () => {
    const p = custom();
    p.members[0].hp = 0;
    expect(battleSetup('gravewatch_ford', p, 'normal').filter((s) => s.def.side === 'haterades').length).toBe(3);
    for (const m of p.members) m.hp = 0;
    expect(() => battleSetup('gravewatch_ford', p, 'normal')).toThrow(/rest/);
  });

  it('a hurt hero keeps full hit points as the maximum', () => {
    const p = custom();
    p.members[0].hp = 5;
    const b = startFieldBattle('gravewatch_ford', p, 'normal', 1);
    const u = b.unit(p.members[0].id);
    expect(u.hp).toBe(5);
    expect(u.maxHp).toBeGreaterThan(5);
  });

  it('the suggested party usually wins on Normal (AI plays both sides, 12 seeds)', () => {
    let wins = 0;
    for (let s = 1; s <= 12; s++) if (autoBattle(startFieldBattle('gravewatch_ford', custom(), 'normal', s)) === 'haterades') wins++;
    expect(wins).toBeGreaterThanOrEqual(10);
  });

  it('refuses an unknown battle', () => {
    expect(() => battleSetup('nowhere', custom(), 'normal')).toThrow(/no field battle/);
  });
});
