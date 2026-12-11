/**
 * Camp talks and supports: heroes who fight side by side grow closer.
 * Pure TypeScript (no DOM, no Phaser).
 *
 * - A bond value per pair of heroes, keyed by their character ids (pairKey).
 * - +1 bond for each won battle where both heroes took part (fallen ones too), +1 for each camp talk seen.
 * - Support ranks C, B and A at bond thresholds (RANK_AT). Each rank opens one camp talk for the pair, seen once.
 * - In battle a hero gets +1 on attack rolls while an ally of rank C or B stands next to it, +2 at rank A.
 *   Only the best ally counts. It is a morale bonus, so it does not stack with other morale bonuses.
 *
 * The state lives in GameState.camp (an optional field; older saves lack it). Until types.ts declares it,
 * this module reads it through a local type guard (decision log: camp-decisions.md).
 * Talk text lives in story/camp/*.yaml.
 */
import { parse } from 'yaml';
import { partyUnitDefs, premadeDef } from './character';
import type { Character, GameState, Party, PartyMode, PartyRole } from './types';

export type SupportRank = 'C' | 'B' | 'A';
export const CAMP_RANKS: SupportRank[] = ['C', 'B', 'A'];

/**
 * Bond needed for each rank. The build has two group battles (the ford and the crypt), so the path is:
 * first win -> C talk; second win -> B talk -> A talk. Raise A when there are more battles.
 */
export const RANK_AT: Record<SupportRank, number> = { C: 1, B: 3, A: 4 };

/** Attack bonus while an ally of this rank stands adjacent. */
export const RANK_BONUS: Record<SupportRank, number> = { C: 1, B: 1, A: 2 };

export interface CampState {
  /** pairKey(a, b) -> bond. */
  bonds: Record<string, number>;
  /** seenKey(pair, rank) of every talk seen. */
  seen: string[];
}

/** GameState with the camp field (until types.ts declares it). */
type WithCamp = GameState & { camp?: unknown };

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export function isCampState(x: unknown): x is CampState {
  return (
    isObj(x) &&
    isObj(x.bonds) &&
    Object.values(x.bonds).every((v) => typeof v === 'number' && Number.isFinite(v)) &&
    Array.isArray(x.seen) &&
    x.seen.every((v) => typeof v === 'string')
  );
}

/** The camp state, or an empty one. Does not change the game state. */
export function campOf(state: GameState): CampState {
  const c = (state as WithCamp).camp;
  return isCampState(c) ? c : { bonds: {}, seen: [] };
}

/** The camp state, added (or repaired) when missing. Use inside session.update. */
export function ensureCamp(state: GameState): CampState {
  const s = state as WithCamp;
  if (!isCampState(s.camp)) s.camp = { bonds: {}, seen: [] };
  return s.camp as CampState;
}

export const pairKey = (a: string, b: string): string => (a < b ? `${a}+${b}` : `${b}+${a}`);
export const seenKey = (pair: string, rank: SupportRank): string => `${pair}@${rank}`;

type BondSource = GameState | Record<string, number>;
const bondsOf = (src: BondSource): Record<string, number> => ('party' in src && isObj(src.party) ? campOf(src as GameState).bonds : (src as Record<string, number>));

export function bondOf(src: BondSource, a: string, b: string): number {
  return bondsOf(src)[pairKey(a, b)] ?? 0;
}

/** The highest rank this bond reaches, or null below C. */
export function rankFor(bond: number): SupportRank | null {
  let out: SupportRank | null = null;
  for (const r of CAMP_RANKS) if (bond >= RANK_AT[r]) out = r;
  return out;
}

/** The next rank and the bond it needs, or null at A. */
export function nextRank(bond: number): { rank: SupportRank; at: number } | null {
  const r = CAMP_RANKS.find((x) => bond < RANK_AT[x]);
  return r ? { rank: r, at: RANK_AT[r] } : null;
}

/**
 * Attack bonus for hero `heroId` with these allies adjacent (character ids, or unit ids when the bonds are keyed
 * by them). The best ally counts: +1 at rank C or B, +2 at rank A.
 */
export function supportBonus(src: BondSource, heroId: string, adjacentAllyIds: readonly string[]): number {
  const bonds = bondsOf(src);
  let best = 0;
  for (const ally of adjacentAllyIds) {
    if (ally === heroId) continue;
    const r = rankFor(bonds[pairKey(heroId, ally)] ?? 0);
    if (r) best = Math.max(best, RANK_BONUS[r]);
  }
  return best;
}

/** First name, or the stat block's short name for premade heroes ("Durgan"). */
export function shortName(c: Character): string {
  if (c.premadeId) {
    const def = premadeDef(c.premadeId);
    if (def) return def.short;
  }
  return c.name.split(' ')[0];
}

export interface BondChange {
  key: string;
  rank: SupportRank;
  /** Result window line: "Maren and Nim grew closer: support C." (Not every pair has a talk, so it does not promise one.) */
  text: string;
}

/**
 * After a won battle: +1 bond for every pair of heroes among `unitIds` (the battle's unit ids; foes are ignored).
 * Mutates the state (call inside session.update). Returns the pairs that reached a new rank.
 */
export function bondAfterWin(state: GameState, unitIds: readonly string[]): BondChange[] {
  const defs = partyUnitDefs(state.party);
  const ids = new Set(unitIds);
  const fought = state.party.members.filter((_, i) => ids.has(defs[i].id));
  if (fought.length < 2) return [];
  const camp = ensureCamp(state);
  const out: BondChange[] = [];
  for (let i = 0; i < fought.length; i++) {
    for (let j = i + 1; j < fought.length; j++) {
      const key = pairKey(fought[i].id, fought[j].id);
      const before = rankFor(camp.bonds[key] ?? 0);
      camp.bonds[key] = (camp.bonds[key] ?? 0) + 1;
      const after = rankFor(camp.bonds[key]);
      if (after && after !== before) {
        out.push({ key, rank: after, text: `${shortName(fought[i])} and ${shortName(fought[j])} grew closer: support ${after}.` });
      }
    }
  }
  return out;
}

/**
 * Support bonuses for a battle, keyed by unit id: table[hero][ally] = attack bonus while that ally is adjacent.
 * Heroes and allies with no bonus are left out. battles.ts copies table[def.id] into each hero's UnitDef.supports.
 * `src` is the game state (or its camp bonds).
 */
export function supportTable(party: Party, src: BondSource): Record<string, Record<string, number>> {
  const defs = partyUnitDefs(party);
  const m = party.members;
  const bonds = bondsOf(src);
  const out: Record<string, Record<string, number>> = {};
  for (let i = 0; i < m.length; i++) {
    for (let j = 0; j < m.length; j++) {
      if (i === j) continue;
      const r = rankFor(bonds[pairKey(m[i].id, m[j].id)] ?? 0);
      if (!r) continue;
      (out[defs[i].id] ??= {})[defs[j].id] = RANK_BONUS[r];
    }
  }
  return out;
}

// ------------------------------------------------------------------ talks

export interface TalkLine {
  /** One of the pair's two names. */
  by: string;
  text: string;
}

export interface TalkSet {
  id: string;
  /** 'custom': pair names are story roles (lead, scout, caster, healer) of heroes the player made. 'haterades': premade hero ids. */
  party: PartyMode;
  pair: [string, string];
  ranks: Record<SupportRank, TalkLine[]>;
}

/** Parse the YAML files under story/camp/. Throws with the file path when a file is broken. */
export function parseCampTalks(files: Record<string, string>): TalkSet[] {
  const out: TalkSet[] = [];
  for (const [path, text] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
    const fail = (why: string): never => {
      throw new Error(`${path}: ${why}`);
    };
    const doc = parse(text) as unknown;
    if (!isObj(doc)) fail('not a camp talk');
    const d = doc as Record<string, unknown>;
    if (typeof d.id !== 'string') fail('no id');
    if (d.party !== 'custom' && d.party !== 'haterades') fail('party must be custom or haterades');
    if (!Array.isArray(d.pair) || d.pair.length !== 2 || !d.pair.every((p) => typeof p === 'string')) fail('pair must name two heroes');
    const ranks = {} as Record<SupportRank, TalkLine[]>;
    for (const r of CAMP_RANKS) {
      const list = d[r] ?? [];
      if (!Array.isArray(list)) fail(`rank ${r} must be a list of lines`);
      ranks[r] = (list as unknown[]).map((line, i) => {
        if (!isObj(line) || Object.keys(line).length !== 1) return fail(`rank ${r} line ${i + 1} must be "speaker: text"`);
        const [by, said] = Object.entries(line)[0];
        if (typeof said !== 'string') return fail(`rank ${r} line ${i + 1} has no text`);
        return { by, text: said.trim() };
      });
    }
    out.push({ id: d.id as string, party: d.party as PartyMode, pair: [...(d.pair as string[])] as [string, string], ranks });
  }
  return out;
}

const ROLES: PartyRole[] = ['lead', 'scout', 'caster', 'healer'];

/** Does this hero fill this name of a talk? Custom talks match heroes the player made by role; premade talks by premade id. */
function fills(set: TalkSet, name: string, c: Character): boolean {
  return set.party === 'custom' ? !c.premadeId && c.role === name : c.premadeId === name;
}

/** Problems with the talks, in plain words: unknown heroes, speakers outside the pair, empty ranks. Empty when fine. */
export function talkProblems(sets: TalkSet[], parties: Record<PartyMode, Character[]>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of sets) {
    if (seen.has(t.id)) out.push(`${t.id}: id used twice`);
    seen.add(t.id);
    if (t.pair[0] === t.pair[1]) out.push(`${t.id}: a hero cannot talk to themself`);
    for (const name of t.pair) {
      const known = t.party === 'custom' ? ROLES.includes(name as PartyRole) && parties.custom.some((c) => fills(t, name, c)) : parties.haterades.some((c) => fills(t, name, c));
      if (!known) out.push(`${t.id}: "${name}" is not a ${t.party === 'custom' ? 'party role' : 'premade hero'}`);
    }
    for (const r of CAMP_RANKS) {
      if (!t.ranks[r].length) out.push(`${t.id}: rank ${r} has no lines`);
      for (const l of t.ranks[r]) {
        if (!t.pair.includes(l.by)) out.push(`${t.id}: rank ${r} speaker "${l.by}" is not in the pair`);
        if (!l.text) out.push(`${t.id}: rank ${r} has an empty line`);
      }
    }
  }
  return out;
}

export interface CampPair {
  key: string;
  a: Character;
  b: Character;
  aName: string;
  bName: string;
  bond: number;
  rank: SupportRank | null;
  next: { rank: SupportRank; at: number } | null;
  /** 0..1 from the last rank (or 0) to the next; 1 at rank A. */
  progress: number;
  /** The pair's talks, when there are any. */
  set?: TalkSet;
  /** Which side of the set each hero is: setSide[0] is a's name in the set. */
  sides?: [string, string];
  /** The lowest rank reached whose talk is not seen yet. */
  ready: SupportRank | null;
}

/** Every pair in the party: ready talks first, then pairs with talks, then by bond (highest first), then party order. */
export function campPairs(state: GameState, sets: TalkSet[]): CampPair[] {
  const camp = campOf(state);
  const m = state.party.members;
  const out: Array<CampPair & { order: number }> = [];
  let order = 0;
  for (let i = 0; i < m.length; i++) {
    for (let j = i + 1; j < m.length; j++) {
      const a = m[i];
      const b = m[j];
      const key = pairKey(a.id, b.id);
      const bond = camp.bonds[key] ?? 0;
      const rank = rankFor(bond);
      const next = nextRank(bond);
      const from = rank ? RANK_AT[rank] : 0;
      const progress = next ? Math.max(0, Math.min(1, (bond - from) / (next.at - from))) : 1;
      let set: TalkSet | undefined;
      let sides: [string, string] | undefined;
      for (const t of sets) {
        if (fills(t, t.pair[0], a) && fills(t, t.pair[1], b)) sides = [t.pair[0], t.pair[1]];
        else if (fills(t, t.pair[1], a) && fills(t, t.pair[0], b)) sides = [t.pair[1], t.pair[0]];
        if (sides) {
          set = t;
          break;
        }
      }
      const ready = set ? (CAMP_RANKS.find((r) => bond >= RANK_AT[r] && set!.ranks[r].length > 0 && !camp.seen.includes(seenKey(key, r))) ?? null) : null;
      out.push({ key, a, b, aName: shortName(a), bName: shortName(b), bond, rank, next, progress, set, sides, ready, order: order++ });
    }
  }
  out.sort((x, y) => Number(!!y.ready) - Number(!!x.ready) || Number(!!y.set) - Number(!!x.set) || y.bond - x.bond || x.order - y.order);
  return out.map(({ order: _o, ...p }) => p);
}

/** A talk's lines with speaker names, and {name} placeholders (the set's pair names) filled with first names. */
export function talkLines(pair: CampPair, rank: SupportRank): Array<{ name: string; text: string; side: 'a' | 'b' }> {
  if (!pair.set || !pair.sides) return [];
  const [sa, sb] = pair.sides;
  const fill = (text: string): string => text.replace(/\{(\w+)\}/g, (all, k: string) => (k === sa ? pair.aName : k === sb ? pair.bName : all));
  return pair.set.ranks[rank].map((l) => (l.by === sa ? { name: pair.aName, text: fill(l.text), side: 'a' as const } : { name: pair.bName, text: fill(l.text), side: 'b' as const }));
}

/** Mark a talk seen and add 1 bond. Does nothing when it was seen already. Call inside session.update. */
export function seeTalk(state: GameState, key: string, rank: SupportRank): void {
  const camp = ensureCamp(state);
  const k = seenKey(key, rank);
  if (camp.seen.includes(k)) return;
  camp.seen.push(k);
  camp.bonds[key] = (camp.bonds[key] ?? 0) + 1;
}
