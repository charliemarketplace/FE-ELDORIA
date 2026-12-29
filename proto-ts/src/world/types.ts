/**
 * Field (walkable world) data types. Writers edit the YAML files in proto-ts/world/;
 * this file says what shape the loader expects. Field data is separate from story/ (decision D-002).
 */
import type { Facing, Look } from '../rpg/types';
import type { Condition, Effect, FlagDef, Value } from '../story/types';
import { WILD_BATTLE_IDS } from '../rpg/wildIds';

export type Terrain = 'grass' | 'road' | 'floor' | 'wall' | 'water' | 'tree' | 'building' | 'door' | 'bridge' | 'shrub';
export const TERRAINS: Terrain[] = ['grass', 'road', 'floor', 'wall', 'water', 'tree', 'building', 'door', 'bridge', 'shrub'];
/** Terrain the party can walk on. Everything else blocks. */
export const WALKABLE: ReadonlySet<Terrain> = new Set<Terrain>(['grass', 'road', 'floor', 'door', 'bridge']);

/** The legend every map uses unless it gives its own `legend` (its keys win). */
export const DEFAULT_LEGEND: Record<string, Terrain> = {
  '.': 'grass',
  '=': 'road',
  ',': 'floor',
  '#': 'wall',
  '~': 'water',
  T: 'tree',
  H: 'building',
  D: 'door',
  B: 'bridge',
  s: 'shrub',
};

export interface Pos {
  x: number;
  y: number;
}

export interface Spawn extends Pos {
  id: string;
  facing: Facing;
}

/** Stepping on this square moves the party to `spawn` on map `to`. */
export interface Exit extends Pos {
  id: string;
  to: string;
  spawn: string;
}

export interface NpcPlacement extends Pos {
  /** Unique on its map. */
  id: string;
  /** Registry id in world/npcs.yaml. Memory is kept per registry id, so it follows the NPC across maps. */
  npc: string;
  facing?: Facing;
  /** The NPC stands here only while this holds. */
  when?: Condition;
  /** Walks up to this many squares from home. */
  wander?: number;
  /** Dialogue tree id; the NPC id when left out. */
  dialogue?: string;
  /**
   * An ambush (D-355): the NPC's talk starts by itself when the party comes onto the map while the NPC is there, so a
   * bandit band steps out and demands its toll the first time the party enters its area.
   */
  ambush?: boolean;
}

/** arena: the Tutorial Arena's gate (src/rpg/tutorialArena.ts); using it opens the arena, as the menu's Arena tile does. */
export type ObjectKind = 'sign' | 'chest' | 'shrine' | 'shop' | 'camp' | 'inn' | 'arena';
export const OBJECT_KINDS: ObjectKind[] = ['sign', 'chest', 'shrine', 'shop', 'camp', 'inn', 'arena'];

export interface Loot {
  gold?: number;
  items?: Record<string, number>;
}

/** A thing on the map. Objects block walking; the party uses them from the next square. */
export interface FieldObject extends Pos {
  id: string;
  kind: ObjectKind;
  name: string;
  when?: Condition;
  /** sign: the words on it. */
  text?: string;
  /** chest: the bool flag that marks it opened. */
  flag?: string;
  /** chest: what is inside. */
  loot?: Loot;
  /** shrine: the respec view id. shop: the shop id. */
  ref?: string;
  /** Show the name over the object on the field (landmarks such as the Stillwater Font). */
  label?: boolean;
}

/** Stepping on this square starts a battle while `when` holds. */
export interface BattleTrigger extends Pos {
  id: string;
  battle: string;
  when?: Condition;
  /** Fires only until the party has won this battle once (GameState.victories). */
  once?: boolean;
  /** Story effects after a win (afterBattle). */
  on_win?: Effect[];
  /**
   * A roaming foe group (D-355): the fight starts when the leader steps from farther away to within this many squares
   * (counting diagonals as one) of the trigger square, not only onto it. Use with `foe` and `once`.
   */
  near?: number;
  /** A roaming foe group: the pixel figure (src/rpg/castSprites.ts) drawn on the trigger square while it is there. */
  foe?: string;
  /** A roaming foe group: its name over the figure ("Wolves"). */
  name?: string;
}

export interface WorldMap {
  id: string;
  title: string;
  legend?: Record<string, Terrain>;
  /** One string per row, one character per square. */
  tiles: string[];
  spawns: Spawn[];
  exits: Exit[];
  npcs: NpcPlacement[];
  objects: FieldObject[];
  triggers: BattleTrigger[];
}

export interface NpcDef {
  id: string;
  name: string;
  look: Look;
  /** Field map id where the NPC usually is. */
  home: string;
  bio: string;
  /** Encyclopedia entry id (person.<slug>). */
  codex: string;
}

/** A test on what the NPC remembers. met and lastPlace are as they were when the talk started. */
export interface MemoryTest {
  memory: 'met' | 'standing' | 'lastPlace';
  is?: Value;
  not?: Value;
  gte?: number;
  lte?: number;
  in?: Value[];
}

export type DialogueCondition =
  | { all: DialogueCondition[] }
  | { any: DialogueCondition[] }
  | { none: DialogueCondition[] }
  | MemoryTest
  /** A node (or node.option) of this tree was seen in an earlier talk. */
  | { seen: string }
  /** The talk happens on this field map. */
  | { here: string }
  | Condition;

export type DialogueLine = string | { text: string; when?: DialogueCondition; once?: boolean };

/** Views to open when the talk ends. */
export interface Opens {
  shop?: string;
  respec?: string;
}

export interface DialogueOption {
  /** Needed for once options. */
  id?: string;
  text: string;
  when?: DialogueCondition;
  goto?: string;
  end?: boolean;
  effects?: Effect[];
  /** Change in the NPC's standing (clamped to -3..3). */
  standing?: number;
  opens?: Opens;
  /** The option goes away after it is picked once. */
  once?: boolean;
}

/** What happens after a story-choice option is picked in a node with `choice`. */
export interface ChoiceFollow {
  goto?: string;
  end?: boolean;
  standing?: number;
  effects?: Effect[];
  opens?: Opens;
}

export interface DialogueNode {
  id: string;
  /** Root nodes are where a talk can start; the first root whose `when` holds is used. */
  root?: boolean;
  when?: DialogueCondition;
  /** A root that is used only if this node was never seen. */
  once?: boolean;
  lines: DialogueLine[];
  /** A story choice id (story/choices.yaml). Its options show here while it is on offer. */
  choice?: string;
  /** Per choice option id (or `_` for any other): what follows. Default: the talk ends. */
  after?: Record<string, ChoiceFollow>;
  /** Plain options, shown after the choice options. */
  options?: DialogueOption[];
}

export interface DialogueTree {
  id: string;
  /** Speaker: registry id. */
  npc: string;
  nodes: DialogueNode[];
}

/** A point on the region map: one field map (`id` is its map id). See world/region.yaml. */
export interface RegionPoint {
  id: string;
  /** Shown on the region map; the field map's title when left out. */
  name?: string;
  kind: 'town' | 'site' | 'fork' | 'wild';
  x: number;
  y: number;
  /** Where fast travel puts the party on the field map. */
  spawn: string;
}

export interface RegionRoad {
  a: string;
  b: string;
  /** Extra spots the road bends through, from a to b. */
  via?: Array<[number, number]>;
  label?: string;
}

export interface RegionFeature {
  kind: 'river' | 'stream' | 'forest' | 'hills' | 'marsh' | 'town';
  /** river, stream: the line it follows. */
  points?: Array<[number, number]>;
  x?: number;
  y?: number;
  r?: number;
}

/** The region map over the field maps (world/region.yaml, D-351). */
export interface Region {
  w: number;
  h: number;
  points: RegionPoint[];
  roads: RegionRoad[];
  features: RegionFeature[];
}
export const REGION_KINDS: RegionPoint['kind'][] = ['town', 'site', 'fork', 'wild'];

export interface World {
  maps: Record<string, WorldMap>;
  /** The region map. Empty points when world/region.yaml is missing (a test world). */
  region: Region;
  npcs: Record<string, NpcDef>;
  dialogues: Record<string, DialogueTree>;
  /** Field-only story flags (world/flags.yaml), merged into the story flags at load. */
  flags: Record<string, FlagDef>;
}

/** Ids of views and battles the field can open. The world checker rejects any other. */
export const KNOWN = {
  shops: ['veras_wares'],
  respec: ['shrine'],
  /** Field battles. Story maps (story/maps) are known too. Roaming foe groups have their own fights (D-355). */
  battles: ['gravewatch_ford', 'owl_roost', ...WILD_BATTLE_IDS] as string[],
};
