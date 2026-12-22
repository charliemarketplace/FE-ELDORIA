import { describe, expect, it } from 'vitest';
import { applyBattleResult, newCharacter, partyUnitDefs, suggestedParty } from '../src/rpg/character';
import { item, ITEMS, POTION_IDS, SCROLL_IDS, SCROLLS, scrollDc, scrollPrice } from '../src/rpg/items';
import { CONSUMABLE_RANKS, CONSUMABLE_STOCK, guildRank, stockFor, VERAS_STALL } from '../src/rpg/shop';
import { ARENA_ALCHEMIST } from '../src/rpg/tutorialArena';
import type { Session } from '../src/rpg/session';
import type { Party } from '../src/rpg/types';
import { POTIONS, type SpellKnown, type UnitDef } from '../src/rules/units';
import { at, brannoc, ghoul, rigged } from './helpers';

const OPEN6 = ['......', '......', '......', '......', '......', '......'];
const TEN = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
const withSpells = (def: UnitDef, spells: SpellKnown[]): UnitDef => ({ ...def, spells });
const potion = (id: keyof typeof POTIONS, uses = 1): SpellKnown => ({ id, uses, dc: 0, level: POTIONS[id].level, cl: POTIONS[id].cl, potion: true });
const ranked = (rank?: string): Session => ({ state: { story: { flags: rank ? { guild_rank: rank } : {} } } }) as unknown as Session;

describe('scrolls and potions as items (D-344)', () => {
  it('every scroll is an item at the SRD price and save DC for its spell level and caster level', () => {
    expect(SCROLL_IDS.length).toBe(12);
    for (const id of SCROLL_IDS) {
      const sc = SCROLLS[id];
      expect(ITEMS[id], id).toBeDefined();
      expect(item(id).price, id).toBe(scrollPrice(sc.level, sc.cl));
      expect(sc.cl, id).toBe([0, 1, 3, 5][sc.level]);
    }
    expect([1, 2, 3].map(scrollDc)).toEqual([11, 13, 14]);
    expect(item('scrollGrease').price).toBe(25);
    expect(item('scrollAcidArrow').price).toBe(150);
    expect(item('scrollFireball').price).toBe(375);
  });

  it('every potion is an item at the SRD price: 50 gp x spell level x caster level', () => {
    for (const id of POTION_IDS) expect(item(id).price, id).toBe(50 * POTIONS[id].level * POTIONS[id].cl);
    expect(item('potionEnlarge').price).toBe(250);
    expect(item('potionCureSerious').price).toBe(750);
  });
});

describe('sharing scrolls and potions out before a battle (D-344)', () => {
  const party = (bag: Record<string, number>): Party => ({ mode: 'custom', members: suggestedParty(), bag });

  it('a scroll stack goes to the first hero whose class casts the spell, at the scroll level and caster level', () => {
    const p = party({ scrollFireball: 2, scrollCureSerious: 1, scrollGrease: 1 });
    const defs = partyUnitDefs(p);
    const wizard = defs[p.members.findIndex((c) => c.cls === 'wizard')];
    const cleric = defs[p.members.findIndex((c) => c.cls === 'cleric')];
    expect(wizard.spells?.find((s) => s.scroll && s.id === 'fireball')).toMatchObject({ uses: 2, dc: 14, level: 3, cl: 5 });
    expect(wizard.spells?.find((s) => s.scroll && s.id === 'grease')).toMatchObject({ uses: 1, dc: 11, level: 1 });
    expect(cleric.spells?.find((s) => s.scroll && s.id === 'cureSeriousWounds')).toMatchObject({ uses: 1, level: 3, cl: 5 });
  });

  it('potions go round the party one at a time; Enlarge Person goes to the fighter first', () => {
    const p = party({ potionCureLight: 5, potionEnlarge: 1 });
    const defs = partyUnitDefs(p);
    const counts = defs.map((d) => d.spells?.find((s) => s.id === 'potionCureLight')?.uses ?? 0);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(5);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    const fighter = defs[p.members.findIndex((c) => c.cls === 'fighter')];
    expect(fighter.spells?.find((s) => s.id === 'potionEnlarge')).toMatchObject({ uses: 1, potion: true, cl: 5 });
  });

  it('after a battle, used scrolls and potions leave the bag and the rest stay', () => {
    const p = party({ scrollFireball: 2, potionCureLight: 4 });
    const defs = partyUnitDefs(p);
    const units = defs.map((d) => ({
      id: d.id, hp: d.hp, down: false,
      spells: d.spells?.map((s) => (s.scroll && s.id === 'fireball' ? { ...s, uses: s.uses - 1 } : s.potion ? { ...s, uses: 0 } : s)),
    }));
    applyBattleResult(p, units);
    expect(p.bag).toEqual({ scrollFireball: 1 });
  });
});

describe('drinking a potion in battle (D-344)', () => {
  it('heals the drinker at the potion caster level, takes the standard action and a use', () => {
    const b = rigged(OPEN6, [{ def: withSpells(brannoc, [potion('potionCureModerate', 2)]), pos: at(0, 0) }, { def: ghoul, pos: at(5, 5) }]);
    const u = b.current();
    u.hp = 1;
    b.exec({ t: 'cast', spell: 'potionCureModerate', at: u.pos });
    // 2d8 + 3: at least 5.
    expect(u.hp).toBeGreaterThanOrEqual(6);
    expect(u.spells?.[0].uses).toBe(1);
    expect(b.canStandard(u)).toBe(false);
    expect(b.log.some((l) => l.text.includes('drinks a Potion of Cure Moderate Wounds'))).toBe(true);
  });

  it('is drunk only by the hero who carries it, never handed to an ally', () => {
    const ally = { ...brannoc, id: 'ally', name: 'Ally', short: 'Ally' };
    const b = rigged(OPEN6, [{ def: withSpells(brannoc, [potion('potionCureLight')]), pos: at(0, 0) }, { def: ally, pos: at(1, 0) }, { def: ghoul, pos: at(5, 5) }]);
    expect(b.spellArea(b.current(), 'potionCureLight', at(1, 0))).toBeNull();
    expect(b.spellArea(b.current(), 'potionCureLight', at(0, 0))).toEqual([at(0, 0)]);
  });

  it('a potion of Enlarge Person makes the drinker Large for 10 rounds per caster level, as a standard action', () => {
    const b = rigged(OPEN6, [{ def: withSpells(brannoc, [potion('potionEnlarge')]), pos: at(1, 1) }, { def: ghoul, pos: at(5, 5) }]);
    const u = b.current();
    b.exec({ t: 'cast', spell: 'potionEnlarge', at: u.pos });
    expect(u.size).toBe('large');
    expect(u.enlarged?.rounds).toBe(50);
    expect(b.budget.move).toBe(true);
  });

  it('works in a rage: drinking is not casting', () => {
    const b = rigged(OPEN6, [{ def: withSpells(brannoc, [potion('potionCureLight')]), pos: at(0, 0) }, { def: ghoul, pos: at(5, 5) }]);
    const u = b.current();
    u.hp = 1;
    u.rageRounds = 3;
    b.exec({ t: 'cast', spell: 'potionCureLight', at: u.pos });
    expect(u.hp).toBeGreaterThan(1);
  });
});

describe('shop stock by guild rank (D-344)', () => {
  it('1st-level scrolls sell from the start; 2nd-level scrolls and 300 gp potions from rank E; 3rd-level scrolls from rank D', () => {
    expect(guildRank(ranked())).toBe('F');
    const f = stockFor(ranked('F'), VERAS_STALL);
    expect(f).toContain('scrollMagicMissile');
    expect(f).toContain('scrollAcidArrow');
    expect(f).not.toContain('potionCureModerate');
    expect(f).not.toContain('scrollFireball');
    const e = stockFor(ranked('E'), VERAS_STALL);
    expect(e).toContain('potionCureModerate');
    expect(e).toContain('potionEnlarge');
    expect(e).not.toContain('scrollFireball');
    const d = stockFor(ranked('D'), VERAS_STALL);
    expect(d).toContain('scrollFireball');
    expect(d).toContain('potionCureSerious');
    expect(stockFor(ranked('C'), VERAS_STALL)).toEqual(VERAS_STALL.stock);
  });

  it('every ranked item is in the consumable stock, and the arena alchemist follows the same ladder', () => {
    for (const id of Object.keys(CONSUMABLE_RANKS)) expect(CONSUMABLE_STOCK, id).toContain(id);
    expect(stockFor(ranked('F'), ARENA_ALCHEMIST)).not.toContain('scrollFireball');
    expect(stockFor(ranked('D'), ARENA_ALCHEMIST)).toContain('scrollFireball');
  });

  it('a hero made at any level still shares scrolls only to classes that cast the spell', () => {
    const fighter = newCharacter({ name: 'F', race: 'human', cls: 'fighter', level: 5, base: TEN, method: 'pointBuy' });
    const defs = partyUnitDefs({ mode: 'custom', members: [fighter], bag: { scrollFireball: 1 } });
    expect(defs[0].spells?.some((s) => s.id === 'fireball')).toBeFalsy();
  });
});

describe('potions on the action bar, not in the spellbook (D-344)', () => {
  it('a potion is on the bar after the spells, even with a ring of starred spells, and the book leaves it out', async () => {
    const { heroActs, actParts } = await import('../src/game/actionBar');
    const { knownSpells } = await import('../src/game/spellBook');
    const spells: SpellKnown[] = [{ id: 'magicMissile', uses: 2, dc: 0, level: 1 }, potion('potionCureLight', 2)];
    const b = rigged(OPEN6, [{ def: withSpells(brannoc, spells), pos: at(0, 0) }, { def: ghoul, pos: at(5, 5) }]);
    const u = b.current();
    const ids = (ring?: Array<'magicMissile'>) => heroActs(b, u, ring).filter((a) => a.kind === 'spell').map((a) => (a.kind === 'spell' ? a.id : ''));
    expect(ids()).toEqual(['magicMissile', 'potionCureLight']);
    expect(ids(['magicMissile'])).toEqual(['magicMissile', 'potionCureLight']);
    expect(knownSpells(u).map((s) => s.id)).toEqual(['magicMissile']);
    expect(actParts(u, { kind: 'spell', id: 'potionCureLight' })).toMatchObject({ icon: '⚗', reach: 'you' });
  });
});
