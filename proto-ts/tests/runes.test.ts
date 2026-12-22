import { describe, expect, it } from 'vitest';
import { derive, keenCrit, suggestedParty, toUnitDef } from '../src/rpg/character';
import { repair } from '../src/rpg/save';
import { Session, newGameState } from '../src/rpg/session';
import { VERAS_STALL } from '../src/rpg/shop';
import { guildRankOf } from '../src/rpg/rank';
import { buyRune, nameWeapon, rankCap, runedName, runePrice, runeProblem, runesFor, stepPrice, workRune } from '../src/rpg/runes';
import type { Character, Party } from '../src/rpg/types';
import { buildStory } from '../src/story/load';
import { at, ghoul, rigged } from './helpers';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);
const OPEN6 = ['......', '......', '......', '......', '......', '......'];

function session(rank: string | null, gold: number): Session {
  const p: Party = { mode: 'custom', members: suggestedParty(), bag: {} };
  const s = new Session(newGameState(story, { seed: 7, party: p }), story);
  s.state.story.flags.gold = gold;
  if (rank) s.state.story.flags.guild_rank = rank;
  return s;
}
const fighter = (): Character => suggestedParty().find((c) => c.cls === 'fighter')!;
const cleric = (): Character => suggestedParty().find((c) => c.cls === 'cleric')!;

describe('rune work prices and limits (D-346)', () => {
  it('prices follow the SRD: 2,000 gp x total bonus squared, and a step pays the difference', () => {
    expect([1, 2, 3].map(runePrice)).toEqual([2000, 8000, 18000]);
    let c = fighter();
    expect(stepPrice(c, 'weapon')).toBe(2000);
    c = workRune(c, 'weapon', { kind: 'plus' }, 'C');
    expect(stepPrice(c, 'weapon')).toBe(6000);
    c = workRune(c, 'weapon', { kind: 'effect', rune: 'flaming' }, 'C');
    expect(stepPrice(c, 'weapon')).toBe(10000);
  });

  it('guild rank caps the total bonus: none below D, +1 at D, +2 at C, +3 at B and above', () => {
    expect(['F', 'E', 'D', 'C', 'B', 'A', 'S'].map((r) => rankCap(r as never))).toEqual([0, 0, 1, 2, 3, 3, 3]);
    expect(guildRankOf({})).toBe('F');
    expect(guildRankOf({ guild_rank: 'C' })).toBe('C');
    const c = fighter();
    expect(runeProblem(c, 'weapon', { kind: 'plus' }, 'E')).toMatch(/rank D/);
    const plus1 = workRune(c, 'weapon', { kind: 'plus' }, 'D');
    expect(runeProblem(plus1, 'weapon', { kind: 'plus' }, 'D')).toMatch(/\+1/);
    expect(runeProblem(plus1, 'weapon', { kind: 'plus' }, 'C')).toBeNull();
  });

  it('an effect rune needs +1 first; one energy rune per weapon; keen fits slashing or piercing only; bane needs a kind', () => {
    const c = fighter();
    expect(runeProblem(c, 'weapon', { kind: 'effect', rune: 'frost' }, 'B')).toMatch(/\+1 enhancement first/);
    const p1 = workRune(c, 'weapon', { kind: 'plus' }, 'B');
    const fl = workRune(p1, 'weapon', { kind: 'effect', rune: 'flaming' }, 'B');
    expect(runeProblem(fl, 'weapon', { kind: 'effect', rune: 'shock' }, 'B')).toMatch(/one energy rune/);
    expect(runeProblem(fl, 'weapon', { kind: 'effect', rune: 'keen' }, 'B')).toBeNull(); // longsword: slashing
    const mace = workRune(cleric(), 'weapon', { kind: 'plus' }, 'B');
    expect(runeProblem(mace, 'weapon', { kind: 'effect', rune: 'keen' }, 'B')).toMatch(/slashing or piercing/);
    expect(runeProblem(p1, 'weapon', { kind: 'effect', rune: 'bane' }, 'B')).toMatch(/kind of creature/);
    expect(runeProblem(p1, 'weapon', { kind: 'effect', rune: 'bane', bane: 'undead' }, 'B')).toBeNull();
  });

  it('runes stay with the weapon they were worked on: swap it out and they stop; put it back and they work', () => {
    const c = workRune(fighter(), 'weapon', { kind: 'plus' }, 'D');
    expect(runesFor(c, 'weapon')?.plus).toBe(1);
    const swapped: Character = { ...c, equipment: { ...c.equipment, weapon: 'greatsword' } };
    expect(runesFor(swapped, 'weapon')).toBeUndefined();
    expect(runesFor({ ...swapped, equipment: c.equipment }, 'weapon')?.plus).toBe(1);
  });

  it('premade heroes keep their gear', () => {
    expect(runeProblem({ ...fighter(), premadeId: 'brannoc' } as Character, 'weapon', { kind: 'plus' }, 'B')).toMatch(/Premade/);
  });
});

describe('buying rune work (D-346)', () => {
  it('takes the gold and changes the hero; with too little gold or too low a rank it changes nothing', () => {
    const s = session('D', 2500);
    const id = s.state.party.members.find((m) => m.cls === 'fighter')!.id;
    expect(buyRune(s, id, 'weapon', { kind: 'plus' })).toBe(2000);
    expect(s.gold).toBe(500);
    expect(runesFor(s.state.party.members.find((m) => m.id === id)!, 'weapon')?.plus).toBe(1);
    expect(() => buyRune(s, id, 'weapon', { kind: 'plus' })).toThrow(/Rank D/);
    const poor = session('C', 100);
    const pid = poor.state.party.members.find((m) => m.cls === 'fighter')!.id;
    expect(() => buyRune(poor, pid, 'weapon', { kind: 'plus' })).toThrow(/2000 gp/);
    expect(poor.gold).toBe(100);
    expect(runesFor(poor.state.party.members.find((m) => m.id === pid)!, 'weapon')).toBeUndefined();
  });

  it("Veras's stall offers rune work", () => {
    expect(VERAS_STALL.runes).toBe(true);
  });
});

describe('runes on the sheet and in battle (D-346)', () => {
  it('+N adds to attack and damage, and the weapon takes its runed name', () => {
    const plain = derive(fighter()).attacks.find((a) => a.mode === 'melee')!;
    const c = workRune(workRune(fighter(), 'weapon', { kind: 'plus' }, 'C'), 'weapon', { kind: 'effect', rune: 'flaming' }, 'C');
    const runed = derive(c).attacks.find((a) => a.mode === 'melee')!;
    expect(runed.bonus).toBe(plain.bonus + 1);
    expect(runed.dmgMod).toBe(plain.dmgMod + 1);
    expect(runed.name).toBe('Longsword +1, flaming');
    expect(runed.parts.some((p) => p.label === 'Enhancement +1')).toBe(true);
    expect(toUnitDef(c).attacks[0].rune).toEqual({ energy: 'fire' });
    expect(runedName('longsword', nameWeapon(c, 'weapon', '  Ember  Tongue ').runes!.weapon)).toBe('Ember Tongue');
  });

  it('keen doubles the threat range', () => {
    expect(keenCrit('19-20/x2')).toBe('17-20/x2');
    expect(keenCrit('x3')).toBe('19-20/x3');
    expect(keenCrit('18-20/x2')).toBe('15-20/x2');
    const c = workRune(workRune(fighter(), 'weapon', { kind: 'plus' }, 'C'), 'weapon', { kind: 'effect', rune: 'keen' }, 'C');
    expect(toUnitDef(c).attacks[0].crit.threat).toBe(17);
  });

  it('a flaming hit adds 1d6 fire after damage reduction, and the forecast counts it', () => {
    const c = workRune(workRune(fighter(), 'weapon', { kind: 'plus' }, 'C'), 'weapon', { kind: 'effect', rune: 'flaming' }, 'C');
    const def = toUnitDef(c);
    const b = rigged(OPEN6, [{ def, pos: at(1, 1) }, { def: ghoul, pos: at(2, 1) }], [18]);
    const u = b.units[0];
    const plain = toUnitDef(fighter()).attacks[0];
    const f = b.forecast(u, b.units[1], def.attacks[0], false);
    const f0 = b.forecast(u, b.units[1], plain, false);
    expect(f.max - f0.max).toBe(1 + 6); // +1 enhancement and 1d6 fire
    const r = b.resolve(u, b.units[1], def.attacks[0]);
    expect(r.hit).toBe(true);
    expect(r.runes?.[0].label).toBe('fire');
    expect(r.text).toMatch(/incl\. fire \d/);
  });

  it('a bane rune gives +2 to hit and +2d6+2 damage against its kind only', () => {
    const c = workRune(workRune(fighter(), 'weapon', { kind: 'plus' }, 'C'), 'weapon', { kind: 'effect', rune: 'bane', bane: 'undead' }, 'C');
    const def = toUnitDef(c);
    const b = rigged(OPEN6, [{ def, pos: at(1, 1) }, { def: ghoul, pos: at(2, 1) }], [15]);
    const r = b.resolve(b.units[0], b.units[1], def.attacks[0]);
    expect(r.mods.some((m) => m.label === 'Bane' && m.value === 2)).toBe(true);
    expect(r.runes?.find((x) => x.label === 'bane')?.total).toBeGreaterThanOrEqual(4);
    const wrong = toUnitDef(workRune(workRune(fighter(), 'weapon', { kind: 'plus' }, 'C'), 'weapon', { kind: 'effect', rune: 'bane', bane: 'orc' }, 'C'));
    const b2 = rigged(OPEN6, [{ def: wrong, pos: at(1, 1) }, { def: ghoul, pos: at(2, 1) }], [15]);
    const r2 = b2.resolve(b2.units[0], b2.units[1], wrong.attacks[0]);
    expect(r2.mods.some((m) => m.label === 'Bane')).toBe(false);
    expect(r2.runes).toBeUndefined();
  });
});

describe('saves keep valid rune work (D-346)', () => {
  it('drops a bad record and keeps a good one', () => {
    const s = { party: { mode: 'custom', bag: {}, members: [{ ...fighter(), runes: {
      weapon: { item: 'longsword', plus: 1, effects: ['flaming', 'flaming', 'nope'], name: 'Ember' },
      ranged: { item: 'notAnItem', plus: 1, effects: [] },
    } }] } } as unknown as Record<string, unknown>;
    repair(s);
    const m = (s.party as Party).members[0];
    expect(m.runes).toEqual({ weapon: { item: 'longsword', plus: 1, effects: ['flaming'], name: 'Ember' } });
  });
});
