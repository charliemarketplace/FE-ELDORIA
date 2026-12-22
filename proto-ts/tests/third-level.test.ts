import { describe, expect, it } from 'vitest';
import { takeAiTurn } from '../src/rules/ai';
import { casterLevelOf, reservePower, type SpellKnown, type UnitDef } from '../src/rules/units';
import { castSpells, featProblem, newCharacter, reserveSpells, toUnitDef } from '../src/rpg/character';
import { repair } from '../src/rpg/save';
import type { Abilities } from '../src/rpg/types';
import { spellEffect } from '../src/game/actionBar';
import { knownSpells, rowMeta, bookRows } from '../src/game/spellBook';
import { at, brannoc, ghoul, hero, ilsabet, rigged } from './helpers';

// D-338: Web left the game; Melf's Acid Arrow took its place. 3rd-level spells: Fireball, Lightning Bolt (wizard,
// sorcerer), Cure Serious Wounds (cleric, bard), Searing Light (cleric). D-339: reserve feats.

const TEN: Abilities = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
const wiz = (spells: SpellKnown[]): UnitDef => ({ ...ilsabet, spells });
const ghoulAt = (id: string): UnitDef => ({ ...ghoul, id, short: id.toUpperCase() });
const fireball: SpellKnown = { id: 'fireball', uses: 1, dc: 16, level: 3, cl: 5 };
const bolt: SpellKnown = { id: 'lightningBolt', uses: 1, dc: 16, level: 3, cl: 5 };
/** Damage lines in the log for one creature whose cause matches. */
const damageTo = (b: ReturnType<typeof rigged>, id: string, cause: RegExp): number => {
  const who = `${b.unit(id).short} takes `;
  return b.log.filter((l) => l.text.startsWith(who) && cause.test(l.text.slice(who.length).replace(/^\d+ /, ''))).length;
};

describe('slots for 3rd-level spells (SRD class tables)', () => {
  it('a wizard 5 with Int 16 gets Fireball; with two slots, Lightning Bolt gets one of them', () => {
    expect(castSpells('wizard', 4, { ...TEN, int: 16 }).some((s) => s.level === 3)).toBe(false);
    // Wizard 5: 1 slot + 1 bonus (Int 16, +3) = 2: Fireball 1, Lightning Bolt 1.
    const w5 = castSpells('wizard', 5, { ...TEN, int: 16 }).filter((s) => s.level === 3);
    expect(w5.map((s) => [s.id, s.uses, s.dc, s.cl])).toEqual([['fireball', 1, 16, 5], ['lightningBolt', 1, 16, 5]]);
    // Int 13: no bonus 3rd-level spell, so the one slot is Fireball.
    expect(castSpells('wizard', 5, { ...TEN, int: 13 }).filter((s) => s.level === 3).map((s) => [s.id, s.uses])).toEqual([['fireball', 1]]);
  });

  it('a sorcerer gets 3rd-level spells at 6; a cleric at 5 with the domain slot; a bard at 7 only with a bonus spell', () => {
    expect(castSpells('sorcerer', 5, { ...TEN, cha: 16 }).some((s) => s.level === 3)).toBe(false);
    expect(castSpells('sorcerer', 6, { ...TEN, cha: 16 }).filter((s) => s.level === 3).map((s) => [s.id, s.uses])).toEqual([['fireball', 3], ['lightningBolt', 1]]);
    // Cleric 5, Wis 14: 1 slot + 1 domain slot = 2: Cure Serious Wounds 1, Searing Light 1.
    expect(castSpells('cleric', 5, { ...TEN, wis: 14 }).filter((s) => s.level === 3).map((s) => [s.id, s.uses])).toEqual([['cureSeriousWounds', 1], ['searingLight', 1]]);
    expect(castSpells('bard', 7, { ...TEN, cha: 14 }).some((s) => s.level === 3)).toBe(false);
    expect(castSpells('bard', 7, { ...TEN, cha: 16 }).filter((s) => s.level === 3).map((s) => [s.id, s.uses])).toEqual([['cureSeriousWounds', 1]]);
  });
});

describe('Fireball and Lightning Bolt', () => {
  it('Fireball: every creature in the 20-ft. spread saves for half, allies too; undergrowth catches fire', () => {
    const map = ['..........', '..........', '.....T....', '..........', '..........'];
    const b = rigged(map, [{ def: wiz([fireball]), pos: at(0, 0) }, { def: ghoulAt('g1'), pos: at(5, 2) }, { def: ghoulAt('g2'), pos: at(6, 3) }, { def: brannoc, pos: at(4, 3) }], [5, 20, 5]);
    b.exec({ t: 'cast', spell: 'fireball', at: at(5, 3) });
    expect(damageTo(b, 'g1', /^fire \(Fireball\)/)).toBe(1);
    expect(b.log.filter((l) => /Reflex save vs Fireball/.test(l.text))).toHaveLength(3);
    expect(damageTo(b, 'brannoc', /^fire \(Fireball\)/)).toBe(1); // the save of 20 halves it, it still hurts
    expect(b.field(at(5, 2)).fire).toBeDefined();
    expect(b.unit('ilsabet').spells![0].uses).toBe(0);
  });

  it('Lightning Bolt: a 120-ft. line from the caster through the square, stopped by a wall', () => {
    const map = ['..........', '..........', '......#...', '..........'];
    const b = rigged(map, [{ def: wiz([bolt]), pos: at(0, 2) }, { def: ghoulAt('g1'), pos: at(3, 2) }, { def: ghoulAt('g2'), pos: at(8, 2) }, { def: ghoulAt('g3'), pos: at(3, 0) }]);
    const line = b.spellArea(b.unit('ilsabet'), 'lightningBolt', at(2, 2))!;
    expect(line).toEqual([at(1, 2), at(2, 2), at(3, 2), at(4, 2), at(5, 2)]);
    b.exec({ t: 'cast', spell: 'lightningBolt', at: at(2, 2) });
    expect(damageTo(b, 'g1', /^electricity/)).toBe(1);
    expect(damageTo(b, 'g2', /^electricity/)).toBe(0); // behind the wall
    expect(damageTo(b, 'g3', /^electricity/)).toBe(0); // off the line
  });

  it('SRD evasion: a rogue who saves takes no damage', () => {
    const rogue: UnitDef = { ...hero('pell'), side: 'monsters', evasion: true };
    const b = rigged(['........', '........', '........'], [{ def: wiz([fireball]), pos: at(0, 0) }, { def: rogue, pos: at(5, 1) }], [20]);
    b.exec({ t: 'cast', spell: 'fireball', at: at(5, 1) });
    expect(b.log.some((l) => l.text.includes('takes no damage (evasion)'))).toBe(true);
    expect(b.unit('pell').hp).toBe(b.unit('pell').maxHp);
  });

  it('the AI casts Fireball on two foes with no ally in the area', () => {
    const b = rigged(Array(9).fill('.........'), [{ def: wiz([fireball, { id: 'magicMissile', uses: 3, dc: 0, level: 1 }]), pos: at(0, 0) }, { def: ghoulAt('g1'), pos: at(6, 6) }, { def: ghoulAt('g2'), pos: at(7, 6) }]);
    takeAiTurn(b);
    expect(b.log.some((l) => l.text.includes('casts Fireball'))).toBe(true);
  });
});

describe('Searing Light and Cure Serious Wounds', () => {
  const cleric = (spells: SpellKnown[]): UnitDef => ({ ...hero('brother'), spells });
  it('Searing Light: a ranged touch attack; caster level 5 is 5d6 on an undead (5 dice), 2d8 on others', () => {
    expect(spellEffect('searingLight', 5)).toBe('ray, 2d8 (undead 5d6)');
    const b = rigged(OPEN6, [{ def: cleric([{ id: 'searingLight', uses: 1, dc: 15, level: 3, cl: 5 }]), pos: at(0, 0) }, { def: ghoulAt('g1'), pos: at(5, 5) }], [19]);
    b.exec({ t: 'cast', spell: 'searingLight', at: at(5, 5) });
    expect(b.log.some((l) => /touch AC \d+, hit/.test(l.text))).toBe(true);
    expect(damageTo(b, 'g1', /^light \(Searing Light\)/)).toBe(1);
  });

  it('Cure Serious Wounds heals 3d8 + caster level (at most +15)', () => {
    const b = rigged(OPEN6, [{ def: cleric([{ id: 'cureSeriousWounds', uses: 1, dc: 15, level: 3, cl: 5 }]), pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: ghoulAt('g1'), pos: at(5, 5) }]);
    const t = b.unit('brannoc');
    t.hp = 1;
    b.exec({ t: 'cast', spell: 'cureSeriousWounds', at: at(1, 0) });
    expect(t.hp).toBeGreaterThanOrEqual(1 + 3 + 5);
    expect(b.log.some((l) => /heals \d+ \(Cure Serious Wounds: \d\+\d\+\d\+5 = \d+\)/.test(l.text))).toBe(true);
  });
});

const OPEN6 = Array(6).fill('......');

describe('reserve feats (D-339)', () => {
  const burst = reserveSpells(['Fiery Burst'])[0];

  it('Fiery Burst: a 5-ft. burst within 30 ft., 1d6 per level of the fire spell held; no attack of opportunity; the spell stays', () => {
    const b = rigged(OPEN6, [{ def: wiz([fireball, burst]), pos: at(0, 0) }, { def: ghoulAt('g1'), pos: at(1, 0) }, { def: ghoulAt('g2'), pos: at(3, 3) }], [5]);
    const u = b.unit('ilsabet');
    expect(reservePower(u.spells, 'fieryBurst')).toEqual({ level: 3, dc: 16 });
    expect(b.spellArea(u, 'fieryBurst', at(4, 4))).toEqual([at(3, 3), at(4, 3), at(3, 4), at(4, 4)]);
    expect(b.spellArea(u, 'fieryBurst', at(5, 5))).toBeNull(); // 30 ft. away is in range; the corner here is past it
    b.exec({ t: 'cast', spell: 'fieryBurst', at: at(4, 4) });
    expect(b.log.some((l) => l.text.includes('uses Fiery Burst (from a level 3 spell held ready)'))).toBe(true);
    expect(b.log.some((l) => /attack of opportunity/i.test(l.text))).toBe(false); // the ghoul next to the caster gets none
    expect(damageTo(b, 'g2', /^fire \(Fiery Burst\)/)).toBe(1);
    expect(u.spells!.find((s) => s.id === 'fireball')!.uses).toBe(1);
    expect(b.budget.standard).toBe(false);
  });

  it('a reserve feat works only while a matching spell has a use left; a scroll does not count', () => {
    const b = rigged(OPEN6, [{ def: wiz([{ ...fireball, uses: 0 }, { ...fireball, scroll: true }, burst]), pos: at(0, 0) }, { def: ghoulAt('g1'), pos: at(4, 4) }]);
    const u = b.unit('ilsabet');
    expect(b.spell(u, 'fieryBurst')).toBeUndefined();
    expect(() => b.exec({ t: 'cast', spell: 'fieryBurst', at: at(4, 4) })).toThrow(/cannot cast Fiery Burst/);
    expect(knownSpells(u).find((s) => s.id === 'fieryBurst')).toMatchObject({ uses: 0, power: 0 });
    expect(rowMeta(bookRows(u, undefined, null, 0)[0])).toBe('Reserve · no matching spell left');
  });

  it("Acidic Splatter: a ranged touch attack, 1d6 acid per level of the acid spell held (Melf's Acid Arrow: 2d6)", () => {
    const acid: SpellKnown = { id: 'acidArrow', uses: 1, dc: 15, level: 2, cl: 3 };
    const b = rigged(OPEN6, [{ def: wiz([acid, ...reserveSpells(['Acidic Splatter'])]), pos: at(0, 0) }, { def: ghoulAt('g1'), pos: at(4, 4) }], [19]);
    expect(spellEffect('acidicSplatter', 1, 2)).toBe('ranged touch within 30 ft., 2d6 acid; no AoO');
    b.exec({ t: 'cast', spell: 'acidicSplatter', at: at(4, 4) });
    expect(damageTo(b, 'g1', /^acid \(Acidic Splatter\)/)).toBe(1);
    expect(b.unit('ilsabet').spells![0].uses).toBe(1);
  });

  it('Storm Bolt: one foe within 30 ft., Reflex half', () => {
    const b = rigged(OPEN6, [{ def: wiz([bolt, ...reserveSpells(['Storm Bolt'])]), pos: at(0, 0) }, { def: ghoulAt('g1'), pos: at(4, 4) }], [20]);
    b.exec({ t: 'cast', spell: 'stormBolt', at: at(4, 4) });
    expect(b.log.some((l) => l.text.includes('Reflex save vs Storm Bolt') && l.text.includes('saved'))).toBe(true);
    expect(damageTo(b, 'g1', /^electricity \(Storm Bolt\)/)).toBe(1);
  });

  it('Touch of Healing: 1 hit point per level of the healing spell held, never above half hit points', () => {
    const cures: SpellKnown[] = [{ id: 'cureLightWounds', uses: 1, dc: 13, level: 1, cl: 3 }, { id: 'cureModerateWounds', uses: 1, dc: 14, level: 2, cl: 3 }];
    const b = rigged(OPEN6, [{ def: { ...hero('brother'), spells: [...cures, ...reserveSpells(['Touch of Healing'])] }, pos: at(0, 0) }, { def: brannoc, pos: at(1, 0) }, { def: ghoulAt('g1'), pos: at(5, 5) }]);
    const t = b.unit('brannoc');
    const half = Math.floor(t.maxHp / 2);
    t.hp = half - 1;
    b.exec({ t: 'cast', spell: 'touchOfHealing', at: at(1, 0) });
    expect(t.hp).toBe(half); // 2 for the 2nd-level cure, cut to half
    expect(b.spellArea(b.unit('brother'), 'touchOfHealing', at(1, 0))).toBeNull(); // at half now: nothing to heal
  });

  it('each reserve feat adds +1 caster level to spells of its kind', () => {
    const spells = [fireball, burst];
    expect(casterLevelOf(spells, fireball)).toBe(6);
    expect(casterLevelOf(spells, bolt)).toBe(5);
  });

  it('the feat needs the ability to cast 2nd-level spells and a spell of its kind', () => {
    const w = (level: number) => newCharacter({ name: 'W', race: 'human', cls: 'wizard', level, base: { ...TEN, int: 16 }, method: 'pointBuy' });
    expect(featProblem(w(1), 'Acidic Splatter', [])).toBe('Acidic Splatter needs the ability to cast 2nd-level spells.');
    expect(featProblem(w(3), 'Acidic Splatter', [])).toBeNull();
    expect(featProblem(w(3), 'Fiery Burst', [])).toBe('Fiery Burst needs a fire spell you can cast.');
    expect(featProblem(w(5), 'Fiery Burst', [])).toBeNull();
    const c5 = newCharacter({ name: 'C', race: 'human', cls: 'cleric', level: 5, base: { ...TEN, wis: 14 }, method: 'pointBuy' });
    expect(featProblem(c5, 'Touch of Healing', [])).toBeNull();
    const f5 = newCharacter({ name: 'F', race: 'human', cls: 'fighter', level: 5, base: TEN, method: 'pointBuy' });
    expect(featProblem(f5, 'Touch of Healing', [])).toBe('Touch of Healing needs the ability to cast 2nd-level spells.');
  });

  it("a hero's reserve feats go into battle after the bag scrolls, and never spend a use", () => {
    const c = { ...newCharacter({ name: 'W', race: 'human', cls: 'wizard', level: 5, base: { ...TEN, int: 16 }, method: 'pointBuy' }), feats: ['Fiery Burst'] };
    const def = toUnitDef(c, { scrolls: { scrollGrease: 1 } });
    const ids = def.spells!.map((s) => s.id);
    expect(ids.slice(-2)).toEqual(['grease', 'fieryBurst']);
    expect(def.spells!.at(-1)).toMatchObject({ reserve: true, uses: 1 });
  });
});

describe('Web leaves older saves cleanly (D-338)', () => {
  it('scrolls of Web in the bag become scrolls of Melf\'s Acid Arrow; a spent Web use is dropped', () => {
    const raw = { story: {}, party: { bag: { scrollWeb: 2, scrollAcidArrow: 1 }, members: [{ look: { color: '#123456', shape: 'circle' }, spentSpells: { web: 1, grease: 1 } }] } } as Record<string, unknown>;
    repair(raw);
    const party = raw.party as { bag: Record<string, number>; members: Array<Record<string, unknown>> };
    expect(party.bag).toEqual({ scrollAcidArrow: 3 });
    expect(party.members[0].spentSpells).toEqual({ grease: 1 });
  });
});

describe('reserve feats on the action bar', () => {
  it('a reserve feat is on the bar only while a spell of its kind has a use left', async () => {
    const { heroActs } = await import('../src/game/actionBar');
    const burst = reserveSpells(['Fiery Burst'])[0];
    const b = rigged(OPEN6, [{ def: wiz([{ ...fireball, uses: 0 }, { id: 'magicMissile', uses: 2, dc: 0, level: 1 }, burst]), pos: at(0, 0) }, { def: ghoulAt('g1'), pos: at(4, 4) }]);
    const ids = (ring?: Array<'fieryBurst' | 'magicMissile'>) => heroActs(b, b.current(), ring).filter((a) => a.kind === 'spell').map((a) => (a.kind === 'spell' ? a.id : ''));
    expect(ids()).toEqual(['magicMissile']);
    expect(ids(['fieryBurst', 'magicMissile'])).toEqual(['magicMissile']);
    b.current().spells![0].uses = 1;
    expect(ids(['fieryBurst', 'magicMissile'])).toEqual(['fieryBurst', 'magicMissile']);
  });
});

describe('a level-5 party from an older save (D-338, D-339)', () => {
  it('casts 3rd-level spells after a reload with no level-up, and can take a reserve feat at the shrine', async () => {
    const { previewRespec } = await import('../src/rpg/respec');
    const { validBuild } = await import('../src/rpg/character');
    const base = { str: 8, dex: 13, con: 14, int: 16, wis: 10, cha: 10 };
    const w5 = newCharacter({ name: 'W', race: 'human', cls: 'wizard', level: 5, base, method: 'pointBuy' });
    // An older save has the hero's class, level and scores, and no record of spells: they come from the class table.
    const old = JSON.parse(JSON.stringify(w5));
    expect(toUnitDef(old).spells!.filter((s) => s.level === 3).map((s) => s.id)).toEqual(['fireball', 'lightningBolt']);
    const { hero } = previewRespec(old, { race: 'human', cls: 'wizard', base, increases: ['int'], feats: [...old.feats.slice(0, -1), 'Fiery Burst'] });
    expect(hero.feats).toContain('Fiery Burst');
    expect(validBuild(hero)).toEqual([]);
    expect(toUnitDef(hero).spells!.some((s) => s.id === 'fieryBurst' && s.reserve)).toBe(true);
  });
});
