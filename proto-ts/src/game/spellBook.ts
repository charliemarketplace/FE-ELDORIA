/**
 * The spell picker (D-286), from the plan "Eldoria spell picker plan": a short ring of starred spells on L and R,
 * and a spellbook behind it with level tabs, a school filter and a sort. No Phaser here, so the tests can check it.
 * BattleScene draws the ring row and the book; the hero's stars and filters live in Character.spellPicker.
 *
 * - The ring holds up to RING_CAP starred spells, in the order the player starred them. It never sorts itself.
 * - With no stars of the player's own, the game stars a starter set (hollow stars in the book): every spell when
 *   the caster has RING_CAP or fewer, else the last spells cast, the best damage spell, one control spell and one
 *   heal or buff, then the rest by level.
 * - Max damage is a sort, never a filter. It counts against the target under the cursor when there is one (after
 *   immunity), else the printed dice. Spells with no damage go last with a role tag.
 * - The book's filters narrow the book only. L and R always step the same starred ring.
 */
import type { SpellPrefs, SpellSort } from '../rpg/types';
import { SPELLS } from '../rules/battle';
import { casterLevelOf, isReserve, missileCount, reservePower, type SpellId, type Unit } from '../rules/units';

export const RING_CAP = 8;

export type School = 'abj' | 'con' | 'div' | 'enc' | 'evo' | 'ill' | 'nec' | 'tra' | 'uni';
export const SCHOOLS: Array<{ id: School; short: string; name: string }> = [
  { id: 'abj', short: 'Abj', name: 'Abjuration' }, { id: 'con', short: 'Con', name: 'Conjuration' },
  { id: 'div', short: 'Div', name: 'Divination' }, { id: 'enc', short: 'Enc', name: 'Enchantment' },
  { id: 'evo', short: 'Evo', name: 'Evocation' }, { id: 'ill', short: 'Ill', name: 'Illusion' },
  { id: 'nec', short: 'Nec', name: 'Necromancy' }, { id: 'tra', short: 'Tra', name: 'Transmutation' },
  { id: 'uni', short: 'Uni', name: 'Universal' },
];

export type Role = 'dmg' | 'ctrl' | 'heal' | 'buff' | 'summon' | 'util';
export const ROLE_TAG: Record<Role, string> = { dmg: 'Damage', ctrl: 'Ctrl', heal: 'Heal', buff: 'Buff', summon: 'Summon', util: 'Util' };

export interface SpellInfo {
  level: number;
  school: School;
  role: Role;
  /** Damage spells: dice per hit and how many hits (Magic Missile: hits set by caster level in scaledDice). */
  dmg?: { count: number; sides: number; mod: number; hits: number; kind: string };
  /** The dice grow with the caster level or, for a reserve feat, with the level of the spell held (spellDamage). */
  scales?: boolean;
}

/** SRD level and school of each battle spell. */
export const SPELL_INFO: Record<SpellId, SpellInfo> = {
  grease: { level: 1, school: 'con', role: 'ctrl' },
  magicMissile: { level: 1, school: 'evo', role: 'dmg', dmg: { count: 1, sides: 4, mod: 1, hits: 1, kind: 'force' } },
  cureLightWounds: { level: 1, school: 'con', role: 'heal' },
  cureModerateWounds: { level: 2, school: 'con', role: 'heal' },
  bless: { level: 1, school: 'enc', role: 'buff' },
  entangle: { level: 1, school: 'tra', role: 'ctrl' },
  enlargePerson: { level: 1, school: 'tra', role: 'buff' },
  acidArrow: { level: 2, school: 'con', role: 'dmg', dmg: { count: 2, sides: 4, mod: 0, hits: 1, kind: 'acid' }, scales: true },
  fireball: { level: 3, school: 'evo', role: 'dmg', dmg: { count: 1, sides: 6, mod: 0, hits: 1, kind: 'fire' }, scales: true },
  lightningBolt: { level: 3, school: 'evo', role: 'dmg', dmg: { count: 1, sides: 6, mod: 0, hits: 1, kind: 'electricity' }, scales: true },
  cureSeriousWounds: { level: 3, school: 'con', role: 'heal' },
  searingLight: { level: 3, school: 'evo', role: 'dmg', dmg: { count: 1, sides: 8, mod: 0, hits: 1, kind: 'light' }, scales: true },
  // Reserve feats (D-339): level 0 in the book (their own tab); the power is the level of the spell held.
  fieryBurst: { level: 0, school: 'evo', role: 'dmg', dmg: { count: 1, sides: 6, mod: 0, hits: 1, kind: 'fire' }, scales: true },
  acidicSplatter: { level: 0, school: 'con', role: 'dmg', dmg: { count: 1, sides: 6, mod: 0, hits: 1, kind: 'acid' }, scales: true },
  stormBolt: { level: 0, school: 'evo', role: 'dmg', dmg: { count: 1, sides: 6, mod: 0, hits: 1, kind: 'electricity' }, scales: true },
  touchOfHealing: { level: 0, school: 'con', role: 'heal' },
  // Potions (D-344): the level of the spell they copy.
  potionCureLight: { level: 1, school: 'con', role: 'heal' },
  potionCureModerate: { level: 2, school: 'con', role: 'heal' },
  potionCureSerious: { level: 3, school: 'con', role: 'heal' },
  potionEnlarge: { level: 1, school: 'tra', role: 'buff' },
};

export const SORTS: SpellSort[] = ['damage', 'level', 'recent', 'name'];
export const SORT_LABEL: Record<SpellSort, string> = { damage: 'Max dmg', level: 'Level', recent: 'Recent', name: 'Name' };

/** One spell in the book: a known spell or a scroll, one row per spell however many sources. */
export interface BookSpell {
  id: SpellId;
  name: string;
  level: number;
  school: School;
  role: Role;
  /** Uses left in this battle, spells and scrolls together. A reserve feat: 1 while it can be used, else 0. */
  uses: number;
  scroll: boolean;
  /** Caster level of the spell (dice that grow with it). */
  cl: number;
  /** A reserve feat (D-339): the level of the spell it draws on now (0: none held). */
  power?: number;
}

export interface Damage {
  min: number;
  max: number;
  avg: number;
  /** The target takes none (immune). */
  immune: boolean;
  /** Counted against a target, not as printed. */
  vsTarget: boolean;
}

const isSpell = (id: string): id is SpellId => id in SPELLS;

/** The spells a unit can cast in this battle, one row each, by level then name. */
export function knownSpells(u: Pick<Unit, 'spells'>): BookSpell[] {
  const out = new Map<SpellId, BookSpell>();
  for (const s of u.spells ?? []) {
    // Potions (D-344) are not spells to pick from the book: they sit on the action bar after the spells (heroActs).
    if (!isSpell(s.id) || s.potion) continue;
    const info = SPELL_INFO[s.id];
    const row = out.get(s.id);
    if (isReserve(s.id)) {
      const power = reservePower(u.spells, s.id).level;
      out.set(s.id, { id: s.id, name: SPELLS[s.id].name, level: 0, school: info.school, role: info.role, uses: power ? 1 : 0, scroll: false, cl: 1, power });
    } else if (row) {
      row.uses += s.uses;
      row.scroll = row.scroll && !!s.scroll;
      row.cl = Math.max(row.cl, s.cl ?? 1);
    } else out.set(s.id, { id: s.id, name: SPELLS[s.id].name, level: info.level, school: info.school, role: info.role, uses: s.uses, scroll: !!s.scroll, cl: casterLevelOf(u.spells, s) });
  }
  return [...out.values()].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}

/** The dice of a spell that grows (D-338, D-339) at caster level cl, or for a reserve feat at power (spell level). */
export function scaledDice(id: SpellId, cl: number, power = 0, t?: Pick<Unit, 'type'> | null): { count: number; sides: number; mod: number; hits: number } | null {
  const d = SPELL_INFO[id].dmg;
  if (!d) return null;
  if (id === 'magicMissile') return { ...d, hits: missileCount(cl) };
  if (!SPELL_INFO[id].scales) return d;
  if (isReserve(id)) return { count: Math.max(1, power), sides: 6, mod: 0, hits: 1 };
  if (id === 'fireball' || id === 'lightningBolt') return { count: Math.min(10, cl), sides: 6, mod: 0, hits: 1 };
  if (id === 'searingLight') return t?.type === 'undead' ? { count: Math.min(10, cl), sides: 6, mod: 0, hits: 1 } : { count: Math.max(1, Math.min(5, Math.floor(cl / 2))), sides: 8, mod: 0, hits: 1 };
  // Melf's Acid Arrow: 2d4 now and 2d4 in each later round (1 per three caster levels, at most 6).
  return { count: 2, sides: 4, mod: 0, hits: 1 + Math.min(6, Math.floor(cl / 3)) };
}

/**
 * Damage of one cast against target t (null: as printed). Magic Missile is force: damage reduction does not stop it.
 * null for a spell that does no damage. cl and power: as scaledDice.
 */
export function spellDamage(id: SpellId, t?: Pick<Unit, 'type'> | null, cl = 1, power = 0): Damage | null {
  const d = scaledDice(id, cl, power, t);
  if (!d) return null;
  const min = (d.count + d.mod) * d.hits;
  const max = (d.count * d.sides + d.mod) * d.hits;
  const avg = (d.count * (d.sides + 1) / 2 + d.mod) * d.hits;
  return { min, max, avg, immune: false, vsTarget: !!t };
}

/** The starter stars the game picks when the player has none of their own. */
export function autoStars(known: BookSpell[], recent: string[] = []): SpellId[] {
  if (known.length <= RING_CAP) return known.map((s) => s.id);
  const out: SpellId[] = [];
  const add = (id: SpellId | undefined): void => {
    if (id && out.length < RING_CAP && !out.includes(id)) out.push(id);
  };
  for (const id of recent.slice(0, 3)) if (known.some((s) => s.id === id)) add(id as SpellId);
  const max = (s: BookSpell): number => spellDamage(s.id, null, s.cl, s.power)?.max ?? 0;
  const byDmg = known.filter((s) => s.role === 'dmg').sort((a, b) => max(b) - max(a));
  add(byDmg[0]?.id);
  add([...known].reverse().find((s) => s.role === 'ctrl')?.id);
  add([...known].reverse().find((s) => s.role === 'heal' || s.role === 'buff')?.id);
  for (const s of [...known].reverse()) add(s.id);
  return out;
}

/** True while the stars are the game's starter set (hollow in the book), not the player's own. */
export const autoRing = (p: SpellPrefs | undefined): boolean => !Array.isArray(p?.stars);

/** The starred ring: the player's stars that the unit still knows, in their order; else the starter set. */
export function ringOf(u: Pick<Unit, 'spells'>, p: SpellPrefs | undefined): SpellId[] {
  const known = knownSpells(u);
  if (autoRing(p)) return autoStars(known, p?.recent);
  return p!.stars!.filter((id): id is SpellId => isSpell(id) && known.some((s) => s.id === id)).slice(0, RING_CAP);
}

export type StarResult = { prefs: SpellPrefs; full?: false } | { prefs: SpellPrefs; full: true };

/**
 * Star or unstar spell id. The first change turns the starter set into the player's own. Starring into a full
 * ring changes nothing and returns full: the book then asks which star to drop (swapStar).
 */
export function toggleStar(u: Pick<Unit, 'spells'>, p: SpellPrefs | undefined, id: SpellId): StarResult {
  const ring = ringOf(u, p);
  if (ring.includes(id)) return { prefs: { ...p, stars: ring.filter((x) => x !== id) } };
  if (ring.length >= RING_CAP) return { prefs: { ...p }, full: true };
  return { prefs: { ...p, stars: [...ring, id] } };
}

/** Drop one star for another, in the dropped star's place on the ring. */
export function swapStar(u: Pick<Unit, 'spells'>, p: SpellPrefs | undefined, drop: SpellId, add: SpellId): SpellPrefs {
  const ring = ringOf(u, p).filter((x) => x !== add);
  const i = ring.indexOf(drop);
  if (i < 0) return { ...p, stars: [...ring, add].slice(0, RING_CAP) };
  ring[i] = add;
  return { ...p, stars: ring };
}

/** Spells cast lately, newest first (for the starter set and the Recent sort). */
export function noteCast(p: SpellPrefs | undefined, id: SpellId): SpellPrefs {
  return { ...p, recent: [id, ...(p?.recent ?? []).filter((x) => x !== id)].slice(0, 5) };
}

/** A book tab: starred, all, or one spell level. */
export type BookTab = 'star' | 'all' | number;

/** The tab row: ★, All, then only the levels this caster has. */
export function bookTabs(known: BookSpell[]): BookTab[] {
  return ['star', 'all', ...[...new Set(known.map((s) => s.level))].sort((a, b) => a - b)];
}

export const tabLabel = (t: BookTab): string => (t === 'star' ? '★' : t === 'all' ? 'All' : t === 0 ? 'Reserve' : `${t}`);

/** The saved tab, as a BookTab the caster still has (else ★). */
export function tabOf(known: BookSpell[], p: SpellPrefs | undefined): BookTab {
  const tabs = bookTabs(known);
  const want = p?.tab;
  const t: BookTab | undefined = want === 'star' || want === 'all' ? want : typeof want === 'string' && /^\d+$/.test(want) ? Number(want) : undefined;
  return t !== undefined && tabs.includes(t) ? t : 'star';
}

export const sortOf = (p: SpellPrefs | undefined): SpellSort => (p?.sort && SORTS.includes(p.sort) ? p.sort : 'damage');

export const schoolsOf = (p: SpellPrefs | undefined): School[] => (p?.schools ?? []).filter((s): s is School => SCHOOLS.some((x) => x.id === s));

/** One row of the book, with what the row shows on the right. */
export interface BookRow extends BookSpell {
  /** In the ring; hollow while the stars are the game's starter set. */
  star: 'mine' | 'auto' | null;
  dmg: Damage | null;
}

/**
 * The book's rows for a tab, the school filter and a sort. Starred tab: ring order (the sort never moves the ring).
 * Max damage: damage spells first, highest max first (ties by average, then level), a spell the target is immune to
 * last of them; then the spells with no damage by level.
 */
export function bookRows(u: Pick<Unit, 'spells'>, p: SpellPrefs | undefined, target: Pick<Unit, 'type'> | null, tab: BookTab = tabOf(knownSpells(u), p), sort: SpellSort = sortOf(p), schools: School[] = schoolsOf(p)): BookRow[] {
  const known = knownSpells(u);
  const ring = ringOf(u, p);
  const auto = autoRing(p);
  const rows: BookRow[] = known.map((s) => ({ ...s, star: ring.includes(s.id) ? (auto ? 'auto' : 'mine') : null, dmg: spellDamage(s.id, target, s.cl, s.power) }));
  let list = rows.filter((r) => (tab === 'star' ? r.star : tab === 'all' ? true : r.level === tab) && (!schools.length || schools.includes(r.school)));
  if (tab === 'star') return list.sort((a, b) => ring.indexOf(a.id) - ring.indexOf(b.id));
  const byLevel = (a: BookRow, b: BookRow): number => a.level - b.level || a.name.localeCompare(b.name);
  if (sort === 'name') list = list.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === 'level') list = list.sort(byLevel);
  else if (sort === 'recent') {
    const rec = p?.recent ?? [];
    const at = (r: BookRow): number => (rec.includes(r.id) ? rec.indexOf(r.id) : 99);
    list = list.sort((a, b) => at(a) - at(b) || byLevel(a, b));
  } else {
    const rank = (r: BookRow): number => (!r.dmg ? 2 : r.dmg.immune ? 1 : 0);
    list = list.sort((a, b) => rank(a) - rank(b) || (b.dmg?.max ?? 0) - (a.dmg?.max ?? 0) || (b.dmg?.avg ?? 0) - (a.dmg?.avg ?? 0) || byLevel(a, b));
  }
  return list;
}

/** What the right column of a row shows: the max damage, "0" for an immune target, or the role tag. */
export function rowValue(r: BookRow): { big: string; small: string } {
  if (!r.dmg) return { big: '—', small: ROLE_TAG[r.role] };
  if (r.dmg.immune) return { big: '0', small: 'immune' };
  return { big: `${r.dmg.max}`, small: r.dmg.vsTarget ? 'vs target' : 'max' };
}

/** The line under a row's name: "L1 Evo · 4–10 · 2 left". */
export function rowMeta(r: BookRow): string {
  const school = SCHOOLS.find((s) => s.id === r.school)!.short;
  const dmg = r.dmg ? ` · ${r.dmg.min}–${r.dmg.max}` : '';
  if (r.power !== undefined) return r.power ? `Reserve ${school}${dmg} · level ${r.power} spell held · at will` : 'Reserve · no matching spell left';
  return `L${r.level} ${school}${dmg} · ${r.uses} left${r.scroll ? ' (scroll)' : ''}`;
}

/** The summary chip: "Lv1 · Evo · Max dmg · 2/3". Empty with no filter on. */
export function filterSummary(u: Pick<Unit, 'spells'>, p: SpellPrefs | undefined, tab: BookTab, sort: SpellSort, schools: School[], shown: number): string {
  const parts: string[] = [];
  if (typeof tab === 'number') parts.push(`Lv${tab}`);
  if (schools.length) parts.push(schools.map((s) => SCHOOLS.find((x) => x.id === s)!.short).join('+'));
  if (!parts.length) return '';
  parts.push(SORT_LABEL[sort], `${shown}/${knownSpells(u).length}`);
  return parts.join(' · ');
}

/** Clean prefs read from a save: drop anything the game does not know. */
export function cleanPrefs(raw: unknown): SpellPrefs | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const ids = (v: unknown, ok: (x: string) => boolean): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && ok(x)) : undefined);
  const out: SpellPrefs = {};
  // D-359: a star can be any action key (game/actionBook.ts isActionKey): a spell or potion id, a weapon, an ability or
  // the flask. Stars saved before then hold only spells.
  const actionKey = (k: string): boolean => isSpell(k) || /^w-[a-z0-9-]+$/.test(k) || /^a-(rage|turn|sing|lay)$/.test(k) || k === 'flask';
  const stars = ids(r.stars, actionKey);
  if (stars) out.stars = [...new Set(stars)].slice(0, RING_CAP);
  if (r.v === 2) out.v = 2;
  const schools = ids(r.schools, (x) => SCHOOLS.some((s) => s.id === x));
  if (schools?.length) out.schools = [...new Set(schools)];
  if (typeof r.sort === 'string' && SORTS.includes(r.sort as SpellSort)) out.sort = r.sort as SpellSort;
  if (typeof r.tab === 'string' && /^(star|all|weapons|abilities|items|\d)$/.test(r.tab)) out.tab = r.tab;
  const recent = ids(r.recent, isSpell);
  if (recent?.length) out.recent = recent.slice(0, 5);
  return Object.keys(out).length ? out : undefined;
}
