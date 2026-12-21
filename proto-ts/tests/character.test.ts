/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import {
  abilityMod, applyBattleResult, canLevelUp, derive, levelUp, newCharacter, partyUnitDefs, pointBuyCost, premadeParty, racialScores, rollAbilities,
  skillPointsTotal, skillPointsSpent, suggestedParty, suggestedScores, toUnitDef, validBuild, validPointBuy, xpForLevel,
} from '../src/rpg/character';
import { CLASSES, POINT_BUY_BUDGET, POINT_BUY_COST, RACES, XP_TABLE } from '../src/rpg/srd';
import { HATERADES, GHOUL, monster } from '../src/data/roster';
import { GRAVEWATCH_FORD } from '../src/data/maps';
import { Battle } from '../src/rules/battle';
import { takeAiTurn } from '../src/rules/ai';
import type { Abilities, ClassId } from '../src/rpg/types';

const TEN: Abilities = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
const ALL_CLASSES = Object.keys(CLASSES) as ClassId[];

describe('point buy', () => {
  it('matches the DMG cost table (8 = 0 ... 18 = 16)', () => {
    expect(POINT_BUY_COST).toEqual({ 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 6, 15: 8, 16: 10, 17: 13, 18: 16 });
    expect(POINT_BUY_BUDGET).toBe(25);
    expect(pointBuyCost(TEN)).toBe(12);
    expect(pointBuyCost({ str: 18, dex: 18, con: 8, int: 8, wis: 8, cha: 8 })).toBe(32);
  });

  it('accepts 25 points or fewer and refuses more or out-of-range scores', () => {
    expect(validPointBuy({ str: 16, dex: 13, con: 14, int: 10, wis: 10, cha: 8 })).toBe(true); // 25
    expect(validPointBuy({ str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 8 })).toBe(false); // 26
    expect(validPointBuy({ ...TEN, str: 19 })).toBe(false);
    expect(validPointBuy({ ...TEN, str: 7 })).toBe(false);
  });

  it('suggested scores for every class spend exactly 25 points', () => {
    for (const cls of ALL_CLASSES) expect(pointBuyCost(suggestedScores(cls)), cls).toBe(25);
  });

  it('every suggested hero stays inside the budget and is a legal level-3 build, one per role', () => {
    const party = suggestedParty();
    for (const c of party) {
      expect(pointBuyCost(c.base)).toBeLessThanOrEqual(25);
      expect(validBuild(c), c.name).toEqual([]);
      expect(c.level).toBe(3);
      expect(c.hp).toBe(derive(c).hpMax);
    }
    expect(party.map((c) => c.role)).toEqual(['lead', 'scout', 'caster', 'healer']);
    expect(new Set(party.map((c) => c.id)).size).toBe(4);
  });
});

describe('rolling 4d6 drop lowest', () => {
  it('drops the lowest die of each four', () => {
    const dice = [6, 6, 6, 1, 1, 2, 3, 4, 5, 5, 5, 5, 2, 2, 2, 2, 6, 1, 1, 1, 3, 3, 3, 6];
    let i = 0;
    const r = rollAbilities(() => dice[i++]);
    expect(r).toEqual([18, 9, 15, 6, 8, 12]);
    expect(i).toBe(24);
  });
});

describe('SRD class tables, levels 1-5', () => {
  const bab = { good: [1, 2, 3, 4, 5], average: [0, 1, 2, 3, 3], poor: [0, 1, 1, 2, 2] };
  const goodSave = [2, 3, 3, 4, 4];
  const poorSave = [0, 0, 1, 1, 1];
  const expected: Record<ClassId, { hd: number; bab: keyof typeof bab; good: string[] }> = {
    barbarian: { hd: 12, bab: 'good', good: ['fort'] },
    bard: { hd: 6, bab: 'average', good: ['ref', 'will'] },
    cleric: { hd: 8, bab: 'average', good: ['fort', 'will'] },
    fighter: { hd: 10, bab: 'good', good: ['fort'] },
    paladin: { hd: 10, bab: 'good', good: ['fort'] },
    ranger: { hd: 8, bab: 'good', good: ['fort', 'ref'] },
    rogue: { hd: 6, bab: 'average', good: ['ref'] },
    sorcerer: { hd: 4, bab: 'poor', good: ['will'] },
    wizard: { hd: 4, bab: 'poor', good: ['will'] },
  };
  it('every class: hit die, BAB, saves and HP', () => {
    for (const cls of ALL_CLASSES) {
      const e = expected[cls];
      expect(CLASSES[cls].hitDie, `${cls} hit die`).toBe(e.hd);
      for (let level = 1; level <= 5; level++) {
        // Human, all 10s: no ability or race changes, so the sheet shows the bare class numbers.
        const c = newCharacter({ name: 'T', race: 'human', cls, level, base: TEN, method: 'pointBuy', feats: [], ranks: {} });
        const s = derive(c);
        expect(s.bab, `${cls} ${level} BAB`).toBe(bab[e.bab][level - 1]);
        for (const save of ['fort', 'ref', 'will'] as const) {
          // Paladin divine grace adds Cha (0 here).
          expect(s.saves[save].total, `${cls} ${level} ${save}`).toBe(e.good.includes(save) ? goodSave[level - 1] : poorSave[level - 1]);
        }
        const avg = Math.ceil((e.hd + 1) / 2);
        expect(s.hpMax, `${cls} ${level} HP`).toBe(e.hd + avg * (level - 1));
      }
    }
  });
});

describe('derived sheet', () => {
  it('dwarf fighter 3 in chainmail and a heavy steel shield', () => {
    const c = newCharacter({
      name: 'Hild', race: 'dwarf', cls: 'fighter', level: 3, base: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 10 }, method: 'pointBuy',
      feats: ['Power Attack', 'Weapon Focus (longsword)', 'Toughness', 'Improved Initiative'],
      equipment: { weapon: 'longsword', armor: 'chainmail', shield: 'heavySteelShield' },
    });
    const s = derive(c);
    // 10 + 5 chainmail + 2 shield + 2 Dex (max Dex of chainmail is 2).
    expect(s.ac.total).toBe(19);
    expect(s.touch.total).toBe(12);
    expect(s.flatFooted.total).toBe(17);
    expect(s.speed).toBe(20);
    expect(s.abilities.con).toBe(16);
    expect(s.abilities.cha).toBe(8);
    // HP: 10 + 3, then 2 x (6 + 3), + 3 Toughness.
    expect(s.hpMax).toBe(13 + 18 + 3);
    expect(s.init.total).toBe(6);
    const sword = s.attacks.find((a) => a.name === 'Longsword')!;
    expect(sword.bonus).toBe(3 + 2 + 1);
    expect(sword.dmgMod).toBe(2);
  });

  it('a human fighter in chainmail moves 20 ft.; a barbarian in hide moves 40 ft.', () => {
    const f = newCharacter({ name: 'F', race: 'human', cls: 'fighter', level: 1, base: TEN, method: 'pointBuy', equipment: { armor: 'chainmail' } });
    expect(derive(f).speed).toBe(20);
    const b = newCharacter({ name: 'B', race: 'human', cls: 'barbarian', level: 1, base: TEN, method: 'pointBuy', equipment: { armor: 'hide' } });
    expect(derive(b).speed).toBe(30);
    const b2 = newCharacter({ name: 'B', race: 'human', cls: 'barbarian', level: 1, base: TEN, method: 'pointBuy', equipment: { armor: 'leather' } });
    expect(derive(b2).speed).toBe(40);
  });

  it('small heroes get +1 AC and attack and smaller weapon dice', () => {
    const c = newCharacter({ name: 'P', race: 'halfling', cls: 'rogue', level: 1, base: TEN, method: 'pointBuy', feats: [], equipment: { weapon: 'shortSword', armor: 'leather' } });
    const s = derive(c);
    expect(s.size).toBe('Small');
    expect(s.ac.total).toBe(10 + 2 + 1 + 1); // leather, Dex 12, size
    const a = s.attacks.find((x) => x.name === 'Short Sword')!;
    expect(a.dice).toBe('1d4');
    expect(a.bonus).toBe(0 + -1 + 1); // BAB 0, Str 8, size
  });

  it('two-handed weapons add one and a half times Str to damage, and reach battle as two-handed (Power Attack x2)', () => {
    const c = newCharacter({ name: 'G', race: 'halfOrc', cls: 'barbarian', level: 1, base: { ...TEN, str: 16 }, method: 'pointBuy', equipment: { weapon: 'greataxe' } });
    const a = derive(c).attacks.find((x) => x.name === 'Greataxe')!;
    expect(a.dmgMod).toBe(6); // Str 18 -> +4, x1.5
    expect(toUnitDef(c).attacks.find((x) => x.name === 'Greataxe')!.twoHanded).toBe(true);
  });

  it('applies racial ability changes', () => {
    const c = newCharacter({ name: 'E', race: 'elf', cls: 'wizard', level: 1, base: TEN, method: 'pointBuy' });
    expect(racialScores(c)).toEqual({ ...TEN, dex: 12, con: 8 });
    expect(abilityMod(8)).toBe(-1);
    expect(abilityMod(13)).toBe(1);
  });

  it('counts skill points: (class + Int) x 4 at level 1, humans get 4 more and 1 a level', () => {
    const r = newCharacter({ name: 'R', race: 'human', cls: 'rogue', level: 3, base: { ...TEN, int: 14 }, method: 'pointBuy' });
    expect(skillPointsTotal(r)).toBe((8 + 2) * 4 + 4 + 2 * (8 + 2 + 1));
    const w = newCharacter({ name: 'W', race: 'halfOrc', cls: 'wizard', level: 1, base: { ...TEN, int: 8 }, method: 'pointBuy' });
    expect(skillPointsTotal(w)).toBe(4); // minimum 1 a level
  });

  it('newCharacter auto-picks legal skill ranks and feats', () => {
    for (const cls of ALL_CLASSES) {
      const c = newCharacter({ name: 'X', race: 'human', cls, level: 3, base: { str: 14, dex: 14, con: 12, int: 12, wis: 10, cha: 10 }, method: 'pointBuy' });
      expect(skillPointsSpent(c)).toBeLessThanOrEqual(skillPointsTotal(c));
      expect(validBuild(c)).toEqual([]);
    }
  });
});

describe('races', () => {
  it('has seven races and elves carry the paralysis-immune race name', () => {
    expect(Object.keys(RACES)).toHaveLength(7);
    const c = newCharacter({ name: 'E', race: 'elf', cls: 'ranger', level: 3, base: TEN, method: 'pointBuy' });
    expect(toUnitDef(c).race).toBe('Elf');
    expect(GHOUL.attacks[0].paralysis?.immuneRace).toBe('Elf');
    const he = newCharacter({ name: 'H', race: 'halfElf', cls: 'bard', level: 3, base: TEN, method: 'pointBuy' });
    expect(toUnitDef(he).race).toBe('Half-Elf');
  });
});

describe('class features in battle', () => {
  it('rogue 3 has 2d6 sneak attack, rogue 5 has 3d6', () => {
    const r3 = newCharacter({ name: 'R', race: 'human', cls: 'rogue', level: 3, base: TEN, method: 'pointBuy' });
    expect(toUnitDef(r3).sneakAttack).toEqual({ count: 2, sides: 6, mod: 0 });
    expect(toUnitDef({ ...r3, level: 5 }).sneakAttack).toEqual({ count: 3, sides: 6, mod: 0 });
  });

  it("wizard 1 has Magic Missile; wizard 3 adds Melf's Acid Arrow; sorcerer gets it at 4 (SRD)", () => {
    const base = { ...TEN, int: 16, cha: 16 };
    const w1 = toUnitDef(newCharacter({ name: 'W', race: 'human', cls: 'wizard', level: 1, base, method: 'pointBuy' }));
    expect(w1.spells?.map((s) => s.id)).toContain('magicMissile');
    expect(w1.spells?.some((s) => s.id === 'acidArrow')).toBe(false);
    const w3 = toUnitDef(newCharacter({ name: 'W', race: 'human', cls: 'wizard', level: 3, base, method: 'pointBuy' }));
    const acid = w3.spells!.find((s) => s.id === 'acidArrow')!;
    expect(acid.level).toBe(2);
    expect(acid.dc).toBe(10 + 2 + 3);
    // Wizard 3: 2 first-level slots + 1 bonus (Int 16) = 3, split Grease 1 and Magic Missile 2.
    const total1 = w3.spells!.filter((s) => s.level === 1).reduce((n, s) => n + s.uses, 0);
    expect(total1).toBe(3);
    const s3 = toUnitDef(newCharacter({ name: 'S', race: 'human', cls: 'sorcerer', level: 3, base, method: 'pointBuy' }));
    expect(s3.spells?.some((s) => s.id === 'acidArrow')).toBe(false);
    const s4 = toUnitDef(newCharacter({ name: 'S', race: 'human', cls: 'sorcerer', level: 4, base, method: 'pointBuy' }));
    expect(s4.spells?.some((s) => s.id === 'acidArrow')).toBe(true);
  });

  it('bard casts Grease from level 2; a cleric with Wis 11 casts Bless and Cure Light Wounds (D-295)', () => {
    const b1 = toUnitDef(newCharacter({ name: 'B', race: 'human', cls: 'bard', level: 1, base: { ...TEN, cha: 14 }, method: 'pointBuy' }));
    expect(b1.spells ?? []).toEqual([]);
    const b3 = toUnitDef(newCharacter({ name: 'B', race: 'human', cls: 'bard', level: 3, base: { ...TEN, cha: 14 }, method: 'pointBuy' }));
    expect(b3.spells).toEqual([{ id: 'grease', uses: 2, dc: 13, level: 1, cl: 3 }]);
    const cl = newCharacter({ name: 'C', race: 'human', cls: 'cleric', level: 3, base: { ...TEN, wis: 11 }, method: 'pointBuy' });
    // 2 slots + the domain slot at 3rd level; Wis 11 gives no bonus spell and no 2nd-level spell (needs Wis 12).
    expect(toUnitDef(cl).spells).toEqual([
      { id: 'cureLightWounds', uses: 2, dc: 11, level: 1, cl: 3 }, { id: 'bless', uses: 1, dc: 11, level: 1, cl: 3 },
    ]);
    expect(derive(cl).notes.join(' ')).not.toMatch(/not in battles yet/);
    // SRD: a spell needs the casting ability at 10 + the spell level. A Wis 10 cleric casts no spells.
    expect(toUnitDef(newCharacter({ name: 'C', race: 'human', cls: 'cleric', level: 3, base: TEN, method: 'pointBuy' })).spells ?? []).toEqual([]);
  });

  it('adds an iterative attack at BAB +6 only', () => {
    const f5 = toUnitDef(newCharacter({ name: 'F', race: 'human', cls: 'fighter', level: 5, base: TEN, method: 'pointBuy', feats: [], equipment: { weapon: 'longsword' } }));
    expect(f5.fullAttack).toBeUndefined();
    const f6 = toUnitDef(newCharacter({ name: 'F', race: 'human', cls: 'fighter', level: 6, base: TEN, method: 'pointBuy', feats: [], equipment: { weapon: 'longsword' } }));
    expect(f6.fullAttack?.map((a) => a.bonus)).toEqual([6, 1]);
  });

  it('rangers gain Rapid Shot at 2; party flasks go to one hero', () => {
    const r = toUnitDef(newCharacter({ name: 'R', race: 'human', cls: 'ranger', level: 2, base: TEN, method: 'pointBuy' }));
    expect(r.feats).toContain('Rapid Shot');
    const party = { mode: 'custom' as const, members: suggestedParty(), bag: { alchemistsFire: 3, scrollAcidArrow: 1 } };
    const defs = partyUnitDefs(party);
    expect(defs.reduce((n, d) => n + (d.alchemistsFire ?? 0), 0)).toBe(3);
    expect(defs.some((d) => d.spells?.some((s) => s.scroll && s.id === 'acidArrow'))).toBe(true);
  });
});

describe('battle hand-off', () => {
  it('a custom party plays a few turns at Gravewatch Ford', () => {
    const spots = [{ x: 5, y: 5 }, { x: 4, y: 6 }, { x: 5, y: 4 }, { x: 3, y: 3 }];
    const heroes = suggestedParty().map((c, i) => ({ def: toUnitDef(c), pos: spots[i] }));
    const foes = [{ def: monster(GHOUL, 'ghoul1', 'Ghoul', 'G1'), pos: { x: 12, y: 3 } }];
    const b = new Battle(GRAVEWATCH_FORD, [...heroes, ...foes], 4242);
    for (let i = 0; i < 12 && !b.outcome(); i++) takeAiTurn(b);
    expect(b.units).toHaveLength(5);
    expect(b.log.length).toBeGreaterThan(1);
    for (const h of heroes) expect(h.def.side).toBe('haterades');
    expect(heroes[0].def.label).toMatch(/^Human Fighter 3$/);
  });
});

describe('premade party', () => {
  it('matches the HATERADES ids and returns their own stat blocks', () => {
    const party = premadeParty();
    expect(party.map((c) => c.premadeId)).toEqual(HATERADES.map((h) => h.id));
    for (const c of party) {
      expect(c.method).toBe('premade');
      const def = toUnitDef(c);
      const h = HATERADES.find((x) => x.id === c.premadeId)!;
      expect(def.ac).toBe(h.ac);
      expect(def.attacks).toEqual(h.attacks);
      expect(def.hp).toBe(h.hp);
    }
    const hurt = { ...party[0], hp: 5 };
    expect(toUnitDef(hurt).hp).toBe(5);
    expect(derive(party[0]).hpMax).toBe(HATERADES[0].hp);
  });
});

describe('feats on the sheet (D-230)', () => {
  // A human rogue 3 with Dex 16, Str 10 and a short sword (a light weapon): each feat alone against none.
  const rogue = (feats: string[]) => derive(newCharacter({ name: 'R', race: 'human', cls: 'rogue', level: 3, base: { ...TEN, dex: 16 }, method: 'pointBuy', feats }));
  const spot = (s: ReturnType<typeof derive>) => s.skills.find((k) => k.id === 'spot')!.total;
  it('each feat changes the number it should, by the SRD amount', () => {
    const rows: Array<[string, (s: ReturnType<typeof derive>) => number, number]> = [
      ['Dodge', (s) => s.ac.total + s.touch.total, 2],
      ['Weapon Finesse', (s) => s.attacks[0].bonus, 3],
      ['Great Fortitude', (s) => s.saves.fort.total, 2],
      ['Lightning Reflexes', (s) => s.saves.ref.total, 2],
      ['Iron Will', (s) => s.saves.will.total, 2],
      ['Alertness', spot, 2],
    ];
    for (const [feat, read, gain] of rows) expect(read(rogue([feat])) - read(rogue([])), feat).toBe(gain);
  });
});

describe('levels', () => {
  it('uses the SRD XP table', () => {
    expect(XP_TABLE.slice(0, 10)).toEqual([0, 1000, 3000, 6000, 10000, 15000, 21000, 28000, 36000, 45000]);
    expect(xpForLevel(3)).toBe(3000);
  });

  it('levels up with average HP, a feat at 6 and +1 ability at 4', () => {
    const c = newCharacter({ name: 'F', race: 'human', cls: 'fighter', level: 3, base: { ...TEN, con: 14 }, method: 'pointBuy',
      feats: ['Weapon Focus (longsword)', 'Improved Initiative', 'Toughness', 'Combat Reflexes', 'Point Blank Shot'] });
    expect(canLevelUp(c)).toBe(false);
    c.xp = 6000;
    expect(canLevelUp(c)).toBe(true);
    const before = derive(c).hpMax;
    const hpBefore = c.hp;
    const featsBefore = c.feats.length;
    const up = levelUp(c, { ability: 'str', feat: 'Precise Shot', skills: { climb: 1 } });
    expect(up.level).toBe(4);
    expect(up.base.str).toBe(11);
    expect(derive(up).hpMax).toBe(before + 6 + 2);
    expect(up.hp).toBe(hpBefore + 8);
    // Fighter bonus feat at 4.
    expect(up.feats.length).toBe(featsBefore + 1);
    expect(() => levelUp(up, {})).toThrow(/XP/);
    expect(() => levelUp({ ...c }, { feat: 'Precise Shot', skills: {} })).toThrow(/ability/);
  });
});

describe('after a battle', () => {
  it('copies HP back and takes used flasks and scrolls from the bag', () => {
    const party = { mode: 'custom' as const, members: suggestedParty(), bag: { alchemistsFire: 3, scrollAcidArrow: 1, potionCureLight: 1 } };
    const defs = partyUnitDefs(party);
    const units = defs.map((d) => ({ id: d.id, hp: d.hp, down: false, alchemistsFire: d.alchemistsFire, spells: d.spells?.map((x) => ({ ...x })) }));
    units[0].hp = 4;
    units[2].down = true;
    units[2].hp = -3;
    const nim = units.find((u) => u.id === 'hero-nim-ashbrook')!;
    nim.alchemistsFire = 1; // threw 2
    const sorrel = units.find((u) => u.id === 'hero-sorrel-vane')!;
    sorrel.spells!.find((x) => x.scroll)!.uses = 0; // read the Melf's Acid Arrow scroll
    applyBattleResult(party, units);
    expect(party.members[0].hp).toBe(4);
    expect(party.members[2].hp).toBe(0);
    expect(party.bag).toEqual({ alchemistsFire: 1, potionCureLight: 1 });
  });

  it('premade built-in gear does not drain the bag', () => {
    const party = { mode: 'haterades' as const, members: premadeParty(), bag: { alchemistsFire: 1 } };
    const defs = partyUnitDefs(party);
    const units = defs.map((d) => ({ id: d.id, hp: d.hp, down: false, alchemistsFire: d.alchemistsFire, spells: d.spells }));
    const pell = units.find((u) => u.id === 'pell')!;
    expect(pell.alchemistsFire).toBe(3);
    pell.alchemistsFire = 1; // threw 2: the bag flask is still there
    applyBattleResult(party, units);
    expect(party.bag.alchemistsFire).toBe(1);
    pell.alchemistsFire = 0;
    applyBattleResult(party, units);
    expect(party.bag.alchemistsFire ?? 0).toBe(0);
  });
});
