import type { FavoredKind } from '../rules/units';
/**
 * Shared RPG-layer contracts. Every module in src/rpg, src/world and src/ui codes against these.
 * Pure data: no DOM, no Phaser. Change a field here only with a decision-log entry (docs/decisions.md).
 */
import type { StoryState } from '../story/types';

export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export const ABILITIES: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export type Abilities = Record<Ability, number>;

export type RaceId = 'human' | 'dwarf' | 'elf' | 'gnome' | 'halfElf' | 'halfOrc' | 'halfling';
export type ClassId = 'fighter' | 'barbarian' | 'rogue' | 'ranger' | 'cleric' | 'wizard' | 'sorcerer' | 'bard' | 'paladin';

/** Story party slots (story/README.md "Speakers"): the game fills each from the party. */
export type PartyRole = 'lead' | 'scout' | 'caster' | 'healer';

export interface Look {
  /** CSS colour of the token. */
  color: string;
  shape: 'circle' | 'diamond' | 'square' | 'hex';
  /** Art slug for premade heroes (public/art/<art>-portrait.png). */
  art?: string;
  /** Pixel figure id (src/rpg/sprites.ts) for heroes made from the twelve figures. Older custom heroes have none and show shapes. */
  sprite?: string;
}

export interface Equipment {
  weapon?: string;
  ranged?: string;
  armor?: string;
  shield?: string;
}

export interface Character {
  id: string;
  name: string;
  race: RaceId;
  cls: ClassId;
  level: number;
  xp: number;
  /** Ability scores BEFORE racial modifiers (what point buy spent). */
  base: Abilities;
  /** How the scores were made. */
  method: 'pointBuy' | 'rolled' | 'premade';
  /** Skill ranks by SRD skill name in camelCase (spot, hide, diplomacy ...). */
  ranks: Record<string, number>;
  feats: string[];
  equipment: Equipment;
  role?: PartyRole;
  look: Look;
  /** Current hit points out of battle. Max comes from derive(). */
  hp: number;
  /** Times this hero used the respec shrine. */
  respecs: number;
  /** Premade heroes keep their exported stat block id (src/data/roster.ts HATERADES ids). */
  premadeId?: string;
  /** Ability increases taken at levels 4 and 8, in order (already added into base). Older saves lack it. */
  increases?: Ability[];
  /** The spell picker (D-286): starred spells, the book's tab, filters and sort, spells cast lately. Older saves lack it. */
  spellPicker?: SpellPrefs;
  /**
   * Ranger favored enemies the player chose (D-324), oldest first. SRD: a choice is for good. A slot the player has not
   * chosen yet uses the game's pick (favoredEnemies in character.ts). Older saves and other classes lack it.
   */
  favoredEnemies?: FavoredKind[];
  /**
   * Spell uses spent since the last rest (HR-REST), by spell id, or scroll:<id> for a premade hero's own scroll
   * (Ilsabet's Melf's Acid Arrow), or ability:<id> for rage, smite evil, turn undead, bardic music and lay on hands (abilityKey,
   * D-297, D-298, D-322, D-323; lay on hands counts hit points). Absent in older saves, and after a rest: absent means every spell is ready.
   */
  spentSpells?: Record<string, number>;
  /**
   * Rune work (D-346, src/rpg/runes.ts): runes the hero paid for on the weapon in its melee or ranged slot. A record
   * holds the base item id it was worked on; it applies while that item is in the slot. Older saves lack it.
   */
  runes?: Partial<Record<'weapon' | 'ranged', WeaponRunes>>;
}

/** Rune work on one of a hero's weapons (D-346). */
export interface WeaponRunes {
  /** The base weapon item id the runes are on. */
  item: string;
  /** Enhancement bonus, 1 to 3: added to attack and damage rolls. */
  plus: number;
  /** Effect runes, each worth +1 of the total bonus (SRD weapon special abilities). */
  effects: RuneId[];
  /** The creature kind of a bane rune. */
  bane?: FavoredKind;
  /** The name the player gave the weapon, up to 20 characters. */
  name?: string;
}

/** Effect runes the rune service works (SRD +1 weapon special abilities). */
export type RuneId = 'flaming' | 'frost' | 'shock' | 'keen' | 'bane';

/** How the spellbook sorts (D-286). */
export type SpellSort = 'damage' | 'level' | 'recent' | 'name';

/**
 * One caster's spell picker (D-286). stars absent: the game's starter set (hollow stars); present: the player's own
 * ring in their order, at most 8. tab: 'star', 'all' or a spell level. schools: the book's school filter.
 */
export interface SpellPrefs {
  /** Starred action keys (D-286 spells; D-359 every action: game/actionBook.ts). */
  stars?: string[];
  /** 2: the stars cover every kind of action (D-359). Unset: stars saved before, spells only. */
  v?: number;
  tab?: string;
  schools?: string[];
  sort?: SpellSort;
  recent?: string[];
}

/** 'custom': the player made the party and the Haterades are rivals (the default, D-004). 'haterades': the premade party. */
export type PartyMode = 'custom' | 'haterades';

export interface Party {
  mode: PartyMode;
  members: Character[];
  /** Item id -> count, for items not worn. Gold lives in story.flags.gold so story effects and shops share one purse. */
  bag: Record<string, number>;
}

export interface Settings {
  /** Character sheets: the main numbers only, or every part of each number. */
  uiMode: 'simple' | 'informative';
  /** Fight menu (D-257): Simple shows the action and its headline numbers; Expanded adds the rare choices and every modifier. */
  fightView: 'simple' | 'expanded';
  /** Kept for old saves; it never changed the screen. The pad layout is `controls`. */
  screen: 'dual' | 'single';
  /** Field pad layout: auto (split screen on a phone held upright), split screen (DS style), or over the map. */
  controls: 'auto' | 'split' | 'over';
  confirmMoves: boolean;
  /** Off by default: moves only warn about attacks of opportunity. */
  avoidAoO: boolean;
  /** 1 = 100%. */
  textScale: number;
  reducedMotion: boolean;
  highContrast: boolean;
  difficulty: 'story' | 'normal' | 'hard';
  tips: boolean;
  /** How fast battle animations play: foe moves, hits and pauses between turns. */
  battleSpeed: BattleSpeed;
  /** Phone battles held upright: buttons and zoom mirrored for the left thumb. */
  leftHand: boolean;
}

export type BattleSpeed = 'normal' | 'fast' | 'instant';

/** A battle animation's length at the chosen speed: fast is 35%, instant is 5%. */
export function animMs(ms: number, speed: BattleSpeed): number {
  if (speed === 'fast') return Math.round(ms * 0.35);
  if (speed === 'instant') return Math.round(ms * 0.05);
  return ms;
}

export const DEFAULT_SETTINGS: Settings = {
  uiMode: 'informative',
  fightView: 'simple',
  screen: 'dual',
  controls: 'auto',
  confirmMoves: true,
  avoidAoO: false,
  textScale: 1,
  reducedMotion: false,
  highContrast: false,
  difficulty: 'normal',
  tips: true,
  battleSpeed: 'normal',
  leftHand: false,
};

export type Facing = 'up' | 'down' | 'left' | 'right';
export interface WorldPos {
  map: string;
  x: number;
  y: number;
  facing: Facing;
}

/** What a recurring NPC remembers about the party. */
export interface NpcMemory {
  /** Times the party talked with this NPC. */
  met: number;
  /** -3 (hostile) .. 3 (devoted). */
  standing: number;
  /** World map id of the last meeting. */
  lastPlace?: string;
  /** Dialogue node ids already seen (for "said once" lines). */
  seen: string[];
}

export interface TutorialState {
  /** 'off' = player said no at the start; 'active' = running; 'done' = finished or skipped. */
  status: 'unasked' | 'off' | 'active' | 'done';
  step: number;
  /** Tip ids already shown once. */
  tipsShown: string[];
  /** Field step to go back to after a battle lesson that started early. */
  resume?: number;
  /** The party has fought at least one battle. */
  fought?: boolean;
}

/** A hero picked on the new-party screen: a figure and a name. The class comes after the training fight. */
export interface Recruit {
  name: string;
  /** Figure id from src/rpg/sprites.ts; the figure sets the race. */
  sprite: string;
}

/**
 * The opening of a new game (src/rpg/prologue.ts). While it lasts, the party is four Haterades for the training fight.
 * 'training': the fight is next (or running). 'classes': the player picks each recruit's class. Gone once the party is made.
 */
export interface Prologue {
  stage: 'training' | 'classes';
  recruits: Recruit[];
}

export interface GameState {
  /** The new-game opening, until the player's heroes have classes. Absent in older saves and after it ends. */
  prologue?: Prologue;
  /** Save schema version. Bump and add an upgrade step in src/rpg/save.ts when this shape changes. */
  version: number;
  /** Master seed for the run; battles and checks derive their seeds from it. */
  seed: number;
  /** Counter so each roll outside battle gets its own seed. */
  rolls: number;
  party: Party;
  story: StoryState;
  world: WorldPos;
  npcs: Record<string, NpcMemory>;
  /** Encyclopedia entry ids the player has unlocked. */
  codex: string[];
  tutorial: TutorialState;
  settings: Settings;
  /** Last 200 lines of out-of-battle log (checks, gold, choices). */
  log: string[];
  playSeconds: number;
  /** Battles won, by map id. */
  victories: Record<string, number>;
  /**
   * The field battle this save was made just before (src/main.ts autosaves as a battle starts).
   * Continue goes straight back into it, so choices made before it are never offered twice.
   * Cleared when the battle ends. Absent in older saves.
   */
  pendingBattle?: string;
  /** The party made camp and has not fought since (src/rpg/rest.ts): one camp between fights. Absent in older saves. */
  campedSinceFight?: true;
  /** The one-time line on how to heal (src/rpg/rest.ts REST_HINT) has been shown. */
  restHintShown?: true;
  /** Story XP (story flag xp) already given to the heroes. src/rpg/aftermath.ts pays the rest after each battle (D-325). */
  storyXpPaid?: number;
}

export const SAVE_VERSION = 1;

export interface SaveMeta {
  slot: string;
  savedAt: string;
  version: number;
  place: string;
  partyNames: string[];
  level: number;
  gold: number;
  playSeconds: number;
}
