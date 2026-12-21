/**
 * Story data types. Writers edit the YAML files in proto-ts/story/;
 * this file says what shape the loader expects. See proto-ts/story/README.md.
 */

export type Value = boolean | number | string;

export type QuestStatus = 'hidden' | 'available' | 'active' | 'done' | 'failed';
export const QUEST_STATUSES: QuestStatus[] = ['hidden', 'available', 'active', 'done', 'failed'];

/** A test on the story state. Combine with all / any / none. */
export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { none: Condition[] }
  | FlagTest
  | { quest: string; is: QuestStatus }
  | { party_has: string };

export interface FlagTest {
  flag: string;
  is?: Value;
  not?: Value;
  gte?: number;
  lte?: number;
  in?: Value[];
}

/** One change to the story state. Each effect object has exactly one key. */
export type Effect =
  | { set: Record<string, Value> }
  | { add: Record<string, number> }
  | { quest: Record<string, QuestStatus> }
  | { cutscene: string }
  | { offer: string }
  | { battle: string }
  | { map: string }
  | { check: SkillCheck };

export interface SkillCheck {
  skill: string;
  dc: number;
  on_success: Effect[];
  on_fail: Effect[];
}

export interface FlagDef {
  type: 'bool' | 'int' | 'enum';
  default: Value;
  values?: string[];
  about: string;
}

export interface FlagsFile {
  flags: Record<string, FlagDef>;
}

export interface ChoiceOption {
  id: string;
  text: string;
  /** Option shows only when this holds. */
  when?: Condition;
  effects: Effect[];
  short_term: string;
  long_term: string;
}

export interface Choice {
  id: string;
  title: string;
  source: string;
  /** The choice is offered only when this holds. */
  when?: Condition;
  prompt: string;
  /** Other prompts for other states, for example the party mode. The first whose `when` holds replaces `prompt`. */
  prompts?: Array<{ when: Condition; text: string }>;
  options: ChoiceOption[];
}

export interface ChoicesFile {
  choices: Choice[];
}

/** One step of a quest, in plain words. The journal shows the last goal in the list whose `when` holds. */
export interface QuestGoal {
  id: string;
  /** Leave out for the first goal, so the quest always has one. */
  when?: Condition;
  text: string;
}

export interface Quest {
  id: string;
  title: string;
  source: string;
  /** The main story. It is never hidden: it is active from a new game on, and the journal shows it first. */
  main?: boolean;
  /** Steps in story order. The current goal is the last one whose `when` holds. */
  goals?: QuestGoal[];
  /** A hidden quest becomes available when this holds. */
  unlock_when?: Condition;
  summary: string;
  /** Plain-language notes on how the flags change the quest. */
  branches?: string[];
  /** Effects when the quest status becomes done. */
  on_done?: Effect[];
  /** Effects when the quest status becomes failed. */
  on_fail?: Effect[];
  /**
   * The quest's content is not in this build yet. Its unlock rules still run (they are the design for later),
   * but the journal never offers it: while it is only available it stays out of the journal, and when a
   * choice makes it active anyway, the journal files it under "Promises", not as active.
   */
  later?: boolean;
}

export interface QuestsFile {
  quests: Quest[];
}

/** A square on the field map: [x, y]. */
export type Square = [number, number];
export type Facing = 'up' | 'down' | 'left' | 'right';

/**
 * Cutscene lines. stage, say, do and choice play in every cutscene. The staging lines (move, face, camera, wait,
 * emote, flash) play only in a staged cutscene on the field (src/ui/stagedCutscene.ts); the box skips them.
 */
export type CutsceneLine =
  | { stage: string; when?: Condition }
  | { say: { who: string; text: string }; when?: Condition }
  | { do: Effect[]; when?: Condition }
  | { choice: string; when?: Condition }
  /** Walk to a square (the shortest path round walls) or along listed squares. wait: false starts the next line at once. */
  | { move: { who: string; to?: Square; path?: Square[]; wait?: boolean }; when?: Condition }
  /** Turn toward a way (up, down, left, right) or toward another actor. */
  | { face: { who: string; to: string }; when?: Condition }
  /** Pan the camera to an actor or a square; ms is how long the pan takes (default 600). */
  | { camera: { to: string | Square; ms?: number }; when?: Condition }
  /** Pause, in milliseconds. */
  | { wait: number; when?: Condition }
  /** A small bubble over a head with a mark: "!", "?", "...", "♪" or "♥". */
  | { emote: { who: string; icon: string }; when?: Condition }
  /** The screen flashes this colour (a spell, a blow). */
  | { flash: string; when?: Condition };

export const STAGING_KINDS = ['move', 'face', 'camera', 'wait', 'emote', 'flash'] as const;

export interface Cutscene {
  id: string;
  title: string;
  source: string;
  location: string;
  /** Plays only when this holds. */
  when?: Condition;
  /** NPC ids. Party slots (party.lead, party.scout ...) need no entry. */
  cast: string[];
  /**
   * Play on the field map with the characters: speech over their heads, scripted walks and camera moves.
   * Plays as the box when the party is on another map or the field is not showing.
   */
  staged?: boolean;
  /** The field map a staged cutscene plays on (world/maps). */
  map?: string;
  /** Cast members who are not standing on the map at the time: where they appear for the scene. */
  enter?: Array<{ who: string; at: Square; facing?: Facing }>;
  lines: CutsceneLine[];
}

export type TriggerEvent =
  | 'battle_start'
  | 'round_start'
  | 'unit_enters_zone'
  | 'foe_defeated'
  | 'battle_won'
  | 'battle_lost';

export interface MapTrigger {
  id: string;
  on: TriggerEvent;
  /** For round_start: the round number. Leave out for every round. */
  round?: number;
  /** For unit_enters_zone and foe_defeated: the zone or foe id. */
  target?: string;
  when?: Condition;
  /** Fire only once per battle. */
  once?: boolean;
  do: Effect[];
}

export interface MapFeature {
  id: string;
  terrain: string;
  behaviour: string;
  /** True when the rule is a house rule, not SRD. */
  homebrew?: boolean;
}

export interface StoryMap {
  id: string;
  title: string;
  source: string;
  art_ref: string;
  size: [number, number];
  weather: string;
  features: MapFeature[];
  foes: { id: string; count: string; notes?: string }[];
  objectives: { win: string[]; bonus?: string[] };
  triggers: MapTrigger[];
}

/** Map actions the battle layer knows. The validator rejects any other. */
export const MAP_ACTIONS = [
  'reveal_exit',
  'show_next_arc',
  'bounty_closed',
  'cure_paralysis_party',
  'enemy_full_info',
  'show_enemy_intent',
  'remove_forge_cart',
  'saldana_ends_duel',
  'mephits_hold_position',
  'wake_mummy',
  'spawn_ghoul_battalion',
  'end_trial_early',
  // Act 2, the old fortress (src/rpg/fortress.ts, D-340).
  'enter_by_supply_door',
  'keep_alerted',
  'whereza_joins',
  'throw_scry_tag',
] as const;

export interface StoryState {
  flags: Record<string, Value>;
  quests: Record<string, QuestStatus>;
  /** Tags the custom party has, for example language:gnollish or skill:appraise. */
  party: string[];
  /** Skill bonus per skill name, used by checks. */
  skills: Record<string, number>;
  /** Cutscenes queued to play, in order. */
  cutscenes: string[];
  /** Choices queued to show the player, in order. */
  offers: string[];
  /** Battles queued to start, in order. */
  battles: string[];
  /** Map actions sent to the battle layer, in order. */
  mapActions: string[];
  /**
   * How many entries of `cutscenes` and `offers` the player has seen (src/story/queue.ts). The entries after these
   * marks wait to show. Absent in saves made before 2026-12-15: repair marks every old entry seen (D-310).
   */
  shown?: { cutscenes: number; offers: number };
  /**
   * Every choice the player made, oldest first: the choice id and the option id (the Journal's Choices made tab).
   * Absent in saves made before 2026-12-15: repair rebuilds it from the log's "Choice:" lines (D-313).
   */
  made?: ChoiceMade[];
}

/** One choice the player made. */
export interface ChoiceMade {
  choice: string;
  option: string;
}

export interface Story {
  flags: FlagsFile['flags'];
  choices: Choice[];
  quests: Quest[];
  cutscenes: Cutscene[];
  maps: StoryMap[];
}
