/**
 * Field battles: which map, which foes, and where the party stands, for the party the player made.
 * The battle rules and the map come from src/rules and src/data unchanged.
 */
import { FIRE_BEETLE, GHOUL, monster, SCENARIO_UNITS } from '../data/roster';
import { GRAVEWATCH_FORD } from '../data/maps';
import { Battle, Setup } from '../rules/battle';
import { DuelBattle, duelResultLines, duelSetup, startDuel } from './arenas';
import { partyUnitDefs } from './character';
import type { Session } from './session';
import type { GameState, Party, Settings } from './types';
import { fire } from '../story/engine';

export interface FieldBattle {
  id: string;
  title: string;
  /**
   * XP given to each hero who stands at the end. Set by hand, not from the SRD encounter table: the SRD gives a
   * level-3 party about 450 XP each for the ford, so a level would take 7 fights, and the story has 2 so far.
   * The duel and the ford together give one level at level 3 (3000 XP); see tests/aftermath.test.ts.
   */
  xpEach: number;
  gold: number;
  /** Story flag set on a win. */
  winFlag?: string;
  /** Story map (story/maps) whose battle_start, battle_won and battle_lost triggers belong to this battle. */
  storyMap?: string;
}

export const FIELD_BATTLES: Record<string, FieldBattle> = {
  gravewatch_ford: { id: 'gravewatch_ford', title: 'Gravewatch Ford', xpEach: 1800, gold: 120, winFlag: 'ford_cleared' },
  // The story's duel_won trigger pays the wager and sets the axe. Its "xp" story flag is not given to heroes; xpEach is.
  market_duel: { id: 'market_duel', title: 'Market Square duel', xpEach: 1200, gold: 0, storyMap: 'market_duel' },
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
  const xpLine = `Each hero still standing gains ${def.xpEach} XP.`;
  if (b instanceof DuelBattle) return [...duelResultLines(b, won), ...(won ? [xpLine] : [])];
  return won
    ? [xpLine, `The party finds ${def.gold} gp on the riverbank.`]
    : ['The party pulls back across the river and wakes on the bank, hurt but alive.', 'Rest at a camp before you try again.'];
}

// ---- A battle held in the save ----
// main.ts saves just before a battle starts. The save says which battle, so Continue after a reload goes straight
// back into it with every choice already made (a story cutscene's duel terms, for example), instead of to the field,
// where the same choice would be offered again and its effects would apply twice.

/** Mark the battle that is about to start. Call before the autosave. */
export function holdBattle(state: GameState, battleId: string): void {
  state.pendingBattle = battleId;
}

/** The field battle a loaded save was made just before, or null. */
export function pendingBattle(state: GameState): string | null {
  const id = state.pendingBattle;
  return typeof id === 'string' && FIELD_BATTLES[id] ? id : null;
}

/** The battle is over (or could not start): the next save goes to the field. */
export function releaseBattle(state: GameState): void {
  delete state.pendingBattle;
}

/**
 * Fire a field battle's battle_start story events and build the battle, with a seed from the run.
 * From the same saved state this gives the same battle, so a reload cannot reroll it. Throws when the party cannot fight.
 */
export function openFieldBattle(session: Session, battleId: string): Battle {
  const before = session.state.story.mapActions.length;
  session.update((st) => {
    for (const e of storyEventsFor(battleId, 'start')) fire(session.story, st.story, e.map, e.on, () => session.d20());
  });
  return startFieldBattle(battleId, session.state.party, session.state.settings.difficulty, session.battleSeed(), {
    mapActions: session.state.story.mapActions.slice(before),
  });
}
