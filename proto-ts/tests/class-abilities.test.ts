import { describe, expect, it } from 'vitest';
import { Battle, COURAGE_AFTER, type BattleEvent } from '../src/rules/battle';
import { autoBattle, takeAiTurn } from '../src/rules/ai';
import { GridMap } from '../src/rules/grid';
import { stack, total } from '../src/rules/bonus';
import { favoredBonus, favoredKindsOf, type UnitDef } from '../src/rules/units';
import {
  abilityKey, applyBattleResult, chooseFavored, classAbilities, favoredEnemies, newCharacter, openFavoredSlots, partyUnitDefs, restoreSpells,
  toUnitDef, type BattleSurvivor,
} from '../src/rpg/character';
import { repair } from '../src/rpg/save';
import type { Abilities, Party } from '../src/rpg/types';
import { GOBLIN, SKELETON } from '../src/data/bestiary';
import { GHOUL, monster } from '../src/data/roster';
import { squareMenu } from '../src/game/squareMenu';
import { planCommands } from '../src/game/tapPlan';
import { aooLines, at, beetle, brannoc, ghoul, OPEN, pell, rigged, tamsin, turnOf, wren } from './helpers';

/** Brannoc as a paladin 4 with Cha 14: lay on hands 8 hit points a day (D-322). */
const paladin: UnitDef = { ...brannoc, layOnHands: { uses: 8, level: 4, cha: 2 } };
/** Tamsin as a bard 3: bardic music 3 times a day, inspire courage +1 (D-323). */
const bard: UnitDef = { ...tamsin, music: { uses: 3, level: 3, bonus: 1 } };
/** Wren as a ranger 3 whose favored enemy is undead (D-324). */
const ranger: UnitDef = { ...wren, favoredEnemies: [{ kind: 'undead', bonus: 2 }] };
const goblin = monster(GOBLIN as never, 'gob', 'Goblin', 'Gb');
const skeleton = monster(SKELETON as never, 's', 'Skeleton', 'S');

const BIG = ['.........', '.........', '.........', '.........', '.........', '.........', '.........'];
const WIDE = ['..................', '..................', '..................'];
const scores = (s: Partial<Abilities>): Abilities => ({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, ...s });
const hitTotal = (b: Battle, id: string, target: string, weapon = 0): number => {
  const u = b.unit(id);
  return total(stack(b.attackBonuses(u, b.unit(target), u.attacks[weapon])));
};

describe('lay on hands (D-322)', () => {
  it('Given a paladin, when the level and Cha change, then the pool is level x Cha bonus from 2nd level, and none without a Cha bonus', () => {
    expect(classAbilities('paladin', 1, scores({ cha: 14 })).layOnHands).toBeUndefined();
    expect(classAbilities('paladin', 2, scores({ cha: 14 })).layOnHands).toEqual({ uses: 4, level: 2, cha: 2 });
    expect(classAbilities('paladin', 5, scores({ cha: 16 })).layOnHands).toEqual({ uses: 15, level: 5, cha: 3 });
    expect(classAbilities('paladin', 5, scores({ cha: 11 })).layOnHands).toBeUndefined();
    expect(classAbilities('cleric', 5, scores({ cha: 16 })).layOnHands).toBeUndefined();
  });

  it('Given a hurt ally next to the paladin, when the paladin lays on hands, then the ally heals what it lost, up to the pool, as a standard action', () => {
    const b = rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: pell, pos: at(1, 0) }, { def: beetle, pos: at(4, 4) }]);
    const u = b.unit('brannoc');
    const ally = b.unit('pell');
    ally.hp = ally.maxHp - 5;
    const events: BattleEvent[] = [];
    b.onEvent = (e) => events.push(e);
    b.exec({ t: 'layOnHands', at: at(1, 0) });
    expect(ally.hp).toBe(ally.maxHp);
    expect(u.layOnHands!.uses).toBe(3);
    expect(b.canStandard(u)).toBe(false);
    expect(events.some((e) => e.kind === 'heal' && e.unit === 'pell' && e.amount === 5)).toBe(true);
    // Next turn: the pool has only 3 left.
    turnOf(b, 'pell');
    turnOf(b, 'brannoc');
    ally.hp = 1;
    b.exec({ t: 'layOnHands', at: at(1, 0) });
    expect(ally.hp).toBe(4);
    expect(u.layOnHands!.uses).toBe(0);
    expect(b.layTargets(u)).toEqual([]);
  });

  it('Given a hurt paladin, when it lays on hands on itself, then it heals; an ally two squares away or at full hit points cannot be touched', () => {
    const b = rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: pell, pos: at(2, 0) }, { def: tamsin, pos: at(0, 1) }, { def: beetle, pos: at(4, 4) }]);
    const u = b.unit('brannoc');
    b.unit('pell').hp = 2;
    expect(b.canLayOnHands(u, at(2, 0))).toBe(false);
    expect(b.canLayOnHands(u, at(0, 1))).toBe(false); // Tamsin is not hurt
    expect(b.canLayOnHands(u, at(0, 0))).toBe(false); // nor is Brannoc yet
    expect(() => b.exec({ t: 'layOnHands', at: at(2, 0) })).toThrow();
    u.hp -= 6;
    b.exec({ t: 'layOnHands', at: at(0, 0) });
    expect(u.hp).toBe(u.maxHp);
    expect(u.layOnHands!.uses).toBe(2);
  });

  it('Given an undead next to the paladin, when the touch attack hits, then the undead takes the pool as positive energy damage, without provoking', () => {
    // Touch attack: d20 15 + 3 base attack + 2 Str = 20 vs touch AC 12.
    const b = rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }], [15]);
    const u = b.unit('brannoc');
    b.exec({ t: 'layOnHands', at: at(1, 0) });
    expect(b.unit('g').hp).toBe(13 - 8);
    expect(u.layOnHands!.uses).toBe(0);
    expect(aooLines(b)).toEqual([]);
  });

  it('Given an undead with fewer hit points than the pool, when the touch hits, then only its hit points are spent; a miss spends nothing', () => {
    const hit = rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }], [15]);
    hit.unit('g').hp = 3;
    hit.exec({ t: 'layOnHands', at: at(1, 0) });
    expect(hit.unit('g').down).toBe(true);
    expect(hit.unit('brannoc').layOnHands!.uses).toBe(5);

    const miss = rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }], [1]);
    miss.exec({ t: 'layOnHands', at: at(1, 0) });
    expect(miss.unit('g').hp).toBe(13);
    expect(miss.unit('brannoc').layOnHands!.uses).toBe(8);
    expect(miss.canStandard(miss.unit('brannoc'))).toBe(false);
  });

  it('Given a living foe next to the paladin, when it looks for targets, then the foe is not one', () => {
    const b = rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: goblin, pos: at(1, 0) }]);
    expect(b.canLayOnHands(b.unit('brannoc'), at(1, 0))).toBe(false);
  });
});

describe('bardic music: inspire courage (D-323)', () => {
  it('Given a bard, when the level changes, then music is level times a day and the bonus is +1, +2 at 8th, +3 at 14th', () => {
    expect(classAbilities('bard', 1, scores({ cha: 14 })).music).toEqual({ uses: 1, level: 1, bonus: 1 });
    expect([7, 8, 13, 14, 20].map((l) => classAbilities('bard', l, scores({})).music?.bonus)).toEqual([1, 2, 2, 3, 4]);
    expect(classAbilities('sorcerer', 5, scores({ cha: 16 })).music).toBeUndefined();
  });

  it('Given allies near and far, when the bard sings, then the bard and allies within 60 ft. get +1 morale on attack and damage', () => {
    const b = rigged(WIDE, [{ def: bard, pos: at(0, 0) }, { def: brannoc, pos: at(5, 0) }, { def: wren, pos: at(14, 0) }, { def: goblin, pos: at(17, 2) }]);
    const u = b.unit('tamsin');
    const before = { tamsin: hitTotal(b, 'tamsin', 'gob'), brannoc: hitTotal(b, 'brannoc', 'gob'), wren: hitTotal(b, 'wren', 'gob') };
    const dmg = b.forecast(b.unit('brannoc'), b.unit('gob'), b.unit('brannoc').attacks[0], false);
    b.exec({ t: 'sing' });
    expect(u.singing).toBe(true);
    expect(u.music!.uses).toBe(2);
    expect(b.canStandard(u)).toBe(false);
    expect(b.canSing(u)).toBe(false);
    expect(hitTotal(b, 'tamsin', 'gob')).toBe(before.tamsin + 1);
    expect(hitTotal(b, 'brannoc', 'gob')).toBe(before.brannoc + 1);
    expect(hitTotal(b, 'wren', 'gob')).toBe(before.wren); // 70 ft. away
    const now = b.forecast(b.unit('brannoc'), b.unit('gob'), b.unit('brannoc').attacks[0], false);
    expect([now.min, now.max]).toEqual([dmg.min + 1, dmg.max + 1]);
  });

  it('Given an ally that is blessed, when the bard sings, then the two morale bonuses do not stack', () => {
    const b = rigged(OPEN, [{ def: bard, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: goblin, pos: at(4, 4) }]);
    b.unit('brannoc').blessed = true;
    const blessed = hitTotal(b, 'brannoc', 'gob');
    b.exec({ t: 'sing' });
    expect(hitTotal(b, 'brannoc', 'gob')).toBe(blessed);
  });

  it('Given a singing bard, when it casts a spell, then the song stops and the courage lasts 5 more rounds', () => {
    const b = rigged(BIG, [{ def: bard, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: beetle, pos: at(8, 6) }]);
    b.exec({ t: 'sing' });
    turnOf(b, 'brannoc');
    turnOf(b, 'tamsin');
    expect(b.unit('tamsin').singing).toBe(true); // the song goes on at no cost
    expect(b.canStandard(b.unit('tamsin'))).toBe(true);
    b.exec({ t: 'cast', spell: 'grease', at: at(3, 3) });
    expect(b.unit('tamsin').singing).toBe(false);
    const ally = b.unit('brannoc');
    expect(ally.courage).toBe(1);
    const round = b.round;
    for (let i = 0; i < 100 && b.round < round + COURAGE_AFTER - 1; i++) b.exec({ t: 'end' });
    expect(ally.courage).toBe(1);
    for (let i = 0; i < 100 && b.round < round + COURAGE_AFTER; i++) b.exec({ t: 'end' });
    expect(ally.courage).toBe(0);
    expect(b.log.some((l) => l.text === "Brannoc's courage fades")).toBe(true);
  });

  it('Given a singing bard, when it goes down, then the song stops', () => {
    const b = rigged(OPEN, [{ def: bard, pos: at(0, 0) }, { def: brannoc, pos: at(1, 1) }, { def: goblin, pos: at(1, 0) }], [19]);
    b.exec({ t: 'sing' });
    b.unit('tamsin').hp = 1;
    turnOf(b, 'gob');
    b.exec({ t: 'attack', target: 'tamsin', weapon: 0, full: false });
    expect(b.unit('tamsin').down).toBe(true);
    expect(b.unit('tamsin').singing).toBe(false);
    expect(b.unit('brannoc').courageBy).toBeUndefined();
  });

  it('Given an inspired hero, when it saves against fear, then the courage counts, and Bless does not add to it', () => {
    const b = rigged(OPEN, [{ def: { ...bard, music: { uses: 1, level: 8, bonus: 2 } }, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: goblin, pos: at(4, 4) }]);
    const extra = (id: string, fear: boolean): number => (b as unknown as { saveExtra(u: unknown, k: string, f: boolean): number }).saveExtra(b.unit(id), 'will', fear);
    b.exec({ t: 'sing' });
    b.unit('brannoc').blessed = true;
    expect(extra('brannoc', true)).toBe(2);
    expect(extra('brannoc', false)).toBe(0);
  });
});

describe('favored enemy (D-324)', () => {
  it('Given creatures of each kind, when the game sorts them, then a humanoid counts by its subtype and the rest by type', () => {
    expect(favoredKindsOf({ type: 'humanoid', race: 'Goblin' })).toEqual(['goblinoid']);
    expect(favoredKindsOf({ type: 'humanoid', race: 'Bugbear' })).toEqual(['goblinoid']);
    expect(favoredKindsOf({ type: 'humanoid', race: 'Kobold' })).toEqual(['reptilian']);
    expect(favoredKindsOf({ type: 'humanoid', race: 'Half-Orc' })).toEqual(['orc']);
    expect(favoredKindsOf({ type: 'undead', race: 'Ghoul' })).toEqual(['undead']);
    expect(favoredKindsOf({ type: 'magicalBeast', race: 'Owlbear' })).toEqual(['magicalBeast']);
  });

  it('Given a ranger, when it gains levels, then it gets one more favored enemy at 5th and 10th, and the first one gets +2 more each time', () => {
    const r = (level: number, chosen?: string[]) => favoredEnemies({ cls: 'ranger', level, favoredEnemies: chosen as never });
    expect(r(1)).toEqual([{ kind: 'goblinoid', bonus: 2 }]);
    expect(r(5)).toEqual([{ kind: 'goblinoid', bonus: 4 }, { kind: 'undead', bonus: 2 }]);
    expect(r(10)).toEqual([{ kind: 'goblinoid', bonus: 6 }, { kind: 'undead', bonus: 2 }, { kind: 'orc', bonus: 2 }]);
    expect(r(5, ['orc'])).toEqual([{ kind: 'orc', bonus: 4 }, { kind: 'goblinoid', bonus: 2 }]);
    expect(favoredEnemies({ cls: 'fighter', level: 5 })).toEqual([]);
  });

  it('Given a ranger, when the player chooses a favored enemy, then it fills the next open slot for good', () => {
    const c = newCharacter({ name: 'Ash Test', race: 'human', cls: 'ranger', base: scores({ dex: 15, wis: 12 }), method: 'pointBuy' });
    expect(openFavoredSlots(c)).toBe(1);
    const up = chooseFavored(c, 'undead');
    expect(up.favoredEnemies).toEqual(['undead']);
    expect(openFavoredSlots(up)).toBe(0);
    expect(() => chooseFavored(up, 'orc')).toThrow();
    expect(toUnitDef(up).favoredEnemies).toEqual([{ kind: 'undead', bonus: 2 }]);
    expect(toUnitDef(c).favoredEnemies).toEqual([{ kind: 'goblinoid', bonus: 2 }]);
  });

  it('Given a ranger whose favored enemy is undead, when it hits an undead, then the damage has +2; against a goblin it does not', () => {
    const b = rigged(WIDE, [{ def: ranger, pos: at(0, 0) }, { def: skeleton, pos: at(4, 0) }, { def: goblin, pos: at(4, 2) }], [15]);
    b.rng.die = () => 4;
    const u = b.unit('wren');
    expect(favoredBonus(u, b.unit('s'))).toBe(2);
    expect(favoredBonus(u, b.unit('gob'))).toBe(0);
    const vsGoblin = b.forecast(u, b.unit('gob'), u.attacks[0], false);
    const vsSkeleton = b.forecast(u, b.unit('s'), u.attacks[0], false);
    expect(b.damageExtras(u, b.unit('s'))).toEqual([{ label: 'favored enemy', value: 2 }]);
    expect(vsSkeleton.max - vsGoblin.max).toBe(2 - (b.unit('s').damageReduction ?? 0));
    b.exec({ t: 'attack', target: 's', weapon: 0, full: false });
    expect(b.log.some((l) => l.text.includes('favored enemy +2'))).toBe(true);
  });
});

describe('the three abilities between battles (D-322 to D-324)', () => {
  const party = (): Party => ({
    mode: 'custom',
    members: [
      newCharacter({ name: 'Ada Vale', race: 'human', cls: 'paladin', level: 4, base: scores({ str: 15, cha: 14 }), method: 'pointBuy' }),
      newCharacter({ name: 'Bo Reed', race: 'halfElf', cls: 'bard', level: 3, base: scores({ cha: 15 }), method: 'pointBuy' }),
      newCharacter({ name: 'Cy Moss', race: 'elf', cls: 'ranger', level: 5, base: scores({ dex: 15, wis: 12 }), method: 'pointBuy' }),
    ],
    bag: {},
  });

  it('Given a party, when it goes to battle, then the paladin, bard and ranger take their abilities along', () => {
    const [pal, brd, rng] = partyUnitDefs(party());
    expect(pal.layOnHands).toEqual({ uses: 8, level: 4, cha: 2 });
    expect(brd.music).toEqual({ uses: 3, level: 3, bonus: 1 });
    expect(rng.favoredEnemies).toEqual([{ kind: 'goblinoid', bonus: 4 }, { kind: 'undead', bonus: 2 }]);
  });

  it('Given hit points and songs used in a fight, when the fight ends, then they stay used until a rest, and a save keeps the record', () => {
    const p = party();
    const defs = partyUnitDefs(p);
    const survivors: BattleSurvivor[] = defs.map((d) => ({
      id: d.id, hp: d.hp, down: false, spells: d.spells,
      ...(d.layOnHands ? { layOnHands: { ...d.layOnHands, uses: 3 } } : {}),
      ...(d.music ? { music: { ...d.music, uses: 1 } } : {}),
    }));
    applyBattleResult(p, survivors);
    expect(p.members[0].spentSpells?.[abilityKey('layOnHands')]).toBe(5);
    expect(p.members[1].spentSpells?.[abilityKey('music')]).toBe(2);
    expect(partyUnitDefs(p)[0].layOnHands!.uses).toBe(3);
    expect(partyUnitDefs(p)[1].music!.uses).toBe(1);
    (p.members[2] as unknown as { favoredEnemies: unknown }).favoredEnemies = ['orc', 'dragon', 'orc', 7];
    repair({ party: p } as unknown as Record<string, unknown>);
    expect(p.members[0].spentSpells).toEqual({ 'ability:layOnHands': 5 });
    expect(p.members[1].spentSpells).toEqual({ 'ability:music': 2 });
    expect(p.members[2].favoredEnemies).toEqual(['orc']);
    restoreSpells(p);
    expect(partyUnitDefs(p)[0].layOnHands!.uses).toBe(8);
    expect(partyUnitDefs(p)[1].music!.uses).toBe(3);
  });
});

describe('the three abilities on the battle screen and for the AI (D-322 to D-324)', () => {
  const walk = { mode: 'move' as const, weapon: 0, avoid: false };
  const cur = { kind: 'weapon' as const, index: 0, power: false };

  it("Given a bard and a paladin, when the player opens the square menu, then the hero's square, a hurt ally and an undead offer the new actions", () => {
    const b = rigged(BIG, [{ def: { ...paladin, music: bard.music }, pos: at(1, 1) }, { def: pell, pos: at(2, 1) }, { def: ghoul, pos: at(1, 2) }]);
    const u = b.unit('brannoc');
    b.unit('pell').hp = 4;
    const own = squareMenu(b, u, u.pos, walk, cur);
    expect(own.find((i) => i.id === 'sing')).toMatchObject({ label: 'Inspire courage (3 left today)', plan: { kind: 'sing' } });
    expect(own.find((i) => i.id === 'lay')).toBeUndefined(); // Brannoc is not hurt
    const ally = squareMenu(b, u, at(2, 1), walk, cur);
    expect(ally[0]).toMatchObject({ id: 'lay', label: 'Lay on hands on Pell', plan: { kind: 'layOnHands', at: at(2, 1) } });
    const foe = squareMenu(b, u, at(1, 2), walk, cur);
    expect(foe.find((i) => i.id === 'lay')).toMatchObject({ label: 'Lay on hands (8 hp left today)', plan: { kind: 'layOnHands', at: at(1, 2) } });
    expect(planCommands(b, u, { kind: 'sing' }, { avoid: false, full: false })).toEqual([{ t: 'sing' }]);
    expect(planCommands(b, u, { kind: 'layOnHands', at: at(2, 1) }, { avoid: false, full: false })).toEqual([{ t: 'layOnHands', at: at(2, 1) }]);
  });

  it('Given a badly hurt ally next to an AI paladin, when the paladin acts, then it lays on hands', () => {
    const b = rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: pell, pos: at(1, 0) }, { def: beetle, pos: at(4, 4) }]);
    b.unit('pell').hp = 3;
    takeAiTurn(b);
    expect(b.unit('pell').hp).toBe(11);
  });

  it('Given an AI bard with allies near and foes on the map, when it acts, then it sings', () => {
    const b = rigged(BIG, [{ def: bard, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: wren, pos: at(0, 1) }, { def: beetle, pos: at(8, 6) }]);
    takeAiTurn(b);
    expect(b.unit('tamsin').singing).toBe(true);
    expect(b.unit('brannoc').courage).toBe(1);
  });

  it('Given a party with a paladin, a bard and a ranger, when the AI plays it against undead and goblins, then the battle ends without an error', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const heroes = [
        { def: { ...paladin, smite: { uses: 1, level: 4, cha: 2 } }, pos: at(1, 1) }, { def: bard, pos: at(0, 2) },
        { def: { ...ranger, favoredEnemies: [{ kind: 'undead' as const, bonus: 2 }, { kind: 'goblinoid' as const, bonus: 2 }] }, pos: at(0, 0) },
        { def: pell, pos: at(2, 1) },
      ];
      const foes = [
        { def: ghoul, pos: at(7, 5) }, { def: monster(GHOUL, 'g2', 'Ghoul', 'G2'), pos: at(8, 5) }, { def: skeleton, pos: at(7, 6) }, { def: goblin, pos: at(8, 6) },
      ];
      const b = new Battle(new GridMap('test', BIG), [...heroes, ...foes], seed);
      const out = autoBattle(b);
      expect(['haterades', 'monsters', 'draw']).toContain(out);
      const text = b.log.map((l) => l.text).join('\n');
      expect(text, `seed ${seed}`).toMatch(/inspire courage/);
      expect(text, `seed ${seed}`).toMatch(/favored enemy \+2/);
    }
  });
});
