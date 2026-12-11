/**
 * Field battles: which map, which foes, and where the party stands, for the party the player made.
 * The battle rules and the map come from src/rules and src/data unchanged.
 */
import { FIRE_BEETLE, GHOUL, monster, SCENARIO_UNITS } from '../data/roster';
import { GRAVEWATCH_FORD } from '../data/maps';
import { Battle, Setup } from '../rules/battle';
import { DuelBattle, duelResultLines, duelSetup, startDuel } from './arenas';
import { partyUnitDefs } from './character';
import type { Party, Settings } from './types';

export interface FieldBattle {
  id: string;
  title: string;
  /** XP given to each hero who stands at the end (SRD: CR 1 foes against a level-3 party). */
  xpEach: number;
  gold: number;
  /** Story flag set on a win. */
  winFlag?: string;
  /** Story map (story/maps) whose battle_start, battle_won and battle_lost triggers belong to this battle. */
  storyMap?: string;
}

export const FIELD_BATTLES: Record<string, FieldBattle> = {
  gravewatch_ford: { id: 'gravewatch_ford', title: 'Gravewatch Ford', xpEach: 400, gold: 120, winFlag: 'ford_cleared' },
  // The story's duel_won trigger pays the wager and sets the axe; xpEach matches its 300 xp (story xp is not given to heroes).
  market_duel: { id: 'market_duel', title: 'Market Square duel', xpEach: 300, gold: 0, storyMap: 'market_duel' },
};

/** Extra input for a field battle: the story map actions queued by its battle_start event. */
export interface FieldBattleOpts {
  mapActions?: readonly string[];
}

/** Squares the party may start on, west of the river, best first (the prototype's Haterade squares). */
const HERO_SQUARES = SCENARIO_UNITS.filter((s) => s.def.side === 'haterades').map((s) => s.pos);

/** Foes at Gravewatch Ford, strongest threat first. */
const FORD_FOES = [
  { def: monster(GHOUL, 'ghoul1', 'Ghoul', 'G1'), pos: { x: 12, y: 3 } },
  { def: monster(FIRE_BEETLE, 'beetle1', 'Giant Fire Beetle', 'B1'), pos: { x: 10, y: 4 } },
  { def: monster(GHOUL, 'ghoul2', 'Ghoul', 'G2'), pos: { x: 13, y: 6 } },
  { def: monster(FIRE_BEETLE, 'beetle2', 'Giant Fire Beetle', 'B2'), pos: { x: 10, y: 7 } },
  { def: monster(GHOUL, 'ghoul3', 'Ghoul', 'G3'), pos: { x: 12, y: 9 } },
  { def: monster(FIRE_BEETLE, 'beetle3', 'Giant Fire Beetle', 'B3'), pos: { x: 11, y: 8 } },
  { def: monster(GHOUL, 'ghoul4', 'Ghoul', 'G4'), pos: { x: 14, y: 2 } },
  { def: monster(GHOUL, 'ghoul5', 'Ghoul', 'G5'), pos: { x: 14, y: 10 } },
];

/**
 * How many foes come, by difficulty and party size. The prototype's 8 foes were balanced for 7 Haterades;
 * smaller parties face fewer (decision D-012). Story mode takes off 40 percent, Hard adds two.
 */
export function foeCount(partySize: number, difficulty: Settings['difficulty']): number {
  const base = Math.round((FORD_FOES.length * partySize) / 7);
  const n = difficulty === 'story' ? Math.round(base * 0.6) : difficulty === 'hard' ? base + 2 : base;
  return Math.max(1, Math.min(FORD_FOES.length, n));
}

export function battleSetup(battleId: string, party: Party, difficulty: Settings['difficulty']): Setup[] {
  if (!FIELD_BATTLES[battleId]) throw new Error(`no field battle "${battleId}"`);
  if (battleId === 'market_duel') return duelSetup(party, difficulty);
  const heroes = partyUnitDefs(party).filter((_, i) => party.members[i].hp > 0);
  if (!heroes.length) throw new Error('every hero is down: rest at a camp first');
  const setup: Setup[] = heroes.slice(0, HERO_SQUARES.length).map((def, i) => ({ def, pos: HERO_SQUARES[i] }));
  for (const f of FORD_FOES.slice(0, foeCount(party.members.length, difficulty))) setup.push(f);
  return setup;
}

/** The one entry point for every field battle. */
export function startFieldBattle(
  battleId: string,
  party: Party,
  difficulty: Settings['difficulty'],
  seed: number,
  opts: FieldBattleOpts = {},
): Battle {
  if (battleId === 'market_duel') return startDuel(party, difficulty, seed, opts.mapActions);
  return new Battle(GRAVEWATCH_FORD, battleSetup(battleId, party, difficulty), seed);
}

/**
 * Story map events to fire for a battle (src/story/engine.ts fire): 'start' before the battle is built,
 * true or false after it ends. Empty for a battle with no story map.
 */
export function storyEventsFor(battleId: string, when: boolean | 'start'): Array<{ map: string; on: 'battle_start' | 'battle_won' | 'battle_lost' }> {
  const map = FIELD_BATTLES[battleId]?.storyMap;
  if (!map) return [];
  return [{ map, on: when === 'start' ? 'battle_start' : when ? 'battle_won' : 'battle_lost' }];
}

/** Lines for the result window, after the outcome line. */
export function battleResultLines(battleId: string, b: Battle, won: boolean): string[] {
  const def = FIELD_BATTLES[battleId];
  if (b instanceof DuelBattle) return [...duelResultLines(b, won), ...(won ? [`Each hero gains ${def.xpEach} XP.`] : [])];
  return won
    ? [`Each hero gains ${def.xpEach} XP.`, `The party finds ${def.gold} gp on the riverbank.`]
    : ['The party pulls back across the river and wakes on the bank, hurt but alive.', 'Rest at a camp before you try again.'];
}
