/**
 * Stars for every action (D-359): weapons, attack settings (Power Attack, Smite evil), class abilities, spells and
 * items, in one book per hero. The starred list is what L steps through, for every class. No Phaser here, so the
 * tests can check it. BattleScene draws the book; the stars live in Character.spellPicker (SpellPrefs) as before.
 *
 * - An action has a key: a spell or potion keeps its id (so stars saved before D-359 still work), a weapon is
 *   "w-<name>" with "-power" or "-smite" for its settings, an ability "a-<id>", the fire flask "flask".
 * - With no stars of the player's own, the game stars a starter set by class group (FIGHT_ROLE, D-358), at most
 *   RING_CAP. Stars saved before D-359 hold only spells: those keep the hero's weapons in front, as L had them then.
 * - The first star the player changes makes the whole list the player's own (prefs.v = 2).
 */
import type { SpellPrefs, SpellSort } from '../rpg/types';
import { classOfLabel, FIGHT_ROLE, type FightRole } from '../rpg/srd';
import { SPELLS, type Battle } from '../rules/battle';
import { isPotion, type SpellId, type Unit } from '../rules/units';
import { actParts, heroActs, powerPoints, sameAct, type AbilityId, type Act } from './actionBar';
import { autoStars, knownSpells, RING_CAP, ROLE_TAG, SCHOOLS, SPELL_INFO, spellDamage, type BookSpell, type Damage, type Role, type School } from './spellBook';

export type ActionKey = string;
export type ActKind = 'weapon' | 'ability' | 'spell' | 'item';

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The key of an action, for stars and test ids. */
export function actKey(u: Pick<Unit, 'attacks'>, a: Act): ActionKey {
  if (a.kind === 'weapon') return `w-${slug(u.attacks[a.index]?.name ?? `${a.index}`)}${a.power ? '-power' : ''}${a.smite ? '-smite' : ''}`;
  if (a.kind === 'spell') return a.id;
  if (a.kind === 'ability') return `a-${a.id}`;
  return 'flask';
}

/** The kind an action belongs to in the book: potions and the flask are items. */
export function actKind(a: Act): ActKind {
  if (a.kind === 'weapon') return 'weapon';
  if (a.kind === 'ability') return 'ability';
  if (a.kind === 'spell') return isPotion(a.id) ? 'item' : 'spell';
  return 'item';
}

/** The class abilities with uses left today, as actions (D-359). */
export function abilityActs(u: Unit): Act[] {
  const out: Act[] = [];
  const add = (id: AbilityId, uses: number | undefined): void => {
    if ((uses ?? 0) > 0) out.push({ kind: 'ability', id });
  };
  add('rage', u.rage?.uses);
  add('turn', u.turnUndead?.uses);
  add('sing', u.music?.uses);
  add('lay', u.layOnHands?.uses);
  return out;
}

/** Every action the hero can use now: weapons and their settings, abilities, spells with uses, potions, the flask. */
export function allActs(b: Battle, u: Unit): Act[] {
  const base = heroActs(b, u);
  const weapons = base.filter((a) => a.kind === 'weapon');
  return [...weapons, ...abilityActs(u), ...base.filter((a) => a.kind !== 'weapon')];
}

const groupOf = (u: Pick<Unit, 'label'>): FightRole => {
  const c = classOfLabel(u.label);
  return c ? FIGHT_ROLE[c] : 'martial';
};

/**
 * The starter stars by class group (D-359), at most RING_CAP, in L order:
 * - martial: the weapons, with Power Attack on the first melee weapon, then Rage, the flask;
 * - arcane: the spells (damage first, as the D-286 starter set), then the first weapon and the flask;
 * - divine and half casters: the weapons with Smite evil and Power Attack, the abilities, the spells, the flask;
 * - bard: the weapons (and Power Attack), Inspire courage, the spells, the flask.
 * Power Attack and Smite follow their own weapon, so L reaches them before the next weapon.
 * Potions stay off: they are drunk from the hero's menu (Start).
 */
export function autoActionKeys(b: Battle, u: Unit, recent: string[] = []): ActionKey[] {
  const acts = allActs(b, u);
  const key = (a: Act): ActionKey => actKey(u, a);
  const plain = acts.filter((a) => a.kind === 'weapon' && !a.power && !a.smite).slice(0, 3);
  const firstMelee = plain.find((a) => a.kind === 'weapon' && u.attacks[a.index].mode === 'melee');
  const power = acts.filter((a) => a.kind === 'weapon' && a.power && firstMelee?.kind === 'weapon' && a.index === firstMelee.index);
  const smite = acts.filter((a) => a.kind === 'weapon' && a.smite).slice(0, 1);
  const abilities = acts.filter((a) => a.kind === 'ability');
  const known = knownSpells(u).filter((s) => s.uses > 0);
  const spells = autoStars(known, recent);
  const flask = acts.filter((a) => a.kind === 'flask');
  const group = groupOf(u);
  // A weapon's Power Attack and Smite settings sit right after the weapon, as heroActs lists them, so L reaches them
  // before the next weapon (an attack preview on a far foe then skips them all at once).
  const inOrder = (picked: Act[]): ActionKey[] => acts.filter((a) => picked.some((p) => sameAct(p, a))).map(key);
  let order: ActionKey[];
  if (group === 'arcane') order = [...spells.slice(0, RING_CAP - 1 - flask.length), ...plain.slice(0, 1).map(key), ...flask.map(key)];
  else if (group === 'martial') order = [...inOrder([...plain, ...power]), ...abilities.map(key), ...flask.map(key)];
  else if (group === 'bard') order = [...inOrder([...plain.slice(0, 2), ...power]), ...abilities.map(key), ...spells, ...flask.map(key)];
  else order = [...inOrder([...plain.slice(0, 2), ...smite, ...power]), ...abilities.map(key), ...spells, ...flask.map(key)];
  return [...new Set(order)].slice(0, RING_CAP);
}

/** True while the stars are the game's starter set (hollow in the book), not the player's own. */
export const autoStarred = (p: SpellPrefs | undefined): boolean => !Array.isArray(p?.stars);

/**
 * The starred keys, in L order. The starter set with no stars of the player's own. Stars saved before D-359 (spells
 * only, no v) keep the hero's weapons in front, as L had them then. Keys the hero no longer has are dropped.
 */
export function starKeys(b: Battle, u: Unit, p: SpellPrefs | undefined): ActionKey[] {
  if (autoStarred(p)) return autoActionKeys(b, u, p?.recent);
  const have = new Set(bookActs(b, u).map((a) => actKey(u, a)));
  const saved = p!.stars!.filter((k) => have.has(k));
  if (p!.v === 2) return saved;
  const weapons = heroActs(b, u).filter((a) => a.kind === 'weapon').map((a) => actKey(u, a));
  return [...new Set([...weapons, ...saved])];
}

/** The actions L steps through: the starred ones the hero can use now, in star order; with none, every action. */
export function ringActs(b: Battle, u: Unit, p: SpellPrefs | undefined): Act[] {
  const acts = allActs(b, u);
  const byKey = new Map(acts.map((a) => [actKey(u, a), a]));
  const out = starKeys(b, u, p).map((k) => byKey.get(k)).filter((a): a is Act => !!a);
  return out.length ? out : acts;
}

/** The starred spells, for the menus that offer spells by square (the D-286 ring of spells). */
export const starredSpells = (b: Battle, u: Unit, p: SpellPrefs | undefined): SpellId[] =>
  starKeys(b, u, p).filter((k): k is SpellId => k in SPELLS && !isPotion(k as SpellId));

export type StarResult = { prefs: SpellPrefs; full?: false } | { prefs: SpellPrefs; full: true };

/** Star or unstar an action. Starring into a full list changes nothing and returns full: the book asks which to drop. */
export function toggleActStar(b: Battle, u: Unit, p: SpellPrefs | undefined, key: ActionKey): StarResult {
  const ring = starKeys(b, u, p);
  if (ring.includes(key)) return { prefs: { ...p, v: 2, stars: ring.filter((x) => x !== key) } };
  if (ring.length >= RING_CAP) return { prefs: { ...p }, full: true };
  return { prefs: { ...p, v: 2, stars: [...ring, key] } };
}

/** Drop one star for another, in the dropped star's place. */
export function swapActStar(b: Battle, u: Unit, p: SpellPrefs | undefined, drop: ActionKey, add: ActionKey): SpellPrefs {
  const ring = starKeys(b, u, p).filter((x) => x !== add);
  const i = ring.indexOf(drop);
  if (i < 0) return { ...p, v: 2, stars: [...ring, add].slice(0, RING_CAP) };
  ring[i] = add;
  return { ...p, v: 2, stars: ring };
}

/** Every action the book lists: as allActs, with spells that have no uses left too (dimmed in the book). */
export function bookActs(b: Battle, u: Unit): Act[] {
  const acts = allActs(b, u);
  for (const s of knownSpells(u)) if (s.uses <= 0 && !acts.some((a) => a.kind === 'spell' && a.id === s.id)) acts.push({ kind: 'spell', id: s.id });
  return acts;
}

/** A book tab: starred, all, one kind, or one spell level (0: reserve feats). */
export type ActTab = 'star' | 'all' | 'weapons' | 'abilities' | 'items' | number;

/** One row of the action book. */
export interface ActRow {
  key: ActionKey;
  act: Act;
  kind: ActKind;
  name: string;
  meta: string;
  uses: number;
  star: 'mine' | 'auto' | null;
  dmg: Damage | null;
  /** Spells only. */
  level?: number;
  school?: School;
  role?: Role;
  spell?: BookSpell;
}

const weaponDamage = (u: Unit, a: Extract<Act, { kind: 'weapon' }>): Damage => {
  const at = u.attacks[a.index];
  const pw = powerPoints(u, a);
  const mod = at.dice.mod + at.dmgMod + pw * (at.twoHanded ? 2 : 1);
  const min = Math.max(1, at.dice.count + mod);
  const max = Math.max(1, at.dice.count * at.dice.sides + mod);
  return { min, max, avg: Math.max(1, at.dice.count * (at.dice.sides + 1) / 2 + mod), immune: false, vsTarget: false };
};

/** The book's rows, every kind (D-359). Spells keep the D-286 meta line and damage. */
export function actRows(b: Battle, u: Unit, p: SpellPrefs | undefined, target: Pick<Unit, 'type'> | null): ActRow[] {
  const ring = starKeys(b, u, p);
  const auto = autoStarred(p);
  const known = knownSpells(u);
  return bookActs(b, u).map((a) => {
    const key = actKey(u, a);
    const star = ring.includes(key) ? (auto ? 'auto' : 'mine') : null;
    const parts = actParts(u, a);
    const name = parts.name.replace(/ ×\d+$| · at will$/, '');
    if (a.kind === 'spell' && !isPotion(a.id)) {
      const s = known.find((x) => x.id === a.id)!;
      const dmg = spellDamage(s.id, target, s.cl, s.power);
      const school = SCHOOLS.find((x) => x.id === s.school)!.short;
      const range = dmg ? ` · ${dmg.min}–${dmg.max}` : '';
      const meta = s.power !== undefined
        ? (s.power ? `Reserve ${school}${range} · level ${s.power} spell held · at will` : 'Reserve · no matching spell left')
        : `L${s.level} ${school}${range} · ${s.uses} left${s.scroll ? ' (scroll)' : ''}`;
      return { key, act: a, kind: 'spell', name: s.name, meta, uses: s.uses, star, dmg, level: s.level, school: s.school, role: s.role, spell: s };
    }
    if (a.kind === 'weapon') return { key, act: a, kind: 'weapon', name, meta: `${parts.reach} · ${parts.effect}`, uses: 1, star, dmg: weaponDamage(u, a) };
    if (a.kind === 'ability') {
      const uses = a.id === 'rage' ? u.rage?.uses : a.id === 'turn' ? u.turnUndead?.uses : a.id === 'sing' ? u.music?.uses : u.layOnHands?.uses;
      return { key, act: a, kind: 'ability', name: name.replace(/ \d+ hp$/, ''), meta: `${parts.reach} · ${parts.effect}`, uses: uses ?? 0, star, dmg: null };
    }
    const uses = a.kind === 'spell' ? (u.spells ?? []).filter((x) => x.id === a.id).reduce((n, x) => n + x.uses, 0) : u.alchemistsFire ?? 0;
    return { key, act: a, kind: 'item', name, meta: `${parts.reach} · ${parts.effect} · ${uses} left`, uses, star, dmg: null, role: a.kind === 'spell' ? SPELL_INFO[a.id]?.role : undefined };
  });
}

/** The tab row: ★, All, then each kind the hero has (spells by level, as before). */
export function actTabs(rows: ActRow[]): ActTab[] {
  const tabs: ActTab[] = ['star', 'all'];
  if (rows.some((r) => r.kind === 'weapon')) tabs.push('weapons');
  if (rows.some((r) => r.kind === 'ability')) tabs.push('abilities');
  tabs.push(...[...new Set(rows.filter((r) => r.kind === 'spell').map((r) => r.level!))].sort((x, y) => x - y));
  if (rows.some((r) => r.kind === 'item')) tabs.push('items');
  return tabs;
}

export const actTabLabel = (t: ActTab): string =>
  t === 'star' ? '★' : t === 'all' ? 'All' : t === 'weapons' ? 'Weapons' : t === 'abilities' ? 'Abilities' : t === 'items' ? 'Items' : t === 0 ? 'Reserve' : `Spells ${t}`;

/** The saved tab, as a tab the hero still has (else ★). */
export function actTabOf(rows: ActRow[], p: SpellPrefs | undefined): ActTab {
  const tabs = actTabs(rows);
  const want = p?.tab;
  const t: ActTab | undefined = want === 'star' || want === 'all' || want === 'weapons' || want === 'abilities' || want === 'items' ? want
    : typeof want === 'string' && /^\d+$/.test(want) ? Number(want) : undefined;
  return t !== undefined && tabs.includes(t) ? t : 'star';
}

/**
 * The rows of one tab, with the school filter and a sort. ★: star order (the sort never moves L). A school filter
 * shows only spells of those schools. Max damage: rows with damage first, highest max first; the rest after.
 */
export function tabRows(rows: ActRow[], ring: ActionKey[], tab: ActTab, sort: SpellSort, schools: School[], recent: string[] = []): ActRow[] {
  let list = rows.filter((r) => (tab === 'star' ? !!r.star : tab === 'all' ? true : tab === 'weapons' ? r.kind === 'weapon' : tab === 'abilities' ? r.kind === 'ability' : tab === 'items' ? r.kind === 'item' : r.kind === 'spell' && r.level === tab)
    && (!schools.length || (r.school !== undefined && schools.includes(r.school))));
  if (tab === 'star') return list.sort((a, b) => ring.indexOf(a.key) - ring.indexOf(b.key));
  const kindOrder: Record<ActKind, number> = { weapon: 0, ability: 1, spell: 2, item: 3 };
  const natural = (a: ActRow, b: ActRow): number => kindOrder[a.kind] - kindOrder[b.kind] || (a.level ?? 0) - (b.level ?? 0) || rows.indexOf(a) - rows.indexOf(b);
  if (sort === 'name') list = list.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === 'level') list = list.sort(natural);
  else if (sort === 'recent') {
    const at = (r: ActRow): number => (recent.includes(r.key) ? recent.indexOf(r.key) : 99);
    list = list.sort((a, b) => at(a) - at(b) || natural(a, b));
  } else {
    const rank = (r: ActRow): number => (!r.dmg ? 2 : r.dmg.immune ? 1 : 0);
    list = list.sort((a, b) => rank(a) - rank(b) || (b.dmg?.max ?? 0) - (a.dmg?.max ?? 0) || (b.dmg?.avg ?? 0) - (a.dmg?.avg ?? 0) || natural(a, b));
  }
  return list;
}

/** The right column of a row: the max damage, "0" for an immune target, or a tag. */
export function actValue(r: ActRow): { big: string; small: string } {
  if (r.dmg) return r.dmg.immune ? { big: '0', small: 'immune' } : { big: `${r.dmg.max}`, small: r.dmg.vsTarget ? 'vs target' : 'max' };
  if (r.kind === 'ability') return { big: '—', small: 'Ability' };
  if (r.kind === 'item') return { big: '—', small: r.role ? ROLE_TAG[r.role] : 'Item' };
  return { big: '—', small: r.role ? ROLE_TAG[r.role] : '' };
}

/** A key that a save may hold: a spell or potion id, a weapon, an ability or the flask. */
export const isActionKey = (k: string): boolean => k in SPELLS || /^w-[a-z0-9-]+$/.test(k) || /^a-(rage|turn|sing|lay)$/.test(k) || k === 'flask';

/** The action in a list with this key, if any. */
export const findAct = (u: Unit, acts: Act[], key: ActionKey): Act | undefined => acts.find((a) => actKey(u, a) === key);

export { sameAct };
