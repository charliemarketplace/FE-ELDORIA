/**
 * Field map logic: tiles, walking, paths, what is in front of the leader, exits and battle triggers.
 * Pure TypeScript (no DOM, no Phaser).
 */
import type { Facing, GameState, WorldPos } from '../rpg/types';
import type { Session } from '../rpg/session';
import { test } from '../story/engine';
import type { Effect, StoryState } from '../story/types';
import {
  DEFAULT_LEGEND,
  WALKABLE,
  type BattleTrigger,
  type Exit,
  type FieldObject,
  type Loot,
  type NpcPlacement,
  type Pos,
  type Terrain,
  type World,
  type WorldMap,
} from './types';

export interface Field {
  id: string;
  w: number;
  h: number;
  /** Row-major; undefined where the character is not in the legend. */
  cells: Array<Terrain | undefined>;
}

export const key = (x: number, y: number): string => `${x},${y}`;

export const DIRS: Record<Facing, Pos> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
export const FACINGS: Facing[] = ['up', 'right', 'down', 'left'];

export function legendOf(map: WorldMap): Record<string, Terrain> {
  return { ...DEFAULT_LEGEND, ...(map.legend ?? {}) };
}

/** Parse a map's tile rows. Width is the longest row. */
export function parseField(map: WorldMap): Field {
  const legend = legendOf(map);
  const h = map.tiles.length;
  const w = Math.max(0, ...map.tiles.map((r) => r.length));
  const cells: Array<Terrain | undefined> = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push(legend[map.tiles[y][x]]);
  return { id: map.id, w, h, cells };
}

export const inside = (f: Field, x: number, y: number): boolean => x >= 0 && y >= 0 && x < f.w && y < f.h;

export function terrainAt(f: Field, x: number, y: number): Terrain | undefined {
  return inside(f, x, y) ? f.cells[y * f.w + x] : undefined;
}

/** The terrain can be walked on (ignores NPCs and objects). */
export function walkable(f: Field, x: number, y: number): boolean {
  const t = terrainAt(f, x, y);
  return t !== undefined && WALKABLE.has(t);
}

/** The party can stand here: walkable terrain and no blocker (NPC, object) on it. */
export function passable(f: Field, x: number, y: number, blockers?: ReadonlySet<string>): boolean {
  return walkable(f, x, y) && !blockers?.has(key(x, y));
}

export function neighbours(f: Field, p: Pos, blockers?: ReadonlySet<string>): Pos[] {
  const out: Pos[] = [];
  for (const d of FACINGS) {
    const x = p.x + DIRS[d].x;
    const y = p.y + DIRS[d].y;
    if (passable(f, x, y, blockers)) out.push({ x, y });
  }
  return out;
}

/** The square in front. */
export function ahead(p: WorldPos): Pos {
  return { x: p.x + DIRS[p.facing].x, y: p.y + DIRS[p.facing].y };
}

/** One step. The leader always turns to face `dir`; it moves only onto a passable square. */
export function step(f: Field, pos: WorldPos, dir: Facing, blockers?: ReadonlySet<string>): WorldPos {
  const x = pos.x + DIRS[dir].x;
  const y = pos.y + DIRS[dir].y;
  return passable(f, x, y, blockers) ? { ...pos, x, y, facing: dir } : { ...pos, facing: dir };
}

/** The facing that looks from one square toward another (the larger axis wins). */
export function facingToward(from: Pos, to: Pos): Facing {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

export const adjacent = (a: Pos, b: Pos): boolean => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

/** Every square reachable on foot from `from`. */
export function reachable(f: Field, from: Pos, blockers?: ReadonlySet<string>): Set<string> {
  const seen = new Set<string>([key(from.x, from.y)]);
  const queue: Pos[] = [from];
  while (queue.length) {
    const p = queue.shift()!;
    for (const n of neighbours(f, p, blockers)) {
      const k = key(n.x, n.y);
      if (!seen.has(k)) {
        seen.add(k);
        queue.push(n);
      }
    }
  }
  return seen;
}

/** Breadth-first search to the first goal square. Returns the squares to walk (start left out), or null. */
function bfs(f: Field, from: Pos, isGoal: (p: Pos) => boolean, blockers?: ReadonlySet<string>): Pos[] | null {
  if (isGoal(from)) return [];
  const prev = new Map<string, Pos>();
  const start = key(from.x, from.y);
  const seen = new Set<string>([start]);
  const queue: Pos[] = [from];
  while (queue.length) {
    const p = queue.shift()!;
    for (const n of neighbours(f, p, blockers)) {
      const k = key(n.x, n.y);
      if (seen.has(k)) continue;
      seen.add(k);
      prev.set(k, p);
      if (isGoal(n)) {
        const out: Pos[] = [n];
        let c = p;
        while (key(c.x, c.y) !== start) {
          out.unshift(c);
          c = prev.get(key(c.x, c.y))!;
        }
        return out;
      }
      queue.push(n);
    }
  }
  return null;
}

/** Shortest walk to a square (tap-to-walk). Null when it cannot be reached. */
export function path(f: Field, from: Pos, to: Pos, blockers?: ReadonlySet<string>): Pos[] | null {
  if (!passable(f, to.x, to.y, blockers) && !(to.x === from.x && to.y === from.y)) return null;
  return bfs(f, from, (p) => p.x === to.x && p.y === to.y, blockers);
}

/** Shortest walk to a square next to `target` (to talk to an NPC or use an object). */
export function pathNextTo(f: Field, from: Pos, target: Pos, blockers?: ReadonlySet<string>): Pos[] | null {
  return bfs(f, from, (p) => adjacent(p, target), blockers);
}

/** NPC placements that stand on the map now. */
export function activeNpcs(map: WorldMap, story: StoryState): NpcPlacement[] {
  return map.npcs.filter((n) => test(n.when, story));
}

export function activeObjects(map: WorldMap, story: StoryState): FieldObject[] {
  return map.objects.filter((o) => test(o.when, story));
}

/**
 * Squares the party cannot walk onto: NPCs and objects. `at` gives the current square of an NPC
 * placement that wandered away from home.
 */
export function blockersFor(map: WorldMap, story: StoryState, at?: ReadonlyMap<string, Pos>): Set<string> {
  const out = new Set<string>();
  for (const n of activeNpcs(map, story)) {
    const p = at?.get(n.id) ?? n;
    out.add(key(p.x, p.y));
  }
  for (const o of activeObjects(map, story)) out.add(key(o.x, o.y));
  return out;
}

export type Target = { kind: 'npc'; npc: NpcPlacement; at: Pos } | { kind: 'object'; obj: FieldObject; at: Pos };

/** What the leader would talk to or use: the NPC or object on the square in front. */
export function interactTarget(map: WorldMap, story: StoryState, pos: WorldPos, at?: ReadonlyMap<string, Pos>): Target | null {
  return targetAt(map, story, ahead(pos), at);
}

/** The NPC or object on a square. */
export function targetAt(map: WorldMap, story: StoryState, sq: Pos, at?: ReadonlyMap<string, Pos>): Target | null {
  for (const n of activeNpcs(map, story)) {
    const p = at?.get(n.id) ?? n;
    if (p.x === sq.x && p.y === sq.y) return { kind: 'npc', npc: n, at: p };
  }
  for (const o of activeObjects(map, story)) if (o.x === sq.x && o.y === sq.y) return { kind: 'object', obj: o, at: o };
  return null;
}

export function exitAt(map: WorldMap, x: number, y: number): Exit | null {
  return map.exits.find((e) => e.x === x && e.y === y) ?? null;
}

/** Where an exit leads, as the new leader position. */
export function exitTarget(world: World, exit: Exit): WorldPos {
  const m = world.maps[exit.to];
  const s = m?.spawns.find((x) => x.id === exit.spawn);
  if (!m || !s) throw new Error(`exit ${exit.id} leads to a missing map or spawn (${exit.to}.${exit.spawn})`);
  return { map: m.id, x: s.x, y: s.y, facing: s.facing };
}

/** The battle trigger on this square, if it fires now. */
export function triggerAt(map: WorldMap, state: GameState, x: number, y: number, from?: Pos): BattleTrigger | null {
  for (const t of map.triggers) {
    if (!triggerLive(t, state)) continue;
    if (t.near !== undefined) {
      // A roaming foe group (D-355) attacks when the party steps into its range from outside it. After a lost fight
      // the party stands inside the range: it can walk away, and the group attacks again when it comes back in.
      if (!from || squaresApart(t, { x, y }) > t.near || squaresApart(t, from) <= t.near) continue;
      return t;
    }
    if (t.x !== x || t.y !== y) continue;
    return t;
  }
  return null;
}

/** A trigger that can still fire: not won yet when it fires once, and its condition holds. */
export function triggerLive(t: BattleTrigger, state: GameState): boolean {
  if (t.once && (state.victories[t.battle] ?? 0) > 0) return false;
  return test(t.when, state.story);
}

/** Squares between two squares, a diagonal step counting as one. */
export const squaresApart = (a: Pos, b: Pos): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** The roaming foe groups still on the map (D-355): triggers with a figure, not beaten yet. */
export function foeGroups(map: WorldMap, state: GameState): BattleTrigger[] {
  return map.triggers.filter((t) => t.foe !== undefined && triggerLive(t, state));
}

/** The default arrival square of a map. */
export function spawnPos(map: WorldMap, spawnId?: string): WorldPos {
  const s = (spawnId ? map.spawns.find((x) => x.id === spawnId) : undefined) ?? map.spawns[0];
  if (!s) throw new Error(`map ${map.id} has no spawn`);
  return { map: map.id, x: s.x, y: s.y, facing: s.facing };
}

/**
 * After a field battle: run the `on_win` effects of the trigger that started it (once, even when
 * several squares start the same battle). Returns true when a trigger was found.
 */
export function afterBattle(session: Session, world: World, battleId: string, won: boolean): boolean {
  for (const m of Object.values(world.maps)) {
    const t = m.triggers.find((x) => x.battle === battleId);
    if (!t) continue;
    if (won && t.on_win?.length) session.effects(t.on_win);
    return true;
  }
  return false;
}

/** Story effects and bag items for a chest, or null when it is already open. */
export function chestLoot(story: StoryState, obj: FieldObject): { effects: Effect[]; items: Record<string, number>; loot: Loot } | null {
  if (obj.kind !== 'chest' || !obj.flag) return null;
  if (story.flags[obj.flag] === true) return null;
  const effects: Effect[] = [{ set: { [obj.flag]: true } }];
  if (obj.loot?.gold) effects.push({ add: { gold: obj.loot.gold } });
  return { effects, items: { ...(obj.loot?.items ?? {}) }, loot: obj.loot ?? {} };
}

/** Open a chest: set its flag, add its gold and items. Returns the loot, or null when it was empty. */
export function openChest(session: Session, obj: FieldObject): Loot | null {
  const got = chestLoot(session.state.story, obj);
  if (!got) return null;
  session.effects(got.effects);
  session.update((s) => {
    for (const [id, n] of Object.entries(got.items)) s.party.bag[id] = (s.party.bag[id] ?? 0) + n;
    session.logLine(`Found in ${obj.name}: ${describeLoot(got.loot)}`);
  });
  return got.loot;
}

/** "40 gp, 1 potion cure light" */
export function describeLoot(loot: Loot): string {
  const parts: string[] = [];
  if (loot.gold) parts.push(`${loot.gold} gp`);
  for (const [id, n] of Object.entries(loot.items ?? {})) parts.push(`${n} ${id.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}`);
  return parts.join(', ') || 'nothing';
}
