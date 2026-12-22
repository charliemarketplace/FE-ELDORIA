/**
 * The in-menu Encyclopedia ("codex"): entry types, lookups, search, locks and text linking.
 * Pure TypeScript (no DOM). The entries live in src/data/codex/*.ts.
 *
 * Entry ids are `<kind>.<slug>`: rule.*, house.*, action.*, condition.*, terrain.*, spell.*, item.*,
 * class.*, race.*, monster.*, place.*, person.*, control.*. Use the *EntryId helpers below to get the
 * id for a game id (an NPC id, a terrain id, a class id ...), then Session.unlock(id) when the player meets it.
 */
import { ENTRIES } from '../data/codex';
import type { TerrainId } from '../rules/terrain';
import type { SpellId } from '../rules/units';
import type { ClassId, RaceId } from './types';

export type CodexCategory =
  | 'rules' | 'actions' | 'conditions' | 'terrain' | 'spells' | 'classes' | 'races'
  | 'monsters' | 'places' | 'people' | 'items' | 'controls';

export interface CodexEntry {
  id: string;
  category: CodexCategory;
  title: string;
  /** One line. */
  summary: string;
  /** Short paragraphs in plain words. */
  body: string[];
  /** Other words a player might search for or that battle text uses (plurals are matched for free). */
  keywords: string[];
  /** Other entry ids ("See also"). */
  see?: string[];
  /** SRD section this entry explains, in the SRD's own section name. */
  srd?: string;
  /** House rule id from src/rules/houseRules.ts when the entry is a house rule. */
  houseRule?: string;
  /** Rules and controls are always open; monsters, people, places, spells and items open when met. */
  locked: 'always-open' | 'on-unlock';
}

/** Tab order in the Encyclopedia window. */
export const CATEGORIES: Array<{ id: CodexCategory; label: string }> = [
  { id: 'rules', label: 'Rules' },
  { id: 'actions', label: 'Actions' },
  { id: 'conditions', label: 'Conditions' },
  { id: 'terrain', label: 'Terrain' },
  { id: 'spells', label: 'Spells' },
  { id: 'items', label: 'Items' },
  { id: 'classes', label: 'Classes' },
  { id: 'races', label: 'Races' },
  { id: 'monsters', label: 'Monsters' },
  { id: 'people', label: 'People' },
  { id: 'places', label: 'Places' },
  { id: 'controls', label: 'Controls' },
];

const BY_ID = new Map<string, CodexEntry>(ENTRIES.map((e) => [e.id, e]));

export function allEntries(): CodexEntry[] {
  return ENTRIES;
}

export function entry(id: string): CodexEntry | undefined {
  return BY_ID.get(id);
}

export function isOpen(e: CodexEntry, unlockedIds: readonly string[]): boolean {
  return e.locked === 'always-open' || unlockedIds.includes(e.id);
}

/** Entries the player can read: always-open ones plus the unlocked ones, in data order. */
export function visible(unlockedIds: readonly string[]): CodexEntry[] {
  return ENTRIES.filter((e) => isOpen(e, unlockedIds));
}

/**
 * Search the entries the player can read. Case-insensitive.
 * Order: title (exact, then starts with), exact keyword, title contains, keyword contains, then summary or body.
 * An exact keyword beats a title that merely contains the words ("AoO" finds the rule before the Avoid AoO setting).
 * An empty query returns every visible entry.
 */
export function search(query: string, unlockedIds: readonly string[]): CodexEntry[] {
  const q = query.trim().toLowerCase();
  const open = visible(unlockedIds);
  if (!q) return open;
  const scored: Array<{ e: CodexEntry; score: number }> = [];
  for (const e of open) {
    const title = e.title.toLowerCase();
    let score = -1;
    if (title === q) score = 0;
    else if (title.startsWith(q)) score = 1;
    else if (e.keywords.some((k) => k.toLowerCase() === q)) score = 2;
    else if (title.includes(q)) score = 3;
    else if (e.keywords.some((k) => k.toLowerCase().includes(q))) score = 4;
    else if (e.summary.toLowerCase().includes(q) || e.body.some((p) => p.toLowerCase().includes(q))) score = 5;
    if (score >= 0) scored.push({ e, score });
  }
  return scored.sort((a, b) => a.score - b.score || a.e.title.localeCompare(b.e.title)).map((x) => x.e);
}

// ---------------------------------------------------------------- linking

export interface TextSegment {
  text: string;
  /** Codex entry id when this piece of text names an entry. */
  id?: string;
}

export interface LinkifyOpts {
  /** Link only entries the player can read (always-open plus these). Leave out to link every entry. */
  unlocked?: readonly string[];
  /** Do not link this entry (an entry's own page). */
  exclude?: string;
  /** Ids already linked earlier on the page; linkify skips them and adds the ones it links. */
  linked?: Set<string>;
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Phrases to link, longest first. A title wins over another entry's keyword with the same words. */
const PHRASES: Array<{ phrase: string; id: string }> = (() => {
  const seen = new Map<string, string>();
  for (const e of ENTRIES) seen.set(e.title.toLowerCase(), seen.get(e.title.toLowerCase()) ?? e.id);
  for (const e of ENTRIES) for (const k of e.keywords) {
    const p = k.toLowerCase();
    if (p.length >= 3 && !seen.has(p)) seen.set(p, e.id);
  }
  return [...seen].map(([phrase, id]) => ({ phrase, id })).sort((a, b) => b.phrase.length - a.phrase.length);
})();

/** Word edges count letters and digits, so "elf" does not match inside "itself". A plural s or es is allowed. */
const LINK_RE = new RegExp(`(?<![\\p{L}\\p{N}])(${PHRASES.map((p) => escapeRe(p.phrase)).join('|')})(?:e?s)?(?![\\p{L}\\p{N}])`, 'giu');
const PHRASE_ID = new Map(PHRASES.map((p) => [p.phrase, p.id]));

/** Plural forms that sit on the first word ("attacks of opportunity"). */
const pluralHead = (phrase: string): string | null => {
  const words = phrase.split(' ');
  return words.length > 1 ? [`${words[0]}s`, ...words.slice(1)].join(' ') : null;
};
const HEAD_PLURALS = new Map<string, string>();
for (const p of PHRASES) {
  const pl = pluralHead(p.phrase);
  if (pl && !PHRASE_ID.has(pl)) HEAD_PLURALS.set(pl, p.id);
}
const HEAD_RE = HEAD_PLURALS.size
  ? new RegExp(`(?<![\\p{L}\\p{N}])(${[...HEAD_PLURALS.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'giu')
  : null;

/**
 * Split text into plain pieces and pieces that name an entry, so battle logs and dialogue can link
 * to the Encyclopedia. Joining every segment's text gives the input back. Each entry is linked once (its first mention).
 */
export function linkify(text: string, opts: LinkifyOpts = {}): TextSegment[] {
  if (!text) return [];
  const allowed = (id: string): boolean => {
    if (id === opts.exclude) return false;
    if (!opts.unlocked) return true;
    const e = BY_ID.get(id);
    return !!e && isOpen(e, opts.unlocked);
  };
  const hits: Array<{ start: number; end: number; id: string }> = [];
  const collect = (re: RegExp, idOf: (m: string) => string | undefined): void => {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const id = idOf(m[1].toLowerCase());
      if (id) hits.push({ start: m.index, end: m.index + m[0].length, id });
    }
  };
  collect(LINK_RE, (m) => PHRASE_ID.get(m));
  if (HEAD_RE) collect(HEAD_RE, (m) => HEAD_PLURALS.get(m));
  // Leftmost first, longest first at the same spot; drop overlaps.
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: TextSegment[] = [];
  const used = opts.linked ?? new Set<string>();
  let pos = 0;
  for (const hit of hits) {
    if (hit.start < pos || used.has(hit.id) || !allowed(hit.id)) continue;
    if (hit.start > pos) out.push({ text: text.slice(pos, hit.start) });
    out.push({ text: text.slice(hit.start, hit.end), id: hit.id });
    used.add(hit.id);
    pos = hit.end;
  }
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}

// ---------------------------------------------------------------- ids for game things

const slug = (s: string): string =>
  s.replace(/([a-z])([A-Z])/g, '$1-$2').replace(/['’]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

export const classEntryId = (c: ClassId): string => `class.${slug(c)}`;
export const raceEntryId = (r: RaceId): string => `race.${slug(r)}`;
/** House rule id (HR-DOWN) to entry id (house.down). */
export const houseRuleEntryId = (hr: string): string => `house.${slug(hr.replace(/^HR-/, ''))}`;
/** Spell id from src/rules/units.ts (magicMissile) to entry id (spell.magic-missile). */
export const spellEntryId = (s: SpellId | string): string => `spell.${slug(s)}`;
/** Monster race name from the roster ('Giant Fire Beetle') to entry id (monster.giant-fire-beetle). */
export const monsterEntryId = (race: string): string => `monster.${slug(race)}`;
/** World NPC ids that are places you talk to (a search spot, a door), not people. */
const NPC_PLACES: Record<string, string> = {
  forge_cellar: 'place.theodogre-forge',
  crypt_door: 'place.gravewatch-crypt',
  owl_nest: 'place.owl-roost',
  // The old fortress (Act 2, D-340): its gates are places you talk to.
  fortress_gate: 'place.old-fortress',
  supply_door: 'place.old-fortress',
  keep_door: 'place.old-fortress',
};
/** Story cast id (alco_holic) to entry id (person.alco-holic). A spot you talk to (forge_cellar) gives its place entry. */
/** World NPC ids that share one person entry: the three road bandit bands (D-345). */
const NPC_ALIASES: Record<string, string> = { approach_bandits: 'person.road-bandits', fortress_bandits: 'person.road-bandits' };
export const npcEntryId = (npc: string): string => NPC_PLACES[npc] ?? NPC_ALIASES[npc] ?? `person.${slug(npc)}`;

/** Story and world place ids that share one entry. */
const PLACE_ALIASES: Record<string, string> = {
  shopping_district: 'market',
  eldoria_market: 'market',
  market_duel: 'market',
  // The field map around the ford.
  gravewatch_approach: 'gravewatch-ford',
  // The field map and the story location of the old fortress (Act 2, D-340).
  fortress_road: 'old-fortress',
  old_fortress: 'old-fortress',
};
/** Story location or world map id (guild_hall, shopping_district) to entry id (place.guild-hall, place.market). */
export const placeEntryId = (place: string): string => `place.${slug(PLACE_ALIASES[place] ?? place)}`;

const TERRAIN_ENTRY: Record<TerrainId, string> = {
  grass: 'terrain.open-ground',
  road: 'terrain.open-ground',
  ash: 'terrain.open-ground',
  forest: 'terrain.undergrowth',
  rubble: 'terrain.rubble',
  hill: 'terrain.hill',
  grave: 'terrain.grave-mound',
  water: 'terrain.deep-water',
  wall: 'terrain.walls',
  woodwall: 'terrain.walls',
  bridge: 'terrain.bridge',
  charredBridge: 'terrain.bridge',
  doorClosed: 'rule.doors',
  doorOpen: 'rule.doors',
  doorway: 'rule.doors',
  flagstone: 'terrain.open-ground',
  sand: 'terrain.open-ground',
  fallen: 'terrain.rubble',
  carpet: 'terrain.crypt-fuel',
  straw: 'terrain.crypt-fuel',
  coffin: 'terrain.coffin-and-dais',
  dais: 'terrain.coffin-and-dais',
  shallows: 'terrain.shallow-water',
};
export const terrainEntryId = (t: TerrainId): string => TERRAIN_ENTRY[t];
