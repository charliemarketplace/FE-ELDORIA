import { describe, expect, it } from 'vitest';
import { heroActs, ringPlace } from '../src/game/actionBar';
import {
  autoStars, bookRows, bookTabs, cleanPrefs, filterSummary, knownSpells, noteCast, RING_CAP, ringOf, rowMeta, rowValue,
  spellDamage, swapStar, tabOf, toggleStar,
} from '../src/game/spellBook';
import { squareMenu } from '../src/game/squareMenu';
import type { SpellId, SpellKnown } from '../src/rules/units';
import { at, beetle, brannoc, ilsabet, rigged } from './helpers';

// D-286: the spell picker. Starred spells ride on L and R; the book holds every spell, with tabs, sort and filter.
const caster = (spells: SpellKnown[]) => ({ spells });
const sorc = caster([
  { id: 'magicMissile', uses: 3, dc: 0, level: 1, cl: 3 },
  { id: 'grease', uses: 2, dc: 13, level: 1 },
  { id: 'acidArrow', uses: 1, dc: 13, level: 2, cl: 3, scroll: true },
]);

describe('the spells a caster knows', () => {
  it('one row per spell, by level then name; a scroll adds its uses', () => {
    const u = caster([...sorc.spells, { id: 'magicMissile', uses: 1, dc: 0, level: 1, scroll: true }]);
    const k = knownSpells(u);
    expect(k.map((s) => s.id)).toEqual(['grease', 'magicMissile', 'acidArrow']);
    expect(k.find((s) => s.id === 'magicMissile')).toMatchObject({ uses: 4, scroll: false, school: 'evo', role: 'dmg' });
    expect(k.find((s) => s.id === 'acidArrow')).toMatchObject({ scroll: true, level: 2 });
  });

  it('Magic Missile: missiles of 1d4+1 by caster level (1 at CL 1, 2 at CL 3, 5 at CL 9); Grease does no damage', () => {
    expect(spellDamage('magicMissile')).toMatchObject({ min: 2, max: 5, vsTarget: false });
    expect(spellDamage('magicMissile', null, 3)).toMatchObject({ min: 4, max: 10, avg: 7, vsTarget: false });
    expect(spellDamage('magicMissile', beetle, 3)).toMatchObject({ max: 10, vsTarget: true, immune: false });
    expect(spellDamage('magicMissile', null, 20)?.max).toBe(25);
    expect(spellDamage('grease')).toBeNull();
  });
});

describe('the starred ring on L and R', () => {
  it('8 or fewer spells: all of them are starred to start, so L and R reach every spell as before', () => {
    expect(ringOf(sorc, undefined)).toEqual(['grease', 'magicMissile', 'acidArrow']);
  });

  it('more than 8: the starter set is recent casts, the best damage spell, the highest control spell, then the rest, capped at 8', () => {
    // Only three battle spells exist today; fake ids stand in for a big book (no damage, so no damage lookup).
    const fake = Array.from({ length: 9 }, (_, i) => ({ id: `f${i}` as SpellId, name: `f${i}`, level: 1 + (i % 3), school: 'con' as const, role: (i === 4 ? 'ctrl' : 'util') as 'ctrl' | 'util', uses: 1, scroll: false, cl: 1 }));
    const mm = { id: 'magicMissile' as SpellId, name: 'Magic Missile', level: 1, school: 'evo' as const, role: 'dmg' as const, uses: 2, scroll: false, cl: 1 };
    const got = autoStars([...fake, mm], ['f8']);
    expect(got).toHaveLength(RING_CAP);
    expect(got.slice(0, 3)).toEqual(['f8', 'magicMissile', 'f4']);
  });

  it('starring and unstarring makes the ring the player\'s own; a gone spell drops off', () => {
    const off = toggleStar(sorc, undefined, 'grease');
    expect(off.full).toBeFalsy();
    expect(off.prefs.stars).toEqual(['magicMissile', 'acidArrow']);
    expect(ringOf(sorc, off.prefs)).toEqual(['magicMissile', 'acidArrow']);
    const on = toggleStar(sorc, off.prefs, 'grease');
    expect(on.prefs.stars).toEqual(['magicMissile', 'acidArrow', 'grease']);
    expect(ringOf(caster([{ id: 'acidArrow', uses: 1, dc: 13, level: 2 }]), on.prefs)).toEqual(['acidArrow']);
    expect(ringOf(sorc, { stars: [] })).toEqual([]);
  });

  it('swap: the new star takes the dropped star\'s place on the ring', () => {
    expect(swapStar(sorc, { stars: ['magicMissile', 'acidArrow'] }, 'acidArrow', 'grease').stars).toEqual(['magicMissile', 'grease']);
    expect(swapStar(sorc, { stars: ['magicMissile', 'acidArrow'] }, 'magicMissile', 'acidArrow').stars).toEqual(['acidArrow']);
  });

  it('heroActs with a ring: spells in ring order, a spell with no uses left skipped, weapons first as before', () => {
    const b = rigged(Array(9).fill('.........'), [{ def: ilsabet, pos: at(1, 4) }, { def: beetle, pos: at(5, 4) }]);
    const u = b.current();
    const plain = heroActs(b, u).filter((a) => a.kind === 'spell').map((a) => (a as { id: string }).id);
    expect(plain).toEqual(expect.arrayContaining(['magicMissile', 'acidArrow']));
    const ring = heroActs(b, u, ['acidArrow', 'magicMissile']).filter((a) => a.kind === 'spell').map((a) => (a as { id: string }).id);
    expect(ring).toEqual(['acidArrow', 'magicMissile']);
    const one = heroActs(b, u, ['magicMissile']).filter((a) => a.kind === 'spell').map((a) => (a as { id: string }).id);
    expect(one).toEqual(['magicMissile']);
    expect(heroActs(b, u, ['magicMissile'])[0].kind).toBe('weapon');
  });

  it('ringPlace: the action before and after, and the place on the bar', () => {
    const b = rigged(Array(9).fill('.........'), [{ def: ilsabet, pos: at(1, 4) }, { def: beetle, pos: at(5, 4) }]);
    const acts = heroActs(b, b.current());
    const p = ringPlace(acts, acts[1]);
    expect(p).toMatchObject({ prev: acts[0], next: acts[2 % acts.length], place: 2, count: acts.length });
    expect(ringPlace(acts, { kind: 'spell', id: 'grease' }).place).toBe(0);
  });
});

describe('the spellbook list', () => {
  it('tabs: starred, all, then only the levels the caster has', () => {
    expect(bookTabs(knownSpells(sorc))).toEqual(['star', 'all', 1, 2]);
    expect(tabOf(knownSpells(sorc), { tab: '2' })).toBe(2);
    expect(tabOf(knownSpells(sorc), { tab: '5' })).toBe('star');
  });

  it('max damage against the target first, then the spells that do no damage by level', () => {
    const rows = bookRows(sorc, undefined, beetle, 'all', 'damage', []);
    // Melf's Acid Arrow at caster level 3: 2d4 now and 2d4 the next round (4-16) beats Magic Missile's 4-10.
    expect(rows.map((r) => r.id)).toEqual(['acidArrow', 'magicMissile', 'grease']);
    expect(rowValue(rows[1])).toEqual({ big: '10', small: 'vs target' });
    expect(rowValue(rows[2])).toEqual({ big: '—', small: 'Ctrl' });
    expect(rowValue(bookRows(sorc, undefined, null, 'all', 'damage', [])[1])).toEqual({ big: '10', small: 'max' });
    expect(rowMeta(rows[1])).toBe('L1 Evo · 4–10 · 3 left');
    expect(rowMeta(rows[0])).toBe('L2 Con · 4–16 · 1 left (scroll)');
  });

  it('level tab, school filter, name and recent sorts; the starred tab keeps ring order', () => {
    expect(bookRows(sorc, undefined, null, 1, 'name', []).map((r) => r.id)).toEqual(['grease', 'magicMissile']);
    expect(bookRows(sorc, undefined, null, 'all', 'level', ['con']).map((r) => r.id)).toEqual(['grease', 'acidArrow']);
    const p = noteCast(noteCast(undefined, 'acidArrow'), 'grease');
    expect(p.recent).toEqual(['grease', 'acidArrow']);
    expect(bookRows(sorc, p, null, 'all', 'recent', []).map((r) => r.id)).toEqual(['grease', 'acidArrow', 'magicMissile']);
    const mine = { stars: ['acidArrow', 'grease'] };
    const star = bookRows(sorc, mine, null, 'star', 'name', []);
    expect(star.map((r) => [r.id, r.star])).toEqual([['acidArrow', 'mine'], ['grease', 'mine']]);
    expect(bookRows(sorc, undefined, null, 'star', 'name', []).every((r) => r.star === 'auto')).toBe(true);
  });

  it('the summary chip names the filters on, and is empty with none', () => {
    expect(filterSummary(sorc, undefined, 'all', 'damage', [], 3)).toBe('');
    expect(filterSummary(sorc, undefined, 1, 'damage', ['evo'], 1)).toMatch(/Evo.*Max dmg.*1\/3/);
  });
});

describe('the square menu reaches the book', () => {
  const opts = { mode: 'move' as const, weapon: 0, avoid: false };
  const sword = { kind: 'weapon' as const, index: 0, power: false };

  it('a foe: All spells shows only when a castable spell is off the ring', () => {
    const b = rigged(Array(9).fill('.........'), [{ def: ilsabet, pos: at(1, 4) }, { def: beetle, pos: at(5, 4) }]);
    const u = b.current();
    expect(squareMenu(b, u, at(5, 4), { ...opts, ring: ['magicMissile', 'acidArrow'] }, sword).map((i) => i.id)).not.toContain('book');
    const items = squareMenu(b, u, at(5, 4), { ...opts, ring: ['magicMissile'] }, sword);
    expect(items.find((i) => i.id === 'book')).toMatchObject({ label: 'All spells (2)', sub: '1 not on L and R' });
  });

  it("every hero's own square: the action book (D-359), a fighter's too", () => {
    const b = rigged(Array(9).fill('.........'), [{ def: ilsabet, pos: at(1, 4) }, { def: beetle, pos: at(8, 8) }]);
    expect(squareMenu(b, b.current(), b.current().pos, opts, sword).map((i) => i.id)).toContain('book');
    const f = rigged(Array(9).fill('.........'), [{ def: brannoc, pos: at(1, 4) }, { def: beetle, pos: at(8, 8) }]);
    expect(squareMenu(f, f.current(), f.current().pos, opts, sword).find((i) => i.id === 'book')).toMatchObject({ label: 'Action book' });
  });
});

describe('spell picker prefs in a save', () => {
  it('cleanPrefs keeps what the game knows and drops the rest', () => {
    expect(cleanPrefs(undefined)).toBeUndefined();
    expect(cleanPrefs('x')).toBeUndefined();
    expect(cleanPrefs({ stars: ['acidArrow', 'nope', 'acidArrow', 3], schools: ['evo', 'zzz'], sort: 'bogus', tab: '2', recent: ['grease', 'x'] }))
      .toEqual({ stars: ['acidArrow'], schools: ['evo'], tab: '2', recent: ['grease'] });
    expect(cleanPrefs({ stars: [] })).toEqual({ stars: [] });
    expect(cleanPrefs({ sort: 'zzz' })).toBeUndefined();
  });
});
