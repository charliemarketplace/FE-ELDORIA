/**
 * Story events during a field battle: round_start, foe_defeated and unit_enters_zone (story/maps triggers).
 * battle_start fires in openFieldBattle (src/rpg/battles.ts), battle_won and battle_lost in battleAftermath
 * (src/rpg/aftermath.ts). The battle scene calls the game's story hook after each change it draws
 * (BattleHooks.story in src/game/BattleScene.ts), and src/main.ts passes the battle here.
 *
 * A watch remembers what it has already reported, so a call with no change fires nothing, and a call after several
 * changes (a fast battle speed, or an auto-played fight) fires each event once, in order: zones entered, foes down,
 * then each new round. Pure: no DOM, no Phaser. Tests: tests/battle-story.test.ts.
 */
import type { Pos } from '../rules/grid';
import { fire } from '../story/engine';
import type { MapTrigger, Story, StoryState } from '../story/types';
import type { FieldBattle } from './battles';

/** The parts of a Battle the watch reads. */
export interface BattleView {
  round: number;
  units: ReadonlyArray<{ id: string; side: string; down: boolean; pos: Pos }>;
}

/** One in-battle story event, as fire takes it. */
export interface BattleStoryEvent {
  on: 'round_start' | 'foe_defeated' | 'unit_enters_zone';
  round?: number;
  target?: string;
}

export interface BattleStoryWatch {
  /** The story map whose triggers run (FIELD_BATTLES[battleId].storyMap). */
  map: string;
  /** The battle's zones and foe groups (FieldBattle.zones, FieldBattle.foeGroups). */
  zones: Record<string, Pos[]>;
  foeGroups: Record<string, string[]>;
  /** The last round reported with round_start. 0 before the first call. */
  round: number;
  /** Foes and foe groups reported with foe_defeated. */
  defeated: Set<string>;
  /** The zones each hero stood in at the last call. */
  inZone: Map<string, Set<string>>;
  /** Ids of once-only triggers that ran in this battle (fire's `fired`). */
  fired: Set<string>;
}

/**
 * A watch for a field battle (main.ts passes FIELD_BATTLES[battleId]), or null when the battle has no story map.
 * The def comes in as an argument so this module stays free of the battle data and its imports.
 */
export function watchBattle(def: Pick<FieldBattle, 'storyMap' | 'zones' | 'foeGroups'> | undefined): BattleStoryWatch | null {
  if (!def?.storyMap) return null;
  return { map: def.storyMap, zones: def.zones ?? {}, foeGroups: def.foeGroups ?? {}, round: 0, defeated: new Set(), inZone: new Map(), fired: new Set() };
}

const onSquare = (squares: readonly Pos[], p: Pos): boolean => squares.some((q) => q.x === p.x && q.y === p.y);

/**
 * The events since the last call, and the watch moved on past them. Heroes (side 'haterades', the player's side in
 * the rules) enter zones; foes are every other side. A zone event fires when a hero steps onto a square of the zone
 * from outside it. A foe group fires once, when its last member is down.
 */
export function battleStoryEvents(watch: BattleStoryWatch, battle: BattleView): BattleStoryEvent[] {
  const zones = Object.entries(watch.zones);
  const groups = Object.entries(watch.foeGroups);
  const out: BattleStoryEvent[] = [];
  for (const u of battle.units) {
    if (u.side !== 'haterades') continue;
    const before = watch.inZone.get(u.id) ?? new Set<string>();
    const now = new Set(u.down ? [] : zones.filter(([, sq]) => onSquare(sq, u.pos)).map(([id]) => id));
    for (const id of now) if (!before.has(id)) out.push({ on: 'unit_enters_zone', target: id });
    watch.inZone.set(u.id, now);
  }
  const down = new Set(battle.units.filter((u) => u.side !== 'haterades' && u.down).map((u) => u.id));
  for (const u of battle.units) {
    if (!down.has(u.id) || watch.defeated.has(u.id)) continue;
    watch.defeated.add(u.id);
    out.push({ on: 'foe_defeated', target: u.id });
  }
  for (const [id, members] of groups) {
    if (watch.defeated.has(id) || !members.length || !members.every((m) => down.has(m))) continue;
    watch.defeated.add(id);
    out.push({ on: 'foe_defeated', target: id });
  }
  for (let r = watch.round + 1; r <= battle.round; r++) out.push({ on: 'round_start', round: r });
  watch.round = Math.max(watch.round, battle.round);
  return out;
}

/** What one step of the watch did: the events it saw, the triggers that ran and the map actions they queued. */
export interface BattleStoryStep {
  events: BattleStoryEvent[];
  ran: MapTrigger[];
  mapActions: string[];
}

/**
 * Fire the story map's triggers for every new event. `state` is changed in place (call it inside Session.update);
 * `d20` is the run's story die. Cutscenes and choices that the triggers queue wait in the story queues
 * (src/story/queue.ts) and show when the field is back.
 */
export function battleStoryStep(story: Story, state: StoryState, watch: BattleStoryWatch, battle: BattleView, d20: () => number): BattleStoryStep {
  const events = battleStoryEvents(watch, battle);
  const before = state.mapActions.length;
  const ran: MapTrigger[] = [];
  for (const e of events) ran.push(...fire(story, state, watch.map, e.on, d20, { round: e.round, target: e.target, fired: watch.fired }));
  return { events, ran, mapActions: state.mapActions.slice(before) };
}

/**
 * What the player reads when a map action reaches a battle in progress. Only actions with a battle in this build
 * have a line. saldana_ends_duel only tells the player: the market fight's own rule ends it after its last round
 * (DuelBattle in src/rpg/arenas.ts), so a fight run without the story (auto-battles, balance runs) ends the same.
 */
export const MAP_ACTION_NOTES: Readonly<Record<string, string>> = {
  saldana_ends_duel: 'Saldana raises her hand. This is the last round: then she ends the fight.',
  // The trial floors (D-325). Each line only tells: the battle's own units and rules do the rest.
  bounty_closed: 'Round 5: the bounty on the second crocodile is closed. It still pays the floor XP.',
  wake_mummy: 'Stone grinds on stone. Something in a sarcophagus stirs.',
  spawn_ghoul_battalion: 'Behind Gate B, the ghoul battalion turns toward the noise.',
  // The old fortress (D-340).
  throw_scry_tag: 'The scry tag lands in the cracked ring and sinks into the stone. Its mark glows once and fades.',
};

/** The lines to show for map actions queued during a battle, in order, without repeats. */
export function mapActionNotes(actions: readonly string[]): string[] {
  return [...new Set(actions.map((a) => MAP_ACTION_NOTES[a]).filter((n): n is string => !!n))];
}
