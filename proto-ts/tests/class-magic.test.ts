import { describe, expect, it } from 'vitest';
import { Battle, TURN_ROUNDS, type BattleEvent } from '../src/rules/battle';
import { autoBattle, takeAiTurn } from '../src/rules/ai';
import { GridMap, distanceSquares } from '../src/rules/grid';
import type { SpellId, UnitDef } from '../src/rules/units';
import { isEvil } from '../src/rules/units';
import { abilityKey, applyBattleResult, castSpells, restoreSpells, classAbilities, partyUnitDefs, suggestedParty, type BattleSurvivor } from '../src/rpg/character';
import { partySpent } from '../src/rpg/rest';
import { repair } from '../src/rpg/save';
import type { Abilities, Party } from '../src/rpg/types';
import { BUGBEAR, GOBLIN, OWLBEAR, SKELETON } from '../src/data/bestiary';
import { GHOUL, MUMMY, monster } from '../src/data/roster';
import { actParts, heroActs, sameAct, spellEffect } from '../src/game/actionBar';
import { squareMenu } from '../src/game/squareMenu';
import { planCommands, planTap } from '../src/game/tapPlan';
import { at, beetle, brannoc, ghoul, gorza, hero, OPEN, rigged, turnOf, wren } from './helpers';

/** Brother Durgan (cleric 3) with the battle magic a cleric 3 gets (D-295, D-298). */
const cleric: UnitDef = {
  ...hero('brother'),
  spells: [
    { id: 'cureLightWounds', uses: 2, dc: 13, level: 1, cl: 3 },
    { id: 'bless', uses: 1, dc: 13, level: 1, cl: 3 },
    { id: 'cureModerateWounds', uses: 2, dc: 14, level: 2, cl: 3 },
  ],
  turnUndead: { uses: 2, level: 3, cha: 0 },
};
/** Gorza as a barbarian 3 with Con 14 (D-297). */
const barbarian: UnitDef = { ...gorza, rage: { uses: 1, level: 3, conMod: 2 } };
/** Brannoc as a paladin 3 with Cha 14 (D-298). */
const paladin: UnitDef = { ...brannoc, smite: { uses: 1, level: 3, cha: 2 } };
/** Wren as a ranger 4 with Entangle (caster level 2, D-296). */
const ranger: UnitDef = { ...wren, spells: [{ id: 'entangle', uses: 1, dc: 13, level: 1, cl: 2 }] };
const mummy = monster(MUMMY, 'm', 'Mummy', 'M');

const BIG = ['.........', '.........', '.........', '.........', '.........', '.........', '.........'];
const scores = (s: Partial<Abilities>): Abilities => ({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10, ...s });

describe('cure spells (D-295)', () => {
  it('Cure Light Wounds heals an ally next to the caster 1d8 + caster level, never above full hit points', () => {
    const b = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: ghoul, pos: at(4, 4) }]);
    b.rng.die = () => 5;
    const ally = b.unit('brannoc');
    ally.hp = 5;
    expect(b.spellArea(b.unit('brother'), 'cureLightWounds', at(3, 3))).toBeFalsy();
    expect(b.spellArea(b.unit('brother'), 'cureLightWounds', at(4, 4))).toBeFalsy(); // a living foe
    const events: BattleEvent[] = [];
    b.onEvent = (e) => events.push(e);
    b.exec({ t: 'cast', spell: 'cureLightWounds', at: at(1, 0) });
    expect(ally.hp).toBe(13); // 5 + 5 + 3
    expect(b.spell(b.unit('brother'), 'cureLightWounds')!.uses).toBe(1);
    expect(events.some((e) => e.kind === 'heal' && e.unit === 'brannoc' && e.amount === 8)).toBe(true);
  });

  it('the caster can cure itself, and the heal stops at full hit points', () => {
    const b = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: ghoul, pos: at(4, 4) }]);
    b.rng.die = () => 8;
    const u = b.unit('brother');
    u.hp = u.maxHp - 2;
    b.exec({ t: 'cast', spell: 'cureLightWounds', at: at(0, 0) });
    expect(u.hp).toBe(u.maxHp);
  });

  it('Cure Moderate Wounds heals 2d8 + caster level', () => {
    const b = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: brannoc, pos: at(1, 1) }, { def: ghoul, pos: at(4, 4) }]);
    b.rng.die = () => 4;
    b.unit('brannoc').hp = 1;
    b.exec({ t: 'cast', spell: 'cureModerateWounds', at: at(1, 1) });
    expect(b.unit('brannoc').hp).toBe(12); // 1 + 4 + 4 + 3
  });

  it('a cure on an undead foe is a melee touch attack, then damage with a Will save for half', () => {
    // Casting defensively next to the ghoul: Concentration 20, touch attack 15, Will save 1.
    const full = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }], [20, 15, 1]);
    full.rng.die = () => 5;
    full.exec({ t: 'cast', spell: 'cureLightWounds', at: at(1, 0), defensive: true });
    expect(full.unit('g').hp).toBe(13 - 8);

    const half = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }], [20, 15, 20]);
    half.rng.die = () => 5;
    half.exec({ t: 'cast', spell: 'cureLightWounds', at: at(1, 0), defensive: true });
    expect(half.unit('g').hp).toBe(13 - 4);

    const miss = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }], [20, 1]);
    miss.exec({ t: 'cast', spell: 'cureLightWounds', at: at(1, 0), defensive: true });
    expect(miss.unit('g').hp).toBe(13);
    expect(miss.spell(miss.unit('brother'), 'cureLightWounds')!.uses).toBe(1); // the spell is still used
  });
});

describe('Bless (D-296)', () => {
  it('blesses the caster and allies within 50 ft.: +1 morale on attack rolls; foes are not blessed', () => {
    const b = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: ghoul, pos: at(3, 3) }]);
    expect(b.spellArea(b.unit('brother'), 'bless', at(1, 0))).toBeFalsy(); // cast on the caster's own square
    b.exec({ t: 'cast', spell: 'bless', at: at(0, 0) });
    expect(b.unit('brother').blessed).toBe(true);
    expect(b.unit('brannoc').blessed).toBe(true);
    expect(b.unit('g').blessed).toBe(false);
    const f = b.forecast(b.unit('brannoc'), b.unit('g'), b.unit('brannoc').attacks[0], false);
    expect(f.mods.find((m) => m.label === 'Bless')).toMatchObject({ value: 1, type: 'morale' });
  });

  it('HR-BLESS in effect: Bless is still on many rounds later', () => {
    const b = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: ghoul, pos: at(4, 4) }]);
    b.exec({ t: 'cast', spell: 'bless', at: at(0, 0) });
    for (let i = 0; i < 40; i++) b.exec({ t: 'end' });
    expect(b.unit('brannoc').blessed).toBe(true);
  });
});

describe('Entangle (D-296)', () => {
  it('plants hold creatures that fail a Reflex save, cost 2 squares to enter, and last 10 rounds per caster level', () => {
    const b = rigged(BIG, [{ def: ranger, pos: at(0, 0) }, { def: beetle, pos: at(5, 3) }, { def: ghoul, pos: at(6, 3) }]);
    b.rng.d20 = () => 1;
    b.exec({ t: 'cast', spell: 'entangle', at: at(5, 3) });
    for (const id of ['b', 'g']) {
      expect(b.unit(id).stuck, id).toBe(true);
      expect(b.unit(id).entangled, id).toBe(true);
    }
    expect(b.unit('wren').stuck).toBe(false); // the ranger stands outside the 20-ft. radius
    expect(b.field(at(5, 1)).entangle).toMatchObject({ rounds: 20, dc: 13 });
    expect(b.enterCost(at(5, 1))).toBe(2);
  });

  it('a creature that saves is free, but the plants try again at the start of each round; when they are gone it is free', () => {
    const b = rigged(BIG, [{ def: ranger, pos: at(0, 0) }, { def: beetle, pos: at(5, 3) }]);
    b.rng.d20 = () => 20;
    b.exec({ t: 'cast', spell: 'entangle', at: at(5, 3) });
    const t = b.unit('b');
    expect(t.stuck).toBe(false);
    b.rng.d20 = () => 1;
    b.exec({ t: 'end' });
    b.exec({ t: 'end' }); // round 2 starts
    expect(t.stuck).toBe(true);
    for (let y = 0; y < 7; y++) for (let x = 0; x < 9; x++) {
      const e = b.field(at(x, y)).entangle;
      if (e) e.rounds = 1;
    }
    turnOf(b, 'wren');
    b.exec({ t: 'end' });
    b.exec({ t: 'end' }); // round 3 starts: the plants are gone
    expect(b.field(at(5, 3)).entangle).toBeUndefined();
    expect(t.stuck).toBe(false);
    expect(t.entangled).toBe(false);
  });
});

describe('barbarian rage (D-297)', () => {
  it('gives +4 Str and Con: more hit points, +2 to hit, more melee damage, +2 Will, and -2 AC', () => {
    const b = rigged(OPEN, [{ def: barbarian, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }]);
    const u = b.unit('gorza');
    const t = b.unit('b');
    const before = b.forecast(u, t, u.attacks[0], false);
    const hp = u.hp;
    expect(b.canRage(u)).toBe(true);
    b.exec({ t: 'rage' });
    expect(u.hp).toBe(hp + 6);
    expect(u.maxHp).toBe(hp + 6);
    expect(u.rageRounds).toBe(7); // 3 + the new Con modifier (2 + 2)
    const now = b.forecast(u, t, u.attacks[0], false);
    expect(now.bonus - before.bonus).toBe(2);
    expect(now.max - before.max).toBe(3); // two-handed: 1.5 x the 2 more Str modifier
    expect(b.forecast(t, u, t.attacks[0], false).acMods.find((m) => m.label === 'Rage')?.value).toBe(-2);
    expect(b.canRage(u)).toBe(false);
    expect(() => b.exec({ t: 'rage' })).toThrow();
    b.exec({ t: 'attack', target: 'b', weapon: 0, full: false }); // rage is a free action: the attack is still there
  });

  it('HR-RAGE in effect: when the rage ends the extra hit points go, never below 1, and the barbarian is fatigued', () => {
    const b = rigged(OPEN, [{ def: barbarian, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }]);
    const u = b.unit('gorza');
    b.exec({ t: 'rage' });
    u.hp = 3;
    u.rageRounds = 1;
    b.exec({ t: 'end' });
    turnOf(b, 'gorza');
    expect(u.rageRounds).toBe(0);
    expect(u.hp).toBe(1);
    expect(u.maxHp).toBe(22);
    expect(u.fatigued).toBe(true);
    expect(b.canRage(u)).toBe(false);
    const f = b.forecast(u, b.unit('b'), u.attacks[0], false);
    expect(f.mods.find((m) => m.label === 'Fatigued')?.value).toBe(-1);
  });

  it('a raging caster cannot cast', () => {
    const b = rigged(OPEN, [{ def: { ...cleric, rage: { uses: 1, level: 1, conMod: 0 } }, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }]);
    b.exec({ t: 'rage' });
    expect(() => b.exec({ t: 'cast', spell: 'bless', at: at(0, 0) })).toThrow();
  });
});

describe('smite evil (D-298, D-299)', () => {
  it('against an evil foe: + Cha bonus to hit and + paladin level to damage, and the use is spent', () => {
    expect(isEvil(b0().unit('g'))).toBe(true);
    const b = b0();
    const u = b.unit('brannoc');
    const g = b.unit('g');
    const plain = b.forecast(u, g, u.attacks[0], false);
    const smite = b.forecast(u, g, u.attacks[0], false, 0, true);
    expect(smite.bonus - plain.bonus).toBe(2);
    expect(smite.max - plain.max).toBe(3);
    b.exec({ t: 'attack', target: 'g', weapon: 0, full: false, smite: true });
    expect(u.smite!.uses).toBe(0);
    expect(b.log.some((l) => /smite evil/i.test(l.text))).toBe(true);
    expect(() => b.exec({ t: 'attack', target: 'g', weapon: 0, full: false, smite: true })).toThrow();
  });

  it('against a foe that is not evil the use is spent and does nothing', () => {
    const b = rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }]);
    const u = b.unit('brannoc');
    const t = b.unit('b');
    expect(isEvil(t)).toBe(false);
    expect(b.forecast(u, t, u.attacks[0], false, 0, true).bonus).toBe(b.forecast(u, t, u.attacks[0], false).bonus);
    b.exec({ t: 'attack', target: 'b', weapon: 0, full: false, smite: true });
    expect(u.smite!.uses).toBe(0);
  });

  it('only a melee attack can smite', () => {
    const b = rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: ghoul, pos: at(3, 0) }]);
    expect(() => b.exec({ t: 'attack', target: 'g', weapon: 1, full: false, smite: true })).toThrow();
  });

  it('monsters have their SRD alignment: goblins and bugbears are evil, an owlbear is not', () => {
    expect([GOBLIN, BUGBEAR, SKELETON, GHOUL, MUMMY].map((m) => isEvil(m as UnitDef))).toEqual([true, true, true, true, true]);
    expect(isEvil(OWLBEAR as UnitDef)).toBe(false);
  });
});

const b0 = (): Battle => rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }]);

describe('turn undead (D-298)', () => {
  it('turns an undead within the Hit Dice the check allows: it flees 10 rounds, makes no attacks and threatens nothing', () => {
    const b = rigged(BIG, [{ def: cleric, pos: at(0, 0) }, { def: ghoul, pos: at(3, 0) }], [10]);
    b.rng.die = () => 3; // turning damage 3 + 3 + 3 + 0 = 9 HD
    const u = b.unit('brother');
    const g = b.unit('g');
    expect(b.turnTargets(u).map((x) => x.id)).toEqual(['g']);
    b.exec({ t: 'turn' });
    expect(u.turnUndead!.uses).toBe(1);
    expect(g.turnedRounds).toBe(TURN_ROUNDS);
    expect(g.turnedBy).toBe('brother');
    expect(b.canStandard(g)).toBe(false);
    expect(b.threatensSquare(g, at(2, 0))).toBe(false);
    const hp = u.hp;
    const d0 = distanceSquares(g.pos, u.pos);
    turnOf(b, 'g');
    takeAiTurn(b);
    expect(distanceSquares(g.pos, u.pos)).toBeGreaterThan(d0);
    expect(u.hp).toBe(hp);
  });

  it('destroys an undead with half the cleric level in Hit Dice or less', () => {
    const b = rigged(BIG, [{ def: { ...cleric, turnUndead: { uses: 1, level: 4, cha: 0 } }, pos: at(0, 0) }, { def: ghoul, pos: at(3, 0) }], [10]);
    b.exec({ t: 'turn' });
    expect(b.unit('g').down).toBe(true);
  });

  it('leaves an undead with more Hit Dice than the check allows', () => {
    const b = rigged(BIG, [{ def: cleric, pos: at(0, 0) }, { def: mummy, pos: at(3, 0) }], [20]);
    b.exec({ t: 'turn' });
    expect(b.unit('m').turnedRounds).toBe(0);
  });

  it('HR-TURN in effect: a turned undead that does not move cowers; the turner coming within 10 ft. ends the turning', () => {
    const b = rigged(BIG, [{ def: cleric, pos: at(0, 0) }, { def: ghoul, pos: at(4, 0) }], [10]);
    b.rng.die = () => 3;
    b.exec({ t: 'turn' });
    turnOf(b, 'g');
    b.exec({ t: 'end' });
    const g = b.unit('g');
    expect(g.cowering).toBe(true);
    expect(b.forecast(b.unit('brother'), g, b.unit('brother').attacks[0], false).mods.find((m) => m.label === 'Cowering target')?.value).toBe(2);
    turnOf(b, 'brother');
    b.exec({ t: 'move', to: at(2, 0) });
    expect(g.turnedRounds).toBe(0);
  });

  it('cannot turn with no undead within 60 ft.', () => {
    const b = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: beetle, pos: at(1, 0) }]);
    expect(b.canTurn(b.unit('brother'))).toBe(false);
    expect(() => b.exec({ t: 'turn' })).toThrow();
  });
});

describe('class spells and abilities on the sheet (D-295, D-297, D-298)', () => {
  it('a cleric splits 1st-level slots: one Bless, the rest Cure Light Wounds, with the domain slot; 2nd level is Cure Moderate Wounds', () => {
    expect(castSpells('cleric', 1, scores({ wis: 13 }))).toEqual([
      { id: 'cureLightWounds', uses: 2, dc: 12, level: 1, cl: 1 },
      { id: 'bless', uses: 1, dc: 12, level: 1, cl: 1 },
    ]);
    expect(castSpells('cleric', 3, scores({ wis: 13 }))).toEqual([
      { id: 'cureLightWounds', uses: 3, dc: 12, level: 1, cl: 3 },
      { id: 'bless', uses: 1, dc: 12, level: 1, cl: 3 },
      { id: 'cureModerateWounds', uses: 2, dc: 13, level: 2, cl: 3 },
    ]);
  });

  it('paladins and rangers cast from 4th level at half their level, and only with Wis 11 or more', () => {
    expect(castSpells('paladin', 3, scores({ wis: 14 }))).toEqual([]);
    expect(castSpells('paladin', 4, scores({ wis: 12 }))).toEqual([{ id: 'cureLightWounds', uses: 1, dc: 12, level: 1, cl: 2 }]);
    expect(castSpells('paladin', 4, scores({ wis: 10 }))).toEqual([]);
    expect(castSpells('ranger', 4, scores({ wis: 12 }))).toEqual([{ id: 'entangle', uses: 1, dc: 12, level: 1, cl: 2 }]);
    expect(castSpells('ranger', 8, scores({ wis: 14 }))).toEqual([
      { id: 'entangle', uses: 2, dc: 13, level: 1, cl: 4 },
      { id: 'cureLightWounds', uses: 1, dc: 14, level: 2, cl: 4 },
    ]);
  });

  it('rage 1/2/3 a day at 1/4/8; smite 1/2/3 at 1/5/10; turn undead 3 + Cha, a paladin from 4th level as a cleric 3 levels lower', () => {
    expect([1, 4, 8].map((l) => classAbilities('barbarian', l, scores({ con: 14 })).rage)).toEqual([
      { uses: 1, level: 1, conMod: 2 }, { uses: 2, level: 4, conMod: 2 }, { uses: 3, level: 8, conMod: 2 },
    ]);
    expect([1, 5, 10].map((l) => classAbilities('paladin', l, scores({ cha: 14 })).smite?.uses)).toEqual([1, 2, 3]);
    expect(classAbilities('paladin', 3, scores({ cha: 14 })).turnUndead).toBeUndefined();
    expect(classAbilities('paladin', 4, scores({ cha: 14 })).turnUndead).toEqual({ uses: 5, level: 1, cha: 2 });
    expect(classAbilities('cleric', 1, scores({ cha: 6 })).turnUndead).toEqual({ uses: 1, level: 1, cha: -2 });
    expect(classAbilities('cleric', 1, scores({ cha: 4 })).turnUndead).toBeUndefined();
    expect(classAbilities('fighter', 5, scores({}))).toEqual({});
  });

  it('a used class ability stays used until the party rests, and a save keeps the record', () => {
    const p: Party = { mode: 'custom', members: suggestedParty(), bag: {} };
    const defs = partyUnitDefs(p);
    const i = defs.findIndex((d) => d.turnUndead);
    expect(i).toBeGreaterThanOrEqual(0);
    const before = defs[i].turnUndead!.uses;
    const survivors: BattleSurvivor[] = defs.map((d) => ({
      id: d.id, hp: d.hp, down: false, spells: d.spells,
      ...(d.turnUndead ? { turnUndead: { ...d.turnUndead, uses: d.turnUndead.uses - 1 } } : {}),
    }));
    applyBattleResult(p, survivors);
    expect(p.members[i].spentSpells?.[abilityKey('turnUndead')]).toBe(1);
    expect(partyUnitDefs(p)[i].turnUndead!.uses).toBe(before - 1);
    expect(partySpent(p)).toBe(true);
    (p.members[i] as unknown as { spentSpells: unknown }).spentSpells = { 'ability:turnUndead': 1, 'ability:fly': 2 };
    repair({ party: p } as unknown as Record<string, unknown>);
    expect(p.members[i].spentSpells).toEqual({ 'ability:turnUndead': 1 });
    restoreSpells(p);
    expect(partyUnitDefs(p)[i].turnUndead!.uses).toBe(before);
  });
});

describe('the AI with class magic (D-302)', () => {
  it('plays a party with a cleric, barbarian, paladin and ranger against undead to the end without an error', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const heroes = [
        { def: cleric, pos: at(1, 1) }, { def: barbarian, pos: at(2, 1) }, { def: paladin, pos: at(1, 2) }, { def: ranger, pos: at(0, 0) },
      ];
      const foes = [
        { def: ghoul, pos: at(7, 5) }, { def: monster(GHOUL, 'g2', 'Ghoul', 'G2'), pos: at(8, 5) },
        { def: monster(SKELETON as never, 's', 'Skeleton', 'S'), pos: at(7, 6) }, { def: monster(GOBLIN as never, 'gob', 'Goblin', 'Gb'), pos: at(8, 6) },
      ];
      const b = new Battle(new GridMap('test', BIG), [...heroes, ...foes], seed);
      const out = autoBattle(b);
      expect(['haterades', 'monsters', 'draw']).toContain(out);
      const text = b.log.map((l) => l.text).join('\n');
      expect(text, `seed ${seed}`).toMatch(/turns undead|rage|smite|Bless|Cure|Entangle/i);
    }
  });

  it('a cleric heals a badly hurt ally next to it', () => {
    const b = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: beetle, pos: at(4, 4) }]);
    b.rng.die = () => 4;
    b.unit('brannoc').hp = 3;
    takeAiTurn(b);
    expect(b.unit('brannoc').hp).toBeGreaterThan(3);
  });
});

describe('class magic on the battle screen (D-303)', () => {
  const spell = (id: SpellId) => ({ mode: 'spell' as const, weapon: 0, avoid: false, spell: id });
  const walk = { mode: 'move' as const, weapon: 0, avoid: false };

  it('a cure on an ally out of touch range walks next to it, then casts; on the hero itself it casts at once', () => {
    const b = rigged(BIG, [{ def: cleric, pos: at(0, 0) }, { def: brannoc, pos: at(4, 0) }, { def: ghoul, pos: at(8, 6) }]);
    const u = b.unit('brother');
    const pl = planTap(b, u, at(4, 0), spell('cureLightWounds'));
    expect(pl).toMatchObject({ kind: 'cast', spell: 'cureLightWounds', at: at(4, 0) });
    expect(pl?.kind === 'cast' && pl.approach && Math.max(Math.abs(pl.approach.to.x - 4), Math.abs(pl.approach.to.y))).toBe(1);
    expect(planTap(b, u, u.pos, spell('cureLightWounds'))).toMatchObject({ kind: 'cast', at: u.pos });
    const cmds = planCommands(b, u, pl!, { avoid: false, full: false });
    expect(cmds.map((c) => c.t)).toEqual(['move', 'cast']);
    b.unit('brannoc').hp = 5;
    for (const c of cmds) b.exec(c);
    expect(b.unit('brannoc').hp).toBeGreaterThan(5);
    // Grease is not cast on an ally after a walk.
    expect(planTap(rigged(BIG, [{ def: { ...cleric, spells: [{ id: 'grease', uses: 1, dc: 13, level: 1 }] }, pos: at(0, 0) }, { def: brannoc, pos: at(8, 0) }]), b.unit('brother'), at(8, 0), spell('grease'))).toBeNull();
  });

  it("the hero's own square offers Rage, Turn undead and Bless; an ally's square offers a cure", () => {
    const b = rigged(BIG, [{ def: { ...cleric, rage: { uses: 1, level: 1, conMod: 0 } }, pos: at(1, 1) }, { def: brannoc, pos: at(2, 1) }, { def: ghoul, pos: at(6, 1) }]);
    const u = b.unit('brother');
    const cur = { kind: 'weapon' as const, index: 0, power: false };
    const own = squareMenu(b, u, u.pos, walk, cur);
    expect(own.find((i) => i.id === 'rage')).toMatchObject({ plan: { kind: 'rage' } });
    expect(own.find((i) => i.id === 'turn')).toMatchObject({ plan: { kind: 'turn', targets: ['g'] } });
    expect(own.filter((i) => i.id === 'cast').map((i) => i.label)).toEqual(['Cast Cure Light Wounds on yourself', 'Cast Bless', 'Cast Cure Moderate Wounds on yourself']);
    const ally = squareMenu(b, u, at(2, 1), walk, cur);
    expect(ally.map((i) => i.label)).toEqual(['Cast Cure Light Wounds on Brannoc', 'Cast Cure Moderate Wounds on Brannoc']);
    expect(planCommands(b, u, { kind: 'rage' }, { avoid: false, full: false })).toEqual([{ t: 'rage' }]);
    expect(planCommands(b, u, { kind: 'turn', targets: ['g'] }, { avoid: false, full: false })).toEqual([{ t: 'turn' }]);
  });

  it('the action bar has a smite evil attack while a smite is left, and the attack sends it only with a melee weapon', () => {
    const b = rigged(OPEN, [{ def: paladin, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }]);
    const u = b.unit('brannoc');
    const acts = heroActs(b, u);
    const smite = acts.find((a) => a.kind === 'weapon' && a.smite)!;
    expect(smite).toMatchObject({ index: 0, smite: true });
    expect(sameAct(smite, { kind: 'weapon', index: 0, power: false })).toBe(false);
    expect(actParts(u, smite).name).toBe('Longsword: Smite evil ×1');
    const pl = planTap(b, u, at(1, 0), walk)!;
    expect(planCommands(b, u, pl, { avoid: false, full: false, smite: true })).toEqual([{ t: 'attack', target: 'g', weapon: 0, full: false, smite: true }]);
    expect(planCommands(b, u, { kind: 'attack', target: 'g', weapon: 1 }, { avoid: false, full: false, smite: true })).toEqual([{ t: 'attack', target: 'g', weapon: 1, full: false }]);
    u.smite!.uses = 0;
    expect(heroActs(b, u).some((a) => a.kind === 'weapon' && a.smite)).toBe(false);
  });

  it('the bar says what each new spell does', () => {
    const u = rigged(OPEN, [{ def: cleric, pos: at(0, 0) }, { def: beetle, pos: at(4, 4) }]).unit('brother');
    expect(actParts(u, { kind: 'spell', id: 'cureLightWounds' })).toMatchObject({ reach: 'touch', effect: 'heal 1d8+3, you or an ally next to you' });
    expect(actParts(u, { kind: 'spell', id: 'bless' })).toMatchObject({ reach: 'you' });
    expect(spellEffect('entangle', 2)).toMatch(/plants hold/);
  });
});
