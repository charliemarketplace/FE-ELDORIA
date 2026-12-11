import { describe, expect, it } from 'vitest';
import { HOUSE_RULES } from '../src/rules/houseRules';
import { TERRAIN, TerrainId } from '../src/rules/terrain';
import { SPELLS } from '../src/rules/battle';
import {
  allEntries, CATEGORIES, classEntryId, entry, houseRuleEntryId, isOpen, linkify, monsterEntryId, npcEntryId,
  placeEntryId, raceEntryId, search, spellEntryId, terrainEntryId, visible,
} from '../src/rpg/codex';
import typesSrc from '../src/rpg/types.ts?raw';
import { FIRE_BEETLE, GHOUL } from '../src/data/roster';
import type { SpellId } from '../src/rules/units';

/** The members of a string union type in src/rpg/types.ts, read from its source. */
const unionOf = (name: string): string[] => {
  const m = new RegExp(`export type ${name} =([^;]+);`).exec(typesSrc);
  if (!m) throw new Error(`no type ${name}`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
};

describe('codex entries', () => {
  const all = allEntries();

  it('has at least 60 entries', () => {
    expect(all.length).toBeGreaterThanOrEqual(60);
  });

  it('every entry has a unique id and title and non-empty text', () => {
    const ids = new Set<string>();
    const titles = new Set<string>();
    for (const e of all) {
      expect(ids.has(e.id), e.id).toBe(false);
      expect(titles.has(e.title.toLowerCase()), e.title).toBe(false);
      ids.add(e.id);
      titles.add(e.title.toLowerCase());
      expect(e.title.trim(), e.id).not.toBe('');
      expect(e.summary.trim(), e.id).not.toBe('');
      expect(e.summary.includes('\n'), `${e.id} summary is one line`).toBe(false);
      expect(e.body.length, e.id).toBeGreaterThan(0);
      for (const p of e.body) expect(p.trim(), e.id).not.toBe('');
      expect(e.keywords.length, e.id).toBeGreaterThan(0);
      expect(CATEGORIES.map((c) => c.id)).toContain(e.category);
    }
  });

  it('every see-also id exists and is not the entry itself', () => {
    for (const e of all) for (const s of e.see ?? []) {
      expect(entry(s), `${e.id} -> ${s}`).toBeDefined();
      expect(s).not.toBe(e.id);
    }
  });

  it('rules, actions, conditions, terrain and controls are always open; story things open when met', () => {
    for (const e of all) {
      if (['rules', 'actions', 'conditions', 'terrain', 'controls', 'classes', 'races'].includes(e.category)) expect(e.locked, e.id).toBe('always-open');
      if (['monsters', 'people', 'places', 'spells', 'items'].includes(e.category)) expect(e.locked, e.id).toBe('on-unlock');
    }
  });

  it('every house rule has an entry tagged with its id', () => {
    for (const r of HOUSE_RULES) {
      const e = entry(houseRuleEntryId(r.id));
      expect(e, r.id).toBeDefined();
      expect(e!.houseRule).toBe(r.id);
    }
    const tagged = all.filter((e) => e.houseRule).map((e) => e.houseRule);
    for (const id of tagged) expect(HOUSE_RULES.map((r) => r.id)).toContain(id);
  });

  it('every class and race in types.ts has an entry', () => {
    const classes = unionOf('ClassId');
    const races = unionOf('RaceId');
    expect(classes.length).toBe(9);
    expect(races.length).toBe(7);
    for (const c of classes) expect(entry(classEntryId(c as never))?.category, c).toBe('classes');
    for (const r of races) expect(entry(raceEntryId(r as never))?.category, r).toBe('races');
  });

  it('every terrain, spell and roster monster maps to an entry', () => {
    for (const t of Object.keys(TERRAIN) as TerrainId[]) expect(entry(terrainEntryId(t)), t).toBeDefined();
    for (const s of Object.keys(SPELLS) as SpellId[]) expect(entry(spellEntryId(s))?.category, s).toBe('spells');
    for (const m of [GHOUL, FIRE_BEETLE]) expect(entry(monsterEntryId(m.race))?.category, m.race).toBe('monsters');
  });

  it('story people and places have entries', () => {
    for (const npc of ['saldana', 'veras', 'theodogre', 'alco_holic', 'tamsin', 'gorza', 'haterades']) {
      expect(entry(npcEntryId(npc))?.category, npc).toBe('people');
    }
    for (const place of ['guild_hall', 'shopping_district', 'eldoria_market', 'gravewatch_ford']) {
      expect(entry(placeEntryId(place))?.category, place).toBe('places');
    }
  });

  it('covers the README rules table', () => {
    const needed = [
      'rule.attack-roll', 'rule.natural-1-20', 'rule.critical-hit', 'rule.flanking', 'rule.sneak-attack', 'rule.range-increment',
      'rule.firing-into-melee', 'rule.diagonals', 'rule.difficult-terrain', 'rule.concealment', 'rule.higher-ground',
      'rule.initiative', 'rule.flat-footed', 'action.move', 'action.standard', 'action.full-round', 'action.five-foot-step',
      'action.withdraw', 'action.full-attack', 'action.double-move', 'rule.aoo', 'rule.concentration', 'rule.cover',
      'condition.prone', 'condition.entangled', 'condition.helpless', 'condition.paralyzed', 'rule.doors',
      'rule.breaking-objects', 'rule.hardness', 'spell.grease', 'spell.web', 'spell.magic-missile', 'item.alchemists-fire',
      'control.preview', 'control.zoom', 'control.undo', 'control.ui-mode', 'control.saving',
    ];
    for (const id of needed) expect(entry(id), id).toBeDefined();
    const aoo = entry('rule.aoo')!.body.join(' ');
    expect(aoo).toMatch(/warn/i);
    expect(aoo).toMatch(/Avoid AoO/);
  });
});

describe('battle speed entry (D-226)', () => {
  it('explains each speed and is found by the words a player types', () => {
    const e = entry('control.battle-speed');
    expect(e).toBeDefined();
    const text = e!.body.join(' ');
    for (const w of ['Normal', 'Fast', 'Instant', 'Settings']) expect(text).toContain(w);
    for (const q of ['battle speed', 'animation speed', 'faster']) expect(search(q, [])[0]?.id, q).toBe('control.battle-speed');
  });
});

describe('codex search and locks', () => {
  const all = allEntries();
  const everything = all.map((e) => e.id);

  it('finds every entry first by its exact title', () => {
    for (const e of all) expect(search(e.title, everything)[0]?.id, e.title).toBe(e.id);
  });

  it('is case-insensitive and ranks title, then keyword, then body', () => {
    const r = search('FLANK', everything);
    expect(r[0].id).toBe('rule.flanking');
    const kw = search('AoO', everything);
    expect(kw[0].id).toBe('rule.aoo');
    // "Undead" is a body word in several entries; the ghoul has it as a keyword, so it ranks above body-only matches.
    const ids = search('undead', everything).map((e) => e.id);
    expect(ids.indexOf('monster.ghoul')).toBeLessThan(ids.indexOf('rule.sneak-attack'));
  });

  it('hides locked entries until they are unlocked', () => {
    expect(search('Ghoul', []).some((e) => e.id === 'monster.ghoul')).toBe(false);
    expect(visible([]).some((e) => e.id === 'monster.ghoul')).toBe(false);
    expect(visible([]).some((e) => e.id === 'rule.aoo')).toBe(true);
    expect(visible(['monster.ghoul']).some((e) => e.id === 'monster.ghoul')).toBe(true);
    expect(search('Ghoul', ['monster.ghoul'])[0].id).toBe('monster.ghoul');
    expect(isOpen(entry('person.saldana')!, [])).toBe(false);
    expect(isOpen(entry('rule.cover')!, [])).toBe(true);
  });

  it('an empty query lists every visible entry', () => {
    expect(search('  ', []).length).toBe(visible([]).length);
  });
});

describe('linkify', () => {
  it('finds "attack of opportunity" in a sentence', () => {
    const text = 'Leaving the square draws an attack of opportunity from the foe.';
    const segs = linkify(text);
    expect(segs.map((s) => s.text).join('')).toBe(text);
    expect(segs.filter((s) => s.id)).toEqual([{ text: 'attack of opportunity', id: 'rule.aoo' }]);
  });

  it('matches plurals, keeps the original case and links each entry once', () => {
    const segs = linkify('Attacks of opportunity hurt. Two more attacks of opportunity!');
    const links = segs.filter((s) => s.id);
    expect(links).toEqual([{ text: 'Attacks of opportunity', id: 'rule.aoo' }]);
  });

  it('prefers the longest match and respects word edges', () => {
    const segs = linkify('A natural 20 is a critical hit.');
    expect(segs.filter((s) => s.id).map((s) => s.id)).toEqual(['rule.natural-1-20', 'rule.critical-hit']);
    expect(linkify('Yourself and itself').some((s) => s.id)).toBe(false);
  });

  it('can skip one entry and link only open entries', () => {
    expect(linkify('Flanking gives +2.', { exclude: 'rule.flanking' }).some((s) => s.id)).toBe(false);
    expect(linkify('A ghoul bites.', { unlocked: [] }).some((s) => s.id)).toBe(false);
    expect(linkify('A ghoul bites.', { unlocked: ['monster.ghoul'] }).find((s) => s.id)?.id).toBe('monster.ghoul');
  });

  it('returns one plain segment for text with no terms', () => {
    expect(linkify('Nothing here.')).toEqual([{ text: 'Nothing here.' }]);
    expect(linkify('')).toEqual([]);
  });
});

describe('linkify across paragraphs', () => {
  it('links each entry once on a page when given a shared set', () => {
    const seen = new Set<string>();
    expect(linkify('Flanking helps.', { linked: seen }).some((s) => s.id)).toBe(true);
    expect(linkify('Flanking again.', { linked: seen }).some((s) => s.id)).toBe(false);
  });
});
