/**
 * What a player can reach from the market on foot: maps, dialogue, choices, cutscenes, battles and the effects
 * they run. Used by tests to prove there are no dead ends: every quest a player can open has a way to finish it,
 * or is marked `later` (not in this build yet). Pure TypeScript.
 *
 * This is a static over-approximation: conditions are ignored, so "reachable" means "some path in the data leads
 * here", not "this run will see it".
 */
import { FIELD_BATTLES } from '../rpg/battles';
import { CODE_CUTSCENES } from '../rpg/ending';
import type { Effect, QuestStatus, Story } from '../story/types';
import type { World } from './types';

/** Field maps reachable through exits from `start`. */
export function mapsFrom(world: World, start: string): Set<string> {
  const seen = new Set<string>([start]);
  const queue = [start];
  while (queue.length) {
    const m = world.maps[queue.shift()!];
    for (const e of m?.exits ?? []) if (world.maps[e.to] && !seen.has(e.to)) {
      seen.add(e.to);
      queue.push(e.to);
    }
  }
  return seen;
}

export interface Reach {
  maps: Set<string>;
  trees: Set<string>;
  choices: Set<string>;
  cutscenes: Set<string>;
  battles: Set<string>;
  /** Every effect that some reachable thing can run, checks opened up. */
  effects: Effect[];
}

export function reachableContent(story: Story, world: World, start = 'eldoria_market'): Reach {
  const r: Reach = { maps: mapsFrom(world, start), trees: new Set(), choices: new Set(), cutscenes: new Set(CODE_CUTSCENES), battles: new Set(), effects: [] };
  const storyMapsDone = new Set<string>();
  const choicesDone = new Set<string>();
  const scenesDone = new Set<string>();
  const questsDone = new Set<string>();
  const add = (effects: Effect[] | undefined): void => {
    for (const e of effects ?? []) {
      r.effects.push(e);
      if ('check' in e) {
        add(e.check.on_success);
        add(e.check.on_fail);
      } else if ('cutscene' in e) r.cutscenes.add(e.cutscene);
      else if ('offer' in e) r.choices.add(e.offer);
      else if ('battle' in e) r.battles.add(e.battle);
    }
  };
  for (const id of r.maps) {
    const m = world.maps[id];
    for (const t of m.triggers) {
      r.battles.add(t.battle);
      add(t.on_win);
    }
    for (const n of m.npcs) r.trees.add(n.dialogue ?? n.npc);
  }
  for (const id of r.trees) {
    for (const n of world.dialogues[id]?.nodes ?? []) {
      if (n.choice) r.choices.add(n.choice);
      for (const o of n.options ?? []) add(o.effects);
      for (const f of Object.values(n.after ?? {})) add(f.effects);
    }
  }
  for (let grew = true; grew; ) {
    grew = false;
    for (const id of [...r.choices]) if (!choicesDone.has(id)) {
      choicesDone.add(id);
      grew = true;
      for (const o of story.choices.find((c) => c.id === id)?.options ?? []) add(o.effects);
    }
    for (const id of [...r.cutscenes]) if (!scenesDone.has(id)) {
      scenesDone.add(id);
      grew = true;
      for (const l of story.cutscenes.find((c) => c.id === id)?.lines ?? []) {
        if ('do' in l) add(l.do);
        if ('choice' in l) r.choices.add(l.choice);
      }
    }
    for (const b of [...r.battles]) {
      const mapId = FIELD_BATTLES[b]?.storyMap ?? b;
      if (storyMapsDone.has(mapId)) continue;
      storyMapsDone.add(mapId);
      grew = true;
      for (const t of story.maps.find((m) => m.id === mapId)?.triggers ?? []) add(t.do);
    }
    for (const q of story.quests) {
      if (questsDone.has(q.id)) continue;
      const set = statusesSet(r.effects, q.id);
      if (set.has('done') || set.has('failed')) {
        questsDone.add(q.id);
        grew = true;
        add(q.on_done);
        add(q.on_fail);
      }
    }
  }
  return r;
}

function statusesSet(effects: Effect[], questId: string): Set<QuestStatus> {
  const out = new Set<QuestStatus>();
  for (const e of effects) if ('quest' in e && e.quest[questId]) out.add(e.quest[questId]);
  return out;
}

/** Battle ids a player can start from `start`: field triggers on reachable maps and battle effects of reachable content. */
export function battlesReachable(story: Story, world: World, start = 'eldoria_market'): Set<string> {
  return reachableContent(story, world, start).battles;
}

/**
 * Quests a player can open (an unlock rule, or a reachable effect makes them active or available) with no reachable
 * effect that finishes them (done or failed), unless the quest is marked `later`. One line per problem.
 */
export function questDeadEnds(story: Story, world: World, start = 'eldoria_market'): string[] {
  const r = reachableContent(story, world, start);
  const out: string[] = [];
  for (const q of story.quests) {
    if (q.main || q.later) continue;
    const set = statusesSet(r.effects, q.id);
    const opens = q.unlock_when !== undefined || set.has('active') || set.has('available');
    if (opens && !set.has('done') && !set.has('failed')) out.push(`quest ${q.id}: a player can open it, but nothing reachable finishes it (add a way to finish it, or mark it later: true)`);
  }
  return out;
}
