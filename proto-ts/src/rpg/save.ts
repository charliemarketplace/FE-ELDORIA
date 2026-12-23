/**
 * Save slots, export and import. Pure TypeScript: the only browser part is localStore(),
 * and it takes its Storage as an argument so tests can pass a fake.
 *
 * A save in a slot and an exported file share one envelope:
 *   { game: 'fe-eldoria', version, savedAt, state }
 * so one reader checks both. Every read goes through JSON, so a loaded state never shares
 * objects with the game that saved it.
 */
import { validPrologue } from './prologue';
import { DEFAULT_SETTINGS, GameState, SAVE_VERSION, SaveMeta, Settings } from './types';
import { ITEMS } from './items';
import { CLASSES, RACES } from './srd';
import { cleanPrefs } from '../game/spellBook';
import { SPELLS } from '../rules/battle';
import { FAVORED_KINDS, type FavoredKind } from '../rules/units';
import { BANE_KINDS, RUNE_IDS } from './runes';
import type { RuneId } from './types';
import { madeFromLog } from './journal';
import { marksForOldSave } from '../story/queue';

export const GAME_ID = 'fe-eldoria';
export const SLOTS = ['auto', 'slot1', 'slot2', 'slot3'] as const;
export type SlotId = (typeof SLOTS)[number];
/** A save bigger than this gets a warning (phones give a site about 5 MB). */
export const BIG_SAVE_BYTES = 1024 * 1024;
/** A key of Character.spentSpells: a battle spell id, scroll:<id> for a premade hero's own scroll, or ability:<id> (D-297). */
const spentKeyOk = (k: string): boolean =>
  /^ability:(rage|smite|turnUndead|layOnHands|music)$/.test(k) || Object.prototype.hasOwnProperty.call(SPELLS, k.replace(/^scroll:/, ''));
const SETTINGS_KEY = 'settings';
const PREFIX = 'fe-eldoria:';

/** Where saves live. localStore() in the browser, memoryStore() in tests. */
export interface SaveStore {
  get(key: string): string | null;
  set(key: string, v: string): void;
  remove(key: string): void;
  keys(): string[];
  /** A plain message when saves will not last (for example, storage is blocked). */
  note?: string;
}

/** Gives the current time as an ISO string. Views pass () => new Date().toISOString(). */
export type Clock = () => string;

export interface SaveEnvelope {
  game: string;
  version: number;
  savedAt: string;
  state: GameState;
}

export interface SaveResult {
  meta: SaveMeta;
  bytes: number;
  /** Set when the save is big enough to fill a phone's storage soon. */
  warning?: string;
}

export interface SlotInfo {
  slot: SlotId;
  /** Null when the slot is empty or damaged. */
  meta: SaveMeta | null;
  /** Why a damaged slot cannot be read. */
  error?: string;
}

export function memoryStore(): SaveStore {
  const m = new Map<string, string>();
  return {
    get: (k) => m.get(k) ?? null,
    set: (k, v) => void m.set(k, v),
    remove: (k) => void m.delete(k),
    keys: () => [...m.keys()],
  };
}

/**
 * The browser store. Pass nothing to use window.localStorage.
 * When storage cannot be opened (private mode, blocked cookies) this returns a memory store
 * with a `note` that says saves last only until the page closes.
 */
export function localStore(storage?: Storage | null): SaveStore {
  let ls: Storage | null = null;
  try {
    ls = storage === undefined ? globalThis.localStorage ?? null : storage;
    if (ls) ls.getItem(`${PREFIX}probe`);
  } catch {
    ls = null;
  }
  if (!ls) {
    const mem = memoryStore();
    mem.note = 'This browser blocks saved data here (private mode does this). Saves last until you close the page. Use Export to keep a save file.';
    return mem;
  }
  const backing = ls;
  return {
    get: (k) => {
      try {
        return backing.getItem(PREFIX + k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        backing.setItem(PREFIX + k, v);
      } catch (e) {
        throw new Error(storageError(e));
      }
    },
    remove: (k) => {
      try {
        backing.removeItem(PREFIX + k);
      } catch {
        /* nothing to remove */
      }
    },
    keys: () => {
      const out: string[] = [];
      for (let i = 0; i < backing.length; i++) {
        const k = backing.key(i);
        if (k && k.startsWith(PREFIX)) out.push(k.slice(PREFIX.length));
      }
      return out;
    },
  };
}

function storageError(e: unknown): string {
  const name = (e as { name?: string })?.name ?? '';
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || (e as { code?: number })?.code === 22) {
    return 'The browser has no room left for this save. Delete an old slot, or use Export to keep it as a file.';
  }
  if (name === 'SecurityError') return 'This browser blocks saved data here (private mode does this). Use Export to keep a save file.';
  return `The browser would not save: ${(e as Error)?.message ?? String(e)}`;
}

/** "Slot 1", "Autosave". */
export function slotLabel(slot: string): string {
  if (slot === 'auto') return 'Autosave';
  const m = /^slot(\d+)$/.exec(slot);
  return m ? `Slot ${m[1]}` : slot;
}

function checkSlot(slot: string): asserts slot is SlotId {
  if (!(SLOTS as readonly string[]).includes(slot)) throw new Error(`There is no save slot called "${slot}".`);
}

const keyOf = (slot: SlotId): string => `save:${slot}`;

/** "eldoria_market" -> "Eldoria Market". */
export function placeName(mapId: string): string {
  return mapId
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

export function metaOf(slot: string, state: GameState, savedAt: string, place: (mapId: string) => string = placeName): SaveMeta {
  const members = state.party?.members ?? [];
  return {
    slot,
    savedAt,
    version: state.version,
    place: place(state.world.map),
    partyNames: members.map((m) => m.name),
    level: members.reduce((n, m) => Math.max(n, m.level), 0),
    gold: Number(state.story.flags.gold ?? 0),
    playSeconds: state.playSeconds,
  };
}

/** Write the state into a slot. The slot holds a copy, so later changes to `state` do not leak in. */
export function save(store: SaveStore, slot: SlotId, state: GameState, clock: Clock): SaveResult {
  checkSlot(slot);
  const savedAt = clock();
  const text = JSON.stringify(envelope(state, savedAt));
  const bytes = byteLength(text);
  store.set(keyOf(slot), text);
  const result: SaveResult = { meta: metaOf(slot, state, savedAt), bytes };
  const warning = sizeWarning(bytes);
  if (warning) result.warning = warning;
  return result;
}

/** Read a slot. Throws an Error with a plain message when it is empty or damaged. */
export function load(store: SaveStore, slot: SlotId): GameState {
  checkSlot(slot);
  const text = store.get(keyOf(slot));
  if (text === null) throw new Error(`${slotLabel(slot)} is empty.`);
  try {
    return readEnvelope(text).state;
  } catch (e) {
    throw new Error(`${slotLabel(slot)} could not be read. ${(e as Error).message}`);
  }
}

/** One entry per slot, in slot order. */
export function list(store: SaveStore, place?: (mapId: string) => string): SlotInfo[] {
  return SLOTS.map((slot) => {
    const text = store.get(keyOf(slot));
    if (text === null) return { slot, meta: null };
    try {
      const env = readEnvelope(text);
      return { slot, meta: metaOf(slot, env.state, env.savedAt, place) };
    } catch (e) {
      return { slot, meta: null, error: `This save could not be read. ${(e as Error).message}` };
    }
  });
}

/** The slot saved most recently, or null when there is no good save. */
export function newest(store: SaveStore): SlotId | null {
  let best: SlotInfo | null = null;
  for (const s of list(store)) if (s.meta && (!best?.meta || s.meta.savedAt > best.meta.savedAt)) best = s;
  return best ? best.slot : null;
}

export function remove(store: SaveStore, slot: SlotId): void {
  checkSlot(slot);
  store.remove(keyOf(slot));
}

/** Copy an already-read save text into a slot (used by Import). */
export function putText(store: SaveStore, slot: SlotId, text: string): void {
  checkSlot(slot);
  readEnvelope(text);
  store.set(keyOf(slot), text);
}

/** The raw text in a slot, for Export of a slot. */
export function slotText(store: SaveStore, slot: SlotId): string | null {
  checkSlot(slot);
  return store.get(keyOf(slot));
}

/** A save file as JSON text, with the FE-ELDORIA header. */
export function exportSave(state: GameState, clock: Clock): string {
  return JSON.stringify(envelope(state, clock()), null, 1);
}

/** Read a save file. Throws an Error with a plain message for each kind of bad file. */
export function importSave(text: string): GameState {
  return readEnvelope(text).state;
}

/** Read the header and state of a save text, upgrading old versions. */
export function readEnvelope(text: string): SaveEnvelope {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('This is not a save file: the text is not valid JSON.');
  }
  if (!isObj(raw)) throw new Error('This is not a save file.');
  if (!('game' in raw)) throw new Error('This file has no FE-ELDORIA header, so it is not a save from this game.');
  if (raw.game !== GAME_ID) throw new Error(`This save is from another game ("${String(raw.game)}").`);
  if (typeof raw.version !== 'number') throw new Error('This save file has no version number.');
  if (raw.version > SAVE_VERSION) throw new Error(newerMessage(raw.version));
  const state = upgrade(raw.state);
  return { game: GAME_ID, version: state.version, savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '', state };
}

function newerMessage(v: number): string {
  return `This save is from a newer version of the game (save version ${v}, this game reads up to ${SAVE_VERSION}). Update the game to load it.`;
}

/**
 * Upgrade steps. UPGRADES[n] turns a version n state into version n + 1.
 * When GameState changes shape: bump SAVE_VERSION in types.ts and add one step here.
 */
const UPGRADES: Record<number, (s: Record<string, unknown>) => void> = {
  0: (s) => {
    if (!isObj(s.victories)) s.victories = {};
  },
};

/** Run every upgrade step from the state's version up to SAVE_VERSION, then check the shape. */
export function upgrade(raw: unknown): GameState {
  if (!isObj(raw)) throw new Error('The save holds no game state.');
  const s = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
  let v = typeof s.version === 'number' ? s.version : 0;
  if (v > SAVE_VERSION) throw new Error(newerMessage(v));
  while (v < SAVE_VERSION) {
    const step = UPGRADES[v];
    if (!step) throw new Error(`The game cannot upgrade a version ${v} save.`);
    step(s);
    v += 1;
    s.version = v;
  }
  s.settings = normalizeSettings(s.settings);
  repair(s);
  const problems = shapeProblems(s);
  if (problems.length) throw new Error(`The save is damaged: ${problems.join('; ')}.`);
  return s as unknown as GameState;
}

const HEX = /^#[0-9a-fA-F]{3,8}$/;
const SHAPES = ['circle', 'diamond', 'square', 'hex'];

/**
 * Fill parts a hand-edited or older file may lack, and drop what cannot be trusted:
 * story lists, tutorial fields, hero colours that are not plain #hex (they go into style
 * attributes), unknown shapes, and bag items the game does not know.
 */
export function repair(s: Record<string, unknown>): void {
  const story = s.story;
  if (isObj(story)) {
    for (const k of ['cutscenes', 'offers', 'battles', 'mapActions', 'party']) if (!Array.isArray(story[k])) story[k] = [];
    if (!isObj(story.skills)) story.skills = {};
    // Queue marks (D-310): an older save has none, and every entry it queued counts as seen. A bad mark is fixed to
    // a whole number inside its list, so a hand-edited file can neither replay the whole queue nor skip past its end.
    const lists = { cutscenes: story.cutscenes as unknown[], offers: story.offers as unknown[] };
    const old = marksForOldSave({ cutscenes: lists.cutscenes as string[], offers: lists.offers as string[] });
    const marks = isObj(story.shown) ? story.shown : {};
    const mark = (k: 'cutscenes' | 'offers'): number => {
      const v = marks[k];
      return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(lists[k].length, Math.floor(v))) : old[k];
    };
    story.shown = { cutscenes: mark('cutscenes'), offers: mark('offers') };
    // Choices made (D-313): an older save has no list, so it is rebuilt from the "Choice:" lines still in the log.
    if (Array.isArray(story.made)) {
      story.made = story.made.filter((x) => isObj(x) && typeof x.choice === 'string' && typeof x.option === 'string').map((x) => ({ choice: x.choice, option: x.option }));
    } else {
      story.made = madeFromLog(Array.isArray(s.log) ? s.log.filter((l): l is string => typeof l === 'string') : []);
    }
  }
  if ('pendingBattle' in s && typeof s.pendingBattle !== 'string') delete s.pendingBattle;
  // Camp talks and bonds were removed (D-350): an older save's record of them is dropped.
  delete s.camp;
  for (const k of ['campedSinceFight', 'restHintShown']) if (k in s && s[k] !== true) delete s[k];
  if ('storyXpPaid' in s && !(Number.isInteger(s.storyXpPaid) && (s.storyXpPaid as number) >= 0)) delete s.storyXpPaid;
  const t = s.tutorial;
  if (isObj(t)) {
    if (!Array.isArray(t.tipsShown)) t.tipsShown = [];
    if (typeof t.step !== 'number') t.step = 0;
    if (!['unasked', 'off', 'active', 'done'].includes(t.status as string)) t.status = 'done';
  }
  const party = s.party;
  if (isObj(party)) {
    // Web left the game (D-338): scrolls of Web in an older bag become scrolls of Melf's Acid Arrow, at the same price.
    if (isObj(party.bag) && typeof party.bag.scrollWeb === 'number') {
      const bag = party.bag as Record<string, unknown>;
      bag.scrollAcidArrow = (typeof bag.scrollAcidArrow === 'number' ? bag.scrollAcidArrow : 0) + (bag.scrollWeb as number);
      delete bag.scrollWeb;
    }
    if (isObj(party.bag)) for (const id of Object.keys(party.bag)) if (!ITEMS[id] || typeof party.bag[id] !== 'number') delete party.bag[id];
    if (Array.isArray(party.members)) {
      for (const m of party.members) {
        if (!isObj(m)) continue;
        if (!isObj(m.look)) m.look = { color: '#888888', shape: 'circle' };
        const look = m.look as Record<string, unknown>;
        if (typeof look.color !== 'string' || !HEX.test(look.color)) look.color = '#888888';
        if (!SHAPES.includes(look.shape as string)) look.shape = 'circle';
        if (typeof look.art === 'string' && !/^[a-z0-9-]+$/.test(look.art)) delete look.art;
        // The spell picker (D-286): keep only what the game knows; an older save simply has none.
        if ('spellPicker' in m) {
          const sp = cleanPrefs(m.spellPicker);
          if (sp) m.spellPicker = sp;
          else delete m.spellPicker;
        }
        // Ranger favored enemies (D-324): keep known kinds, each once. An older save has none: the game picks.
        if ('favoredEnemies' in m) {
          const fe = Array.isArray(m.favoredEnemies)
            ? m.favoredEnemies.filter((k, i, a): k is FavoredKind => FAVORED_KINDS.includes(k as FavoredKind) && a.indexOf(k) === i)
            : [];
          if (fe.length) m.favoredEnemies = fe.slice(0, 5);
          else delete m.favoredEnemies;
        }
        // Rune work (D-346): keep valid records only; a bad one is dropped (the weapon is plain again).
        if ('runes' in m) {
          const out: Record<string, unknown> = {};
          if (isObj(m.runes)) {
            for (const slot of ['weapon', 'ranged']) {
              const r = (m.runes as Record<string, unknown>)[slot];
              if (!isObj(r) || typeof r.item !== 'string' || !ITEMS[r.item] || ITEMS[r.item].kind !== 'weapon') continue;
              const plus = typeof r.plus === 'number' && Number.isInteger(r.plus) ? Math.min(3, Math.max(1, r.plus)) : 0;
              if (!plus) continue;
              const effects = Array.isArray(r.effects) ? r.effects.filter((e, i, arr): e is RuneId => RUNE_IDS.includes(e as RuneId) && arr.indexOf(e) === i) : [];
              const bane = effects.includes('bane') && BANE_KINDS.includes(r.bane as FavoredKind) ? (r.bane as FavoredKind) : undefined;
              const fx = effects.filter((e) => e !== 'bane' || bane).slice(0, 3 - plus);
              const name = typeof r.name === 'string' && r.name.trim() ? r.name.replace(/\s+/g, ' ').trim().slice(0, 20) : undefined;
              out[slot] = { item: r.item, plus, effects: fx, ...(bane && fx.includes('bane') ? { bane } : {}), ...(name ? { name } : {}) };
            }
          }
          if (Object.keys(out).length) m.runes = out;
          else delete m.runes;
        }
        // Spell uses spent since the last rest (HR-REST): keep whole counts for known spells and class abilities (D-297, D-298). No record means full spells.
        // Lay on hands counts hit points, so its cap is higher (D-322).
        if ('spentSpells' in m) {
          const spent: Record<string, number> = {};
          if (isObj(m.spentSpells)) {
            for (const [k, n] of Object.entries(m.spentSpells)) {
              if (spentKeyOk(k) && typeof n === 'number' && Number.isInteger(n) && n > 0) spent[k] = Math.min(n, k === 'ability:layOnHands' ? 999 : 99);
            }
          }
          if (Object.keys(spent).length) m.spentSpells = spent;
          else delete m.spentSpells;
        }
      }
    }
  }
}

/** What is wrong with one hero, as a short phrase, or null. */
function memberProblem(m: unknown, i: number): string | null {
  if (!isObj(m)) return `hero ${i + 1} is broken`;
  const name = typeof m.name === 'string' ? m.name : `hero ${i + 1}`;
  if (typeof m.id !== 'string' || typeof m.name !== 'string') return `${name} has no id or name`;
  if (!(typeof m.race === 'string' && m.race in RACES)) return `${name} has an unknown race`;
  if (!(typeof m.cls === 'string' && m.cls in CLASSES)) return `${name} has an unknown class`;
  if (!(typeof m.level === 'number' && m.level >= 1 && m.level <= 20)) return `${name} has a bad level`;
  if (typeof m.hp !== 'number' || !Number.isFinite(m.hp)) return `${name} has bad hit points`;
  if (!isObj(m.base) || !['str', 'dex', 'con', 'int', 'wis', 'cha'].every((a) => typeof (m.base as Record<string, unknown>)[a] === 'number')) return `${name} has bad ability scores`;
  if (!isObj(m.equipment) || !isObj(m.ranks) || !Array.isArray(m.feats)) return `${name} has broken gear, skills or feats`;
  return null;
}

/** What is wrong with a state's shape, as short phrases. Empty when it is fine. */
export function shapeProblems(s: Record<string, unknown>): string[] {
  const out: string[] = [];
  const need = (ok: boolean, what: string): void => {
    if (!ok) out.push(what);
  };
  const num = (k: string): void => need(typeof s[k] === 'number' && Number.isFinite(s[k]), `${k} is not a number`);
  num('version');
  num('seed');
  num('rolls');
  num('playSeconds');
  const party = s.party;
  need(isObj(party) && Array.isArray(party.members) && isObj(party.bag) && typeof party.mode === 'string', 'party is missing or broken');
  if (isObj(party) && Array.isArray(party.members)) {
    need(party.members.length > 0, 'the party has no heroes');
    party.members.forEach((m, i) => {
      const p = memberProblem(m, i);
      if (p) out.push(p);
    });
  }
  const story = s.story;
  need(isObj(story) && isObj(story.flags) && isObj(story.quests) && Array.isArray(story.party), 'story state is missing or broken');
  const w = s.world;
  need(isObj(w) && typeof w.map === 'string' && typeof w.x === 'number' && typeof w.y === 'number', 'world position is missing or broken');
  need(isObj(s.npcs), 'npcs is missing');
  need(Array.isArray(s.codex), 'codex is missing');
  need(isObj(s.tutorial), 'tutorial is missing');
  need(Array.isArray(s.log), 'log is missing');
  need(isObj(s.victories), 'victories is missing');
  if (s.prologue !== undefined) need(validPrologue(s.prologue), 'the new-game opening (heroes waiting for classes) is broken');
  return out;
}

export function formatBytes(n: number): string {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function sizeWarning(bytes: number): string | undefined {
  if (bytes <= BIG_SAVE_BYTES) return undefined;
  return `This save is ${formatBytes(bytes)}, over 1 MB. A phone may run out of room; export old saves and delete them.`;
}

/** Play time as h:mm. */
export function formatPlayTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

// ---- Settings outside a game ----

const TEXT_SCALES = [1, 1.25, 1.5];

/** Fill missing or bad fields with the defaults, drop unknown fields. */
export function normalizeSettings(raw: unknown): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (!isObj(raw)) return out;
  const pick = <K extends keyof Settings>(k: K, ok: (v: unknown) => boolean): void => {
    if (ok(raw[k])) out[k] = raw[k] as Settings[K];
  };
  const bool = (v: unknown): boolean => typeof v === 'boolean';
  const oneOf = (...vals: unknown[]) => (v: unknown): boolean => vals.includes(v);
  pick('uiMode', oneOf('simple', 'informative'));
  pick('fightView', oneOf('simple', 'expanded'));
  pick('screen', oneOf('dual', 'single'));
  pick('controls', oneOf('auto', 'split', 'over'));
  pick('confirmMoves', bool);
  pick('avoidAoO', bool);
  pick('textScale', oneOf(...TEXT_SCALES));
  pick('reducedMotion', bool);
  pick('highContrast', bool);
  pick('difficulty', oneOf('story', 'normal', 'hard'));
  pick('tips', bool);
  pick('battleSpeed', oneOf('normal', 'fast', 'instant'));
  pick('leftHand', bool);
  return out;
}

/** Settings kept outside any game (title screen). */
export function loadSettings(store: SaveStore): Settings {
  const text = store.get(SETTINGS_KEY);
  if (text === null) return { ...DEFAULT_SETTINGS };
  try {
    return normalizeSettings(JSON.parse(text));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function storeSettings(store: SaveStore, s: Settings): void {
  store.set(SETTINGS_KEY, JSON.stringify(normalizeSettings(s)));
}

// ---- helpers ----

function envelope(state: GameState, savedAt: string): SaveEnvelope {
  return { game: GAME_ID, version: state.version, savedAt, state };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}
