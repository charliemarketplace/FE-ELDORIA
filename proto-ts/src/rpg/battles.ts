/**
 * Field battles: which map, which foes, and where the party stands, for the party the player made.
 * The battle rules and the map come from src/rules and src/data unchanged.
 */
import { FIRE_BEETLE, GHOUL, MUMMY, monster, SCENARIO_UNITS } from '../data/roster';
import {
  CRYPT_HERO_SQUARES, CRYPT_MUMMY_SQUARE, FORD_SHALLOWS, GRAVEWATCH_CRYPT, GRAVEWATCH_FORD, SHALLOWS_FOE_SQUARES, SHALLOWS_HERO_SQUARES,
} from '../data/maps';
import {
  DIRE_RAT, EMBER_EXIT, EMBER_HERO_SQUARES, EMBER_RIFT, EMBER_THOQQUA_SQUARES, FROZEN_EXIT, FROZEN_HALL,
  FROZEN_HERO_SQUARES, FROZEN_MEPHIT_SQUARES, FUNGAL_MIRE, GIANT_CROCODILE, ICE_MEPHIT, MIRE_CROC_1, MIRE_CROC_2, MIRE_EXIT,
  MIRE_HERO_SQUARES, SANDSTORM_COMMANDER, SANDSTORM_CRYPT, SANDSTORM_EXIT, SANDSTORM_GHOUL_SQUARES, SANDSTORM_HERO_SQUARES,
  SANDSTORM_SARCOPHAGI, SANDSTORM_SARCOPHAGUS_ZONE, SANDSTORM_WRONG_GATE, STORM_CAVERN, STORM_ELEMENTAL, STORM_EXIT,
  STORM_HERO_SQUARES, THOQQUA,
} from '../data/depths';
import type { GridMap, Pos } from '../rules/grid';
import { Battle, Setup } from '../rules/battle';
import { DuelBattle, duelResultLines, duelSetup, owlRoostSetup, startDuel, startOwlRoost } from './arenas';
import { partyUnitDefs } from './character';
import { readTrail } from './feats';
import type { Session } from './session';
import type { GameState, Party, Settings } from './types';
import type { UnitDef } from '../rules/units';
import { fire } from '../story/engine';
import { isTrial, TrialBattle, trialResultLines, type TrialRules, trialStartLines } from './trials';
import { FORTRESS_YARD, FORTRESS_KEEP, YARD_MONSTER_GATE, YARD_CELLS, KEEP_CELLS } from '../data/fortress';
import { lootFor } from './loot';
import { fortressFoes, fortressHeroSquares, fortressResultLines, fortressStartLines, isFortress, wherezaDef } from './fortress';
import { banditFoes, banditHeroSquares, isBandits } from './bandits';
import { purseFor } from './purses';
import { isWild, WILD, WILD_BATTLE_IDS, wildFoes, wildHeroSquares } from './wild';
import { ROAD_AMBUSH } from '../data/bandits';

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

const BANDITS_LOST = ['The bandits drive the party off the road. Everyone wakes in the ditch, hurt but alive.', 'Rest at a camp before you try again.'];

const FORD_LOST = ['The party pulls back across the river and wakes on the bank, hurt but alive.', 'Rest at a camp before you try again.'];

export const FIELD_BATTLES: Record<string, FieldBattle> = {
  // ford_cleared is set by the field trigger's on_win (world/maps/gravewatch_approach.yaml, afterBattle).
  gravewatch_ford: { id: 'gravewatch_ford', title: 'Gravewatch Ford', xpEach: 1800, gold: 300 },
  // The bet with Theodogre: the party against him and the Haterades (src/rpg/arenas.ts). The story's duel_won and
  // duel_lost triggers pay or take the bet and set the axe; gold 0 here so the bet is never paid twice. XP only on a win.
  market_duel: { id: 'market_duel', title: 'Market Square fight', xpEach: 1200, gold: 0, storyMap: 'market_duel' },
  // The prototype's second fight (src/scenario.ts 'mummy'), reached in the story through the crypt door after the ford.
  // XP is set by hand like the ford and the duel: a third win takes level-4 heroes most of the way to level 5.
  gravewatch_crypt: {
    id: 'gravewatch_crypt',
    title: 'Gravewatch Crypt',
    xpEach: 1500,
    gold: 400,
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
  // The guild trials in the Sanctioned Depths (src/rpg/trials.ts, D-325): Lyra sends the party down one floor at a
  // time (world/dialogue/lyra.yaml). XP comes from each story map's xp flags, the diary's numbers, paid to the heroes
  // after the fight (src/rpg/aftermath.ts), so xpEach is 0. The guild pays no gold for a trial.
  storm_cavern: { id: 'storm_cavern', title: 'Trial floor 1: Storm Cavern', winHeadline: 'Floor 1 is clear.', xpEach: 0, gold: 0, storyMap: 'storm_cavern' },
  fungal_mire: { id: 'fungal_mire', title: 'Trial floor 2: Fungal Mire', winHeadline: 'Floor 2 is clear.', xpEach: 0, gold: 0, storyMap: 'fungal_mire' },
  frozen_hall: {
    id: 'frozen_hall', title: 'Trial floor 3: Frozen Hall', winHeadline: 'Floor 3 is clear.', xpEach: 0, gold: 0, storyMap: 'frozen_hall',
    foeGroups: { all_mephits: ['mephit1', 'mephit2', 'mephit3', 'mephit4', 'mephit5', 'mephit6', 'mephit7', 'mephit8'] },
  },
  ember_rift: { id: 'ember_rift', title: 'Trial floor 4: Ember Rift', winHeadline: 'Floor 4 is clear.', xpEach: 0, gold: 0, storyMap: 'ember_rift' },
  sandstorm_crypt: {
    id: 'sandstorm_crypt', title: 'Trial floor 5: Sandstorm Crypt', winHeadline: 'Floor 5 is clear.', xpEach: 0, gold: 0, storyMap: 'sandstorm_crypt',
    zones: { true_exit: SANDSTORM_EXIT, wrong_gate: SANDSTORM_WRONG_GATE, sarcophagus: SANDSTORM_SARCOPHAGUS_ZONE },
  },
  // Act 2, The Stolen Fortress (src/rpg/fortress.ts, D-340): the yard, then the inner keep. Started from the gate, the
  // supply door and the keep doors on world/maps/fortress_road.yaml. XP by hand like the crypt: the pair takes a
  // level-5 party most of the way to level 6. The chief's money is paid by the goblin_chief choice, not here.
  fortress_yard: {
    id: 'fortress_yard', title: 'Fortress Yard', winHeadline: 'The yard is taken.', xpEach: 1500, gold: 600, storyMap: 'fortress_yard',
    foundWhere: 'in the goblins\' bedding', zones: { monster_gate: YARD_MONSTER_GATE, outer_cells: YARD_CELLS },
  },
  fortress_keep: {
    id: 'fortress_keep', title: 'Inner Keep', winHeadline: 'The inner keep is taken.', xpEach: 2000, gold: 800, storyMap: 'fortress_keep',
    zones: { inner_cells: KEEP_CELLS },
  },
  // Road bandits (src/rpg/bandits.ts, D-345): started from each band's dialogue on the field. XP by hand, about the
  // SRD award for the band's EL at the party level it opens at (rank E, D, C); the gold is the band's purse.
  bandits_north_road: {
    id: 'bandits_north_road', title: 'Bandits on the North Road', winHeadline: 'The road is clear.', xpEach: 400, gold: 0,
    storyMap: 'bandits_north_road', lostLines: BANDITS_LOST,
  },
  bandits_approach: {
    id: 'bandits_approach', title: 'Bandits at Gravewatch', winHeadline: 'The road is clear.', xpEach: 600, gold: 0,
    storyMap: 'bandits_approach', lostLines: BANDITS_LOST,
  },
  bandits_fortress_road: {
    id: 'bandits_fortress_road', title: 'Bandits by the Old Fortress', winHeadline: 'The road is clear.', xpEach: 900, gold: 0,
    storyMap: 'bandits_fortress_road', lostLines: BANDITS_LOST,
  },
};

// Roaming foe groups on the field (src/rpg/wild.ts, D-355): one fight per group, on the road ambush map.
const WILD_LOST = ['The party falls back and wakes at a safe distance, hurt but alive.', 'Rest at a camp before you try again.'];
for (const id of WILD_BATTLE_IDS) {
  FIELD_BATTLES[id] = { id, title: WILD[id].title, winHeadline: 'The way is clear.', xpEach: WILD[id].xpEach, gold: 0, lostLines: WILD_LOST };
}

/** Result window lines after the training fight. */
const TRAINING_DONE = ['Your heroes watched every move from the bank.', 'Next, each of your heroes picks a class.'];

/** Result window lines after a won fight at the owl roost, after the XP line. */
const OWL_WON = ['The hen falls from her nest. One egg is yours to take to Hesper, but her bonus is lost.'];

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

/**
 * How many of a trial floor's foes come: `base` is the count for seven heroes, scaled by party size like the ford
 * (D-012). Story takes off 40 percent, Hard adds `hardExtra`. Always 1 to `max`.
 */
export function trialCount(base: number, partySize: number, difficulty: Settings['difficulty'], max: number, hardExtra = 1): number {
  const n0 = Math.round((base * Math.min(7, Math.max(1, partySize))) / 7);
  const n = difficulty === 'story' ? Math.round(n0 * 0.6) : difficulty === 'hard' ? n0 + hardExtra : n0;
  return Math.max(1, Math.min(max, n));
}

/**
 * The giant crocodiles of trial floor 2. Trappers carry them down in carts and keep them hungry (the Ledger, floor 1),
 * so on Normal and Story they are weaker than the SRD crocodile: fewer hit points and a lighter bite. Hard keeps the
 * SRD numbers (59 hit points, bite +11, 2d8+12). Decision D-325.
 */
export const TRIAL_CROCODILE: Record<Settings['difficulty'], { hp: number; bite: number; dmg: number }> = {
  story: { hp: 28, bite: 6, dmg: 3 },
  normal: { hp: 36, bite: 8, dmg: 5 },
  hard: { hp: GIANT_CROCODILE.hp, bite: GIANT_CROCODILE.attacks[0].bonus, dmg: GIANT_CROCODILE.attacks[0].dmgMod },
};

function trialCrocodile(id: string, short: string, difficulty: Settings['difficulty']): UnitDef {
  const t = TRIAL_CROCODILE[difficulty] ?? TRIAL_CROCODILE.normal;
  const base = monster(GIANT_CROCODILE, id, 'Giant Crocodile', short);
  return { ...base, hp: t.hp, attacks: base.attacks.map((a) => ({ ...a, bonus: t.bite, dmgMod: t.dmg })) };
}

/**
 * The foes of a trial floor (src/data/depths.ts). `mapActions` are the story map actions its battle_start queued:
 * with enemy_full_info (the Arcane Eye broadcast) the floor 5 commander and its battalion know where the party
 * stands, so they come at once instead of holding their ground.
 */
export function trialFoes(battleId: string, partySize: number, difficulty: Settings['difficulty'], mapActions: readonly string[] = []): typeof FORD_FOES {
  const many = (base: typeof GHOUL, prefix: string, name: string, short: string, squares: Pos[], n: number, extra: Partial<UnitDef> = {}) =>
    squares.slice(0, n).map((pos, i) => ({ def: { ...monster(base, `${prefix}${i + 1}`, name, `${short}${i + 1}`), ...extra }, pos }));
  if (battleId === 'storm_cavern') {
    // The second elemental holds back, as the diary's "then 1 more": it joins when a hero comes near or it is hurt.
    const elementals = partySize >= 4 && difficulty !== 'story' ? 2 : 1;
    const storms = many(STORM_ELEMENTAL, 'storm', 'Storm Elemental', 'E', [{ x: 14, y: 6 }, { x: 16, y: 3 }], elementals);
    if (storms[1]) storms[1].def.guardsWithin = 4;
    const rats = many(DIRE_RAT, 'rat', 'Dire Rat', 'R', [{ x: 12, y: 9 }, { x: 12, y: 4 }, { x: 11, y: 11 }, { x: 13, y: 2 }, { x: 15, y: 10 }], trialCount(4, partySize, difficulty, 5));
    return [...storms, ...rats];
  }
  if (battleId === 'fungal_mire') {
    // The second crocodile lies still in the west pit until a hero comes within 3 squares or hurts it.
    return [
      { def: trialCrocodile('croc_1', 'C1', difficulty), pos: MIRE_CROC_1 },
      { def: { ...trialCrocodile('croc_2', 'C2', difficulty), guardsWithin: 3 }, pos: MIRE_CROC_2 },
    ];
  }
  if (battleId === 'frozen_hall') {
    // The standoff: the mephits hold their places until a hero comes within 3 squares (story map action mephits_hold_position).
    return many(ICE_MEPHIT, 'mephit', 'Ice Mephit', 'M', FROZEN_MEPHIT_SQUARES, trialCount(7, partySize, difficulty, 8, 2), { guardsWithin: 3 });
  }
  if (battleId === 'ember_rift') return many(THOQQUA, 'thoqqua', 'Thoqqua', 'Q', EMBER_THOQQUA_SQUARES, trialCount(6, partySize, difficulty, 6, 2));
  if (battleId === 'sandstorm_crypt') {
    const watching = mapActions.includes('enemy_full_info');
    const hp = mummyHp(partySize, difficulty);
    const commander = { ...cryptMummy(partySize, difficulty), id: 'mummy_commander', name: 'Mummy Commander', short: 'MC', label: 'Mummy Commander, CR 5', hp: Math.round(hp * 1.25), guardsWithin: watching ? undefined : 6 };
    const sleepers = SANDSTORM_SARCOPHAGI.slice(0, difficulty === 'story' || (partySize < 6 && difficulty !== 'hard') ? 1 : 2)
      // They sleep in their sarcophagi by the True Exit: a hero who comes within 2 squares wakes them.
      .map((pos, i) => ({ def: { ...cryptMummy(partySize, difficulty), id: `mummy${i + 1}`, short: `M${i + 1}`, hp: Math.max(12, Math.round(hp * 0.75)), guardsWithin: 2 }, pos }));
    const ghouls = many(GHOUL, 'ghoul', 'Ghoul', 'G', SANDSTORM_GHOUL_SQUARES, trialCount(8, partySize, difficulty, 9, 2), watching ? {} : { guardsWithin: 3 });
    return [{ def: commander, pos: SANDSTORM_COMMANDER }, ...sleepers, ...ghouls];
  }
  return [];
}

/** How a trial floor is won besides felling every foe (src/rpg/trials.ts). */
export function trialRules(battleId: string): TrialRules {
  if (battleId === 'storm_cavern') return { exits: STORM_EXIT };
  if (battleId === 'fungal_mire') return { exits: MIRE_EXIT, exitAfter: ['croc_1'] };
  if (battleId === 'frozen_hall') return { exits: FROZEN_EXIT };
  if (battleId === 'ember_rift') return { exits: EMBER_EXIT };
  return { exits: SANDSTORM_EXIT, winWhenDown: ['mummy_commander'] };
}

/** The foes of a field battle. The mummy waits on the dais of its crypt (src/data/maps.ts GRAVEWATCH_CRYPT). */
export function foesFor(battleId: string, partySize: number, difficulty: Settings['difficulty'], mapActions: readonly string[] = []): typeof FORD_FOES {
  if (isTrial(battleId)) return trialFoes(battleId, partySize, difficulty, mapActions);
  if (isFortress(battleId)) return fortressFoes(battleId, partySize, difficulty, mapActions);
  if (isBandits(battleId)) return banditFoes(battleId, partySize, difficulty);
  if (isWild(battleId)) return wildFoes(battleId, partySize, difficulty);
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

/** The map of each trial floor (src/data/depths.ts). */
const TRIAL_MAPS: Record<string, GridMap> = {
  storm_cavern: STORM_CAVERN, fungal_mire: FUNGAL_MIRE, frozen_hall: FROZEN_HALL, ember_rift: EMBER_RIFT, sandstorm_crypt: SANDSTORM_CRYPT,
};

/** The map a field battle is fought on (the duel and the owl roost build their own in src/rpg/arenas.ts). */
export function mapFor(battleId: string): GridMap {
  if (battleId === 'gravewatch_crypt') return GRAVEWATCH_CRYPT;
  if (battleId === 'fortress_yard') return FORTRESS_YARD;
  if (battleId === 'fortress_keep') return FORTRESS_KEEP;
  if (isBandits(battleId) || isWild(battleId)) return ROAD_AMBUSH;
  const floor = TRIAL_MAPS[battleId];
  if (floor) return floor;
  if (battleId === 'training') return FORD_SHALLOWS;
  return GRAVEWATCH_FORD;
}

/** Where the party starts on a field battle's map, best first. */
function heroSquaresFor(battleId: string, mapActions: readonly string[] = []): Pos[] {
  if (isFortress(battleId)) return fortressHeroSquares(battleId, mapActions);
  if (isBandits(battleId)) return banditHeroSquares();
  if (isWild(battleId)) return wildHeroSquares();
  if (battleId === 'gravewatch_crypt') return CRYPT_HERO_SQUARES;
  if (battleId === 'storm_cavern') return STORM_HERO_SQUARES;
  if (battleId === 'fungal_mire') return MIRE_HERO_SQUARES;
  if (battleId === 'frozen_hall') return FROZEN_HERO_SQUARES;
  if (battleId === 'ember_rift') return EMBER_HERO_SQUARES;
  if (battleId === 'sandstorm_crypt') return SANDSTORM_HERO_SQUARES;
  if (battleId === 'training') return SHALLOWS_HERO_SQUARES;
  return HERO_SQUARES;
}

export function battleSetup(battleId: string, party: Party, difficulty: Settings['difficulty'], mapActions: readonly string[] = []): Setup[] {
  if (!FIELD_BATTLES[battleId]) throw new Error(`no field battle "${battleId}"`);
  if (battleId === 'market_duel') return duelSetup(party, difficulty);
  if (battleId === 'owl_roost') return owlRoostSetup(party, difficulty);
  // The training fight is practice with a borrowed party: full spells, nothing counted (HR-REST).
  const heroes = partyUnitDefs(party, { practice: battleId === 'training' }).filter((_, i) => party.members[i].hp > 0);
  if (!heroes.length) throw new Error('every hero is down: rest at a camp first');
  const squares = heroSquaresFor(battleId, mapActions);
  // A guest (Whereza in the fortress) takes the first square after the heroes.
  const guests = isFortress(battleId) && mapActions.includes('whereza_joins') ? [wherezaDef()] : [];
  const setup: Setup[] = [...heroes, ...guests].slice(0, squares.length).map((def, i) => ({ def, pos: squares[i] }));
  // Foes that carry loot leave a bag on their body when they fall (D-354).
  for (const f of foesFor(battleId, party.members.length, difficulty, mapActions)) setup.push({ ...f, purse: purseFor(battleId, f.def) });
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
  if (battleId === 'owl_roost') return startOwlRoost(party, difficulty, seed);
  if (isTrial(battleId)) {
    const b = new TrialBattle(mapFor(battleId), battleSetup(battleId, party, difficulty, opts.mapActions), seed, trialRules(battleId));
    for (const line of trialStartLines(battleId, opts.mapActions)) b.say(line);
    return b;
  }
  if (isFortress(battleId)) {
    const b = new Battle(mapFor(battleId), battleSetup(battleId, party, difficulty, opts.mapActions), seed, lootFor(battleId));
    for (const line of fortressStartLines(battleId, opts.mapActions)) b.say(line);
    return b;
  }
  return new Battle(mapFor(battleId), battleSetup(battleId, party, difficulty), seed, lootFor(battleId));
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
  // A trial's XP comes from its story map and is paid in src/rpg/aftermath.ts, which adds that line.
  if (isTrial(battleId)) return trialResultLines(battleId, b, won);
  if (b instanceof DuelBattle) return [...duelResultLines(b, won), ...(won ? [xpLine] : [])];
  if (battleId === 'training') return [...(won ? [] : def.lostLines ?? []), ...TRAINING_DONE];
  if (battleId === 'owl_roost') return won ? [xpLine, ...OWL_WON] : [...(def.lostLines ?? FORD_LOST)];
  if (isFortress(battleId)) {
    const found = def.gold ? [`The party finds ${def.gold} gp ${def.foundWhere}.`] : [];
    return won ? [xpLine, ...found, ...fortressResultLines(battleId, true)] : fortressResultLines(battleId, false);
  }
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
