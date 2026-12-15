/**
 * Field battles: which map, which foes, and where the party stands, for the party the player made.
 * The battle rules and the map come from src/rules and src/data unchanged.
 */
import { FIRE_BEETLE, GHOUL, MUMMY, monster, SCENARIO_UNITS } from '../data/roster';
import {
  CRYPT_HERO_SQUARES, CRYPT_MUMMY_SQUARE, FORD_SHALLOWS, GRAVEWATCH_CRYPT, GRAVEWATCH_FORD, SHALLOWS_FOE_SQUARES, SHALLOWS_HERO_SQUARES,
} from '../data/maps';
import type { GridMap, Pos } from '../rules/grid';
import { Battle, Setup } from '../rules/battle';
import { DuelBattle, duelResultLines, duelSetup, owlRoostSetup, startDuel, startOwlRoost, withSupports } from './arenas';
import { supportTable } from './camp';
import { partyUnitDefs } from './character';
import { readTrail } from './feats';
import type { Session } from './session';
import type { GameState, Party, Settings } from './types';
import type { UnitDef } from '../rules/units';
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
  /**
   * Story map (story/maps) whose triggers belong to this battle: battle_start (openFieldBattle), round_start,
   * foe_defeated and unit_enters_zone during the fight (src/rpg/battleStory.ts), battle_won and battle_lost
   * (src/rpg/aftermath.ts). A flag to set on a win goes in a battle_won trigger, or in the field trigger's on_win
   * (world/maps), not here (D-312).
   */
  storyMap?: string;
  /** Zones for unit_enters_zone triggers: zone id (the trigger's target) to the squares of the zone. */
  zones?: Record<string, Pos[]>;
  /**
   * Foe groups for foe_defeated triggers: group id (the trigger's target) to the unit ids in it. The group's event
   * fires once, when its last member is down. Each foe also fires foe_defeated with its own unit id.
   */
  foeGroups?: Record<string, string[]>;
  /** Where the gold is found, for the result window ("on the riverbank"). */
  foundWhere?: string;
  /** Result window lines after a loss. */
  lostLines?: string[];
  /** First line of the result window after a win. No value: "<title> is clear." */
  winHeadline?: string;
}

const FORD_LOST = ['The party pulls back across the river and wakes on the bank, hurt but alive.', 'Rest at a camp before you try again.'];

export const FIELD_BATTLES: Record<string, FieldBattle> = {
  // ford_cleared is set by the field trigger's on_win (world/maps/gravewatch_approach.yaml, afterBattle).
  gravewatch_ford: { id: 'gravewatch_ford', title: 'Gravewatch Ford', xpEach: 1800, gold: 120 },
  // The bet with Theodogre: the party against him and the Haterades (src/rpg/arenas.ts). The story's duel_won and
  // duel_lost triggers pay or take the bet and set the axe; gold 0 here so the bet is never paid twice. XP only on a win.
  market_duel: { id: 'market_duel', title: 'Market Square fight', xpEach: 1200, gold: 0, storyMap: 'market_duel' },
  // The prototype's second fight (src/scenario.ts 'mummy'), reached in the story through the crypt door after the ford.
  // XP is set by hand like the ford and the duel: a third win takes level-4 heroes most of the way to level 5.
  gravewatch_crypt: {
    id: 'gravewatch_crypt',
    title: 'Gravewatch Crypt',
    xpEach: 1500,
    gold: 150,
    storyMap: 'gravewatch_crypt',
    foundWhere: 'among the crypt offerings',
    lostLines: ['The party drags its fallen out of the crypt and wakes on the riverbank, hurt but alive.', 'The crypt door stays open. Rest at a camp before you go back in.'],
  },
  // The Giant Owl Egg: the hen fights for her nest (src/rpg/arenas.ts giantOwl). Started from the nest dialogue or the
  // ledge trigger on world/maps/owl_roost.yaml, whose on_win gives the egg. A giant owl keeps no treasure, so no gold;
  // Hesper's fee pays for the egg. XP by hand like the others: about two thirds of the crypt, for a CR 3 beast.
  owl_roost: {
    id: 'owl_roost',
    title: 'Owl Roost',
    winHeadline: 'The hen is down.',
    xpEach: 1000,
    gold: 0,
    lostLines: ['The hen drives the party off the ledge. Everyone wakes at the foot of the cliff, hurt but alive.', 'She is still awake. Rest at the camp before you climb back up.'],
  },
  // The new-game training fight (src/rpg/prologue.ts): four Haterades against three fire beetles in the shallows
  // below the ford's bridge (src/data/maps.ts FORD_SHALLOWS), so the
  // player learns the controls before their own heroes pick classes. No XP or gold: the Haterades are not the party.
  training: {
    id: 'training',
    title: 'Training at the ford',
    winHeadline: 'Training is over.',
    xpEach: 0,
    gold: 0,
    lostLines: ['The beetles win this round. The Haterades laugh it off and pack up.'],
  },
};

/** Result window lines after the training fight. */
const TRAINING_DONE = ['Your heroes watched every move from the bank.', 'Next, each of your heroes picks a class.'];

/** Result window lines after a won fight at the owl roost, after the XP line. */
const OWL_WON = ['The hen falls from her nest. One egg is yours to take to Hesper, but her bonus is lost.'];

/** Extra input for a field battle: the story map actions queued by its battle_start event. */
export interface FieldBattleOpts {
  /** Camp supports per hero (src/rpg/camp.ts supportTable). */
  supports?: Record<string, Record<string, number>>;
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
 * The mummy's hit points for a party. The prototype's 55 HP mummy was balanced for 7 Haterades. A party's fighting
 * strength grows about with the square of its size (more attacks, and more hit points to share the blows), so a
 * smaller party faces 55 x (size / 7)^2. Normal adds a fifth on top (22 HP for four heroes, 66 for seven), because the
 * newly woken mummy below is softer than the SRD one; Story takes off 40 percent (11, min 12); Hard scales only in a
 * straight line (31 HP for four). Decision D-262.
 */
export function mummyHp(partySize: number, difficulty: Settings['difficulty']): number {
  const share = Math.min(7, Math.max(1, partySize)) / 7;
  const hp = difficulty === 'hard' ? MUMMY.hp * share : MUMMY.hp * share * share * (difficulty === 'story' ? 0.6 : 1.2);
  return Math.max(12, Math.round(hp));
}

/**
 * The crypt mummy has just woken after a century shut in: its wrappings are dry and brittle and its fists are stiff.
 * On Normal and Story it is softer than the SRD mummy (house rule HR-MUMMY): lower armor and damage reduction and a
 * lighter slam, so weapon hits count and one slam no longer drops a wizard. Hard keeps the SRD numbers. Its attack
 * bonus, despair and fire weakness stay as in the SRD. Seeded runs (tests/mummy.balance.test.ts): the suggested
 * party wins about 9 in 10 at level 3 and nearly always at level 4 on Normal, with a hero or two down on the way.
 */
export const CRYPT_MUMMY: Record<Settings['difficulty'], { ac: number; damageReduction: number; slamBonusDamage: number }> = {
  story: { ac: 16, damageReduction: 2, slamBonusDamage: 4 },
  normal: { ac: 17, damageReduction: 3, slamBonusDamage: 6 },
  hard: { ac: MUMMY.ac, damageReduction: MUMMY.damageReduction ?? 5, slamBonusDamage: MUMMY.attacks[0].dmgMod },
};

/** The Gravewatch Crypt mummy for a party of this size on this difficulty. */
export function cryptMummy(partySize: number, difficulty: Settings['difficulty']): UnitDef {
  const base = monster(MUMMY, 'mummy', 'Mummy', 'M');
  const t = CRYPT_MUMMY[difficulty] ?? CRYPT_MUMMY.normal;
  return {
    ...base,
    hp: mummyHp(partySize, difficulty),
    ac: t.ac,
    flatFootedAc: t.ac,
    damageReduction: t.damageReduction,
    attacks: base.attacks.map((a) => ({ ...a, dmgMod: t.slamBonusDamage })),
  };
}

/** The foes of a field battle. The mummy waits on the dais of its crypt (src/data/maps.ts GRAVEWATCH_CRYPT). */
export function foesFor(battleId: string, partySize: number, difficulty: Settings['difficulty']): typeof FORD_FOES {
  if (battleId === 'gravewatch_crypt') return [{ def: cryptMummy(partySize, difficulty), pos: CRYPT_MUMMY_SQUARE }];
  // Training: the three beetles on the far side of the shallows.
  if (battleId === 'training') return FORD_FOES.filter((f) => f.def.race === FIRE_BEETLE.race).map((f, i) => ({ ...f, pos: SHALLOWS_FOE_SQUARES[i] }));
  return FORD_FOES.slice(0, foeCount(partySize, difficulty));
}

/**
 * How many foes come, by difficulty and party size. The prototype's 8 foes were balanced for 7 Haterades;
 * smaller parties face fewer (decision D-012). Story mode takes off 40 percent, Hard adds two.
 */
export function foeCount(partySize: number, difficulty: Settings['difficulty']): number {
  const base = Math.round((FORD_FOES.length * partySize) / 7);
  const n = difficulty === 'story' ? Math.round(base * 0.6) : difficulty === 'hard' ? base + 2 : base;
  return Math.max(1, Math.min(FORD_FOES.length, n));
}

/** The map a field battle is fought on (the duel and the owl roost build their own in src/rpg/arenas.ts). */
export function mapFor(battleId: string): GridMap {
  if (battleId === 'gravewatch_crypt') return GRAVEWATCH_CRYPT;
  if (battleId === 'training') return FORD_SHALLOWS;
  return GRAVEWATCH_FORD;
}

/** Where the party starts on a field battle's map, best first. */
function heroSquaresFor(battleId: string): Pos[] {
  if (battleId === 'gravewatch_crypt') return CRYPT_HERO_SQUARES;
  if (battleId === 'training') return SHALLOWS_HERO_SQUARES;
  return HERO_SQUARES;
}

export function battleSetup(battleId: string, party: Party, difficulty: Settings['difficulty']): Setup[] {
  if (!FIELD_BATTLES[battleId]) throw new Error(`no field battle "${battleId}"`);
  if (battleId === 'market_duel') return duelSetup(party, difficulty);
  if (battleId === 'owl_roost') return owlRoostSetup(party, difficulty);
  // The training fight is practice with a borrowed party: full spells, nothing counted (HR-REST).
  const heroes = partyUnitDefs(party, { practice: battleId === 'training' }).filter((_, i) => party.members[i].hp > 0);
  if (!heroes.length) throw new Error('every hero is down: rest at a camp first');
  const squares = heroSquaresFor(battleId);
  const setup: Setup[] = heroes.slice(0, squares.length).map((def, i) => ({ def, pos: squares[i] }));
  for (const f of foesFor(battleId, party.members.length, difficulty)) setup.push(f);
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
  if (battleId === 'market_duel') return startDuel(party, difficulty, seed, opts.mapActions, opts.supports);
  if (battleId === 'owl_roost') return startOwlRoost(party, difficulty, seed, opts.supports);
  return new Battle(mapFor(battleId), withSupports(battleSetup(battleId, party, difficulty), opts.supports), seed);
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
  const xpLine = `Each hero gains ${def.xpEach} XP, fallen heroes too.`;
  if (b instanceof DuelBattle) return [...duelResultLines(b, won), ...(won ? [xpLine] : [])];
  if (battleId === 'training') return [...(won ? [] : def.lostLines ?? []), ...TRAINING_DONE];
  if (battleId === 'owl_roost') return won ? [xpLine, ...OWL_WON] : [...(def.lostLines ?? FORD_LOST)];
  return won
    ? [xpLine, `The party finds ${def.gold} gp ${def.foundWhere ?? 'on the riverbank'}.`]
    : [...(def.lostLines ?? FORD_LOST)];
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
  const battle = startFieldBattle(battleId, session.state.party, session.state.settings.difficulty, session.battleSeed(), {
    mapActions: session.state.story.mapActions.slice(before),
    supports: supportTable(session.state.party, session.state),
  });
  // Track (D-307): a hero with the feat reads the foes' trail; the battle log and the game log name them. No roll, so
  // the run's dice stay the same. An undo rebuilds the battle from its setup, so the battle log then loses the line.
  const trail = readTrail(session.state.party, battleId, battle.units.filter((u) => u.side !== 'haterades'));
  if (trail) {
    battle.say(trail.line);
    session.logLine(trail.line);
  }
  return battle;
}
