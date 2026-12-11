/// <reference types="vite/client" />
// Round 2 fixes: suggested party fills only empty slots, hero ids never collide with foe ids,
// skill points follow the Int score each level had, and automatic skills spread over the class's skills.
import { describe, expect, it } from 'vitest';
import {
  applyBattleResult, autoRanks, fillSuggested, freshName, heroId, levelUp, maxRanks, newCharacter, partyUnitDefs, skillPointsSpent,
  skillPointsTotal, suggestedParty, toUnitDef, validBuild, xpForLevel,
} from '../src/rpg/character';
import { battleSetup } from '../src/rpg/battles';
import { CLASSES } from '../src/rpg/srd';
import type { Abilities, Character, ClassId, Party, PartyRole } from '../src/rpg/types';

const TEN: Abilities = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
const ALL_CLASSES = Object.keys(CLASSES) as ClassId[];

describe('suggested party fills only the empty slots', () => {
  it('keeps a hand-made hero and does not reuse its name', () => {
    const mine = newCharacter({ id: heroId('Hild Stonebrow'), name: 'Hild Stonebrow', race: 'dwarf', cls: 'fighter', role: 'lead', method: 'pointBuy',
      base: { str: 16, dex: 13, con: 14, int: 10, wis: 10, cha: 8 } });
    const slots: Partial<Record<PartyRole, Character>> = { lead: mine };
    const out = fillSuggested(slots);
    expect(out.lead).toBe(mine);
    expect(Object.keys(out).sort()).toEqual(['caster', 'healer', 'lead', 'scout']);
    const names = Object.values(out).map((c) => c!.name);
    expect(new Set(names).size).toBe(4);
    expect(names.filter((n) => n === 'Hild Stonebrow')).toHaveLength(1);
    const ids = Object.values(out).map((c) => c!.id);
    expect(new Set(ids).size).toBe(4);
    // The healer slot still gets a dwarf cleric, with another name.
    expect(out.healer!.cls).toBe('cleric');
    expect(out.healer!.name).not.toBe('Hild Stonebrow');
    // The input is not changed.
    expect(Object.keys(slots)).toEqual(['lead']);
  });

  it('fills every slot when the party is empty and changes nothing when it is full', () => {
    const all = fillSuggested({});
    expect(Object.values(all).map((c) => c!.name)).toEqual(suggestedParty().map((c) => c.name));
    const again = fillSuggested(all);
    for (const r of ['lead', 'scout', 'caster', 'healer'] as PartyRole[]) expect(again[r]).toBe(all[r]);
  });

  it('a name matching ignores case and spaces', () => {
    const other = newCharacter({ name: '  maren holt ', race: 'human', cls: 'wizard', role: 'caster', method: 'pointBuy', base: TEN });
    const out = fillSuggested({ caster: other });
    expect(out.lead!.name).not.toMatch(/maren holt/i);
  });

  it('freshName gives a race name not already taken', () => {
    expect(freshName('dwarf', [])).toBe('Hild Stonebrow');
    expect(freshName('dwarf', ['Hild Stonebrow'])).not.toBe('Hild Stonebrow');
    const many = ['Hild Stonebrow', 'Barra Coalhand', 'Torvik Deepmantle', 'Gunna Ironvein'];
    const n = freshName('dwarf', many);
    expect(many).not.toContain(n);
    expect(n).toBeTruthy();
  });
});

describe('hero ids', () => {
  it('new heroes get a hero- prefix and stay unique', () => {
    expect(heroId('Ghoul1')).toBe('hero-ghoul1');
    expect(heroId('Ghoul1', ['hero-ghoul1'])).toBe('hero-ghoul1-2');
    expect(heroId('Ghoul1', ['hero-ghoul1', 'hero-ghoul1-2'])).toBe('hero-ghoul1-3');
    expect(heroId('!!!')).toBe('hero-hero');
    expect(newCharacter({ name: 'Ghoul1', race: 'human', cls: 'fighter', method: 'pointBuy', base: TEN }).id).toBe('hero-ghoul1');
    for (const c of suggestedParty()) expect(c.id.startsWith('hero-')).toBe(true);
  });

  it('a hero named like a foe never shares a unit id with it in battle', () => {
    const ghoul = newCharacter({ id: heroId('Ghoul1'), name: 'Ghoul1', race: 'human', cls: 'fighter', role: 'lead', method: 'pointBuy', base: TEN });
    const party: Party = { mode: 'custom', members: [ghoul, ...suggestedParty().slice(1)], bag: {} };
    const setup = battleSetup('gravewatch_ford', party, 'normal');
    const ids = setup.map((s) => s.def.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('ghoul1');
  });

  it('old saves with unprefixed ids still fight, and the result finds them by id', () => {
    const old = suggestedParty().map((c) => ({ ...c, id: c.id.replace(/^hero-/, '') }));
    old[0].id = 'ghoul1'; // a legacy hero named Ghoul1
    const party: Party = { mode: 'custom', members: old, bag: {} };
    const defs = partyUnitDefs(party);
    expect(defs[0].id).toBe('hero-ghoul1');
    expect(new Set(defs.map((d) => d.id)).size).toBe(4);
    const setup = battleSetup('gravewatch_ford', party, 'normal');
    expect(new Set(setup.map((s) => s.def.id)).size).toBe(setup.length);
    // The hero keeps its saved id; the battle result still lands on it.
    expect(party.members[0].id).toBe('ghoul1');
    applyBattleResult(party, defs.map((d, i) => ({ id: d.id, hp: i === 0 ? 3 : d.hp, down: false })));
    expect(party.members[0].hp).toBe(3);
  });

  it('two heroes with the same id (a broken old save) still get different unit ids', () => {
    const [a, b] = suggestedParty();
    const party: Party = { mode: 'custom', members: [a, { ...b, id: a.id }], bag: {} };
    const defs = partyUnitDefs(party);
    expect(defs[0].id).not.toBe(defs[1].id);
    applyBattleResult(party, [{ id: defs[0].id, hp: 2, down: false }, { id: defs[1].id, hp: 4, down: false }]);
    expect(party.members.map((m) => m.hp)).toEqual([2, 4]);
  });

  it('toUnitDef keeps premade ids and prefixes the rest', () => {
    const c = newCharacter({ id: 'nim', name: 'Nim', race: 'halfling', cls: 'rogue', method: 'pointBuy', base: TEN });
    expect(toUnitDef(c).id).toBe('hero-nim');
  });
});

describe('skill points follow the Int each level had (SRD)', () => {
  const wiz = (int: number, level: number): Character => newCharacter({ name: 'W', race: 'elf', cls: 'wizard', level, base: { ...TEN, int }, method: 'pointBuy' });

  it('an Int increase at level 4 adds points from level 4 on, not for past levels', () => {
    const w3 = wiz(15, 3); // Int 15 (+2): 4 a level
    expect(skillPointsTotal(w3)).toBe(4 * 4 + 4 * 2);
    const w4 = levelUp({ ...w3, xp: xpForLevel(4) }, { ability: 'int' }); // Int 16 (+3): 5 at level 4
    expect(skillPointsTotal(w4)).toBe(skillPointsTotal(w3) + 5);
    expect(skillPointsSpent(w4)).toBeLessThanOrEqual(skillPointsTotal(w4));
    expect(validBuild(w4)).toEqual([]);
  });

  it('a level-8 Int increase counts only for level 8', () => {
    let w = wiz(15, 3);
    for (let l = 4; l <= 8; l++) w = levelUp({ ...w, xp: xpForLevel(l) }, { ability: l % 4 === 0 ? 'int' : undefined });
    // Int 15 at 1-3 (4 each, x4 at 1st), 16 at 4-7 (5 each), 17 at 8 (5).
    expect(skillPointsTotal(w)).toBe(4 * 4 + 4 * 2 + 5 * 4 + 5);
  });

  it('raising another ability gives no skill points back', () => {
    const w3 = wiz(15, 3);
    const w4 = levelUp({ ...w3, xp: xpForLevel(4) }, { ability: 'dex' });
    expect(skillPointsTotal(w4)).toBe(skillPointsTotal(w3) + 4);
  });

  it('an old save without the increase history keeps its points (no build turns illegal)', () => {
    const w = wiz(16, 4); // made at level 4 with no history: today's Int for all levels
    expect(skillPointsTotal(w)).toBe(5 * 4 + 5 * 3);
  });

  it('newCharacter and respec builds take the increases into account', () => {
    const c = newCharacter({ name: 'W', race: 'elf', cls: 'wizard', level: 4, base: { ...TEN, int: 16 }, increases: ['int'], method: 'pointBuy' });
    expect(skillPointsTotal(c)).toBe(4 * 4 + 4 * 2 + 5);
    expect(validBuild(c)).toEqual([]);
  });

  it('humans still get 4 more at 1st level and 1 a level', () => {
    const r = newCharacter({ name: 'R', race: 'human', cls: 'rogue', level: 3, base: { ...TEN, int: 14 }, method: 'pointBuy' });
    expect(skillPointsTotal(r)).toBe((8 + 2 + 1) * 4 + 2 * (8 + 2 + 1));
  });
});

describe('automatic skills spread over the class priorities', () => {
  it('a fighter gets Intimidate, Climb, Jump and Ride, not two maxed skills', () => {
    const f = autoRanks({ cls: 'fighter', race: 'dwarf', level: 3, base: { str: 16, dex: 13, con: 14, int: 10, wis: 10, cha: 8 } });
    expect(Object.keys(f)).toEqual(['intimidate', 'climb', 'jump', 'ride']);
    expect(Object.values(f)).toEqual([3, 3, 3, 3]);
  });

  it('a human fighter spreads over six skills', () => {
    const f = autoRanks({ cls: 'fighter', race: 'human', level: 3, base: TEN });
    expect(Object.keys(f).length).toBe(6);
    expect(Object.values(f).reduce((a, b) => a + b, 0)).toBe(18);
  });

  it('a rogue maxes its core skills first: Hide, Move Silently, Disable Device, Open Lock, Search, Spot, Listen', () => {
    const r = autoRanks({ cls: 'rogue', race: 'halfling', level: 3, base: { str: 10, dex: 16, con: 12, int: 14, wis: 10, cha: 9 } });
    for (const sk of ['hide', 'moveSilently', 'disableDevice', 'openLock', 'search', 'spot', 'listen']) expect(r[sk], sk).toBe(6);
    expect(r.tumble).toBeGreaterThan(0);
  });

  it('every class: ranks within SRD limits, all points spent, only class skills', () => {
    for (const cls of ALL_CLASSES) {
      for (const int of [8, 12, 16]) {
        const shell = { cls, race: 'human' as const, level: 3, base: { ...TEN, int } };
        const ranks = autoRanks(shell);
        for (const [sk, n] of Object.entries(ranks)) {
          expect(n, `${cls} ${sk}`).toBeLessThanOrEqual(maxRanks(cls, 3, sk));
          expect(CLASSES[cls].classSkills, `${cls} ${sk}`).toContain(sk);
        }
        const spent = skillPointsSpent({ cls, ranks });
        expect(spent, cls).toBeLessThanOrEqual(skillPointsTotal(shell));
        // Spends everything unless every listed skill is full.
        if (spent < skillPointsTotal(shell)) expect(Object.values(ranks).every((n) => n === 6), cls).toBe(true);
      }
    }
  });

  it('level-up skill points go to the skills with the most room, inside the max', () => {
    let f = newCharacter({ name: 'F', race: 'dwarf', cls: 'fighter', level: 3, base: { str: 16, dex: 13, con: 14, int: 10, wis: 10, cha: 8 } as Abilities, method: 'pointBuy' });
    f = levelUp({ ...f, xp: xpForLevel(4) }, { ability: 'str' });
    expect(validBuild(f)).toEqual([]);
    expect(skillPointsSpent(f)).toBe(skillPointsTotal(f));
    expect(Math.max(...Object.values(f.ranks))).toBeLessThanOrEqual(4);
  });
});
