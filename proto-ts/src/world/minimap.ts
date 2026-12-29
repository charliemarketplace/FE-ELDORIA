/**
 * The minimap on the field (D-352): a small plan of the map the party is on, in a corner of the screen. Pure: it turns
 * the field map and the save into squares and marks; src/ui/minimapView.ts draws them on a canvas.
 * Marks: the exits, the party, people with something new to say (the "!" on the field), chests (open or not), the
 * campfire, shop, inn and shrine, and roaming foe groups (D-355). Hidden things stay hidden: an object or NPC shows only while its `when` holds.
 */
import type { GameState } from '../rpg/types';
import type { Story } from '../story/types';
import { hasNews } from './dialogue';
import { activeNpcs, activeObjects, foeGroups, parseField } from './field';
import type { Terrain, World } from './types';

export type MinimapMarkKind = 'exit' | 'news' | 'chest' | 'chestOpen' | 'camp' | 'shop' | 'rest' | 'shrine' | 'foe' | 'party';

export interface MinimapMark {
  kind: MinimapMarkKind;
  x: number;
  y: number;
}

export interface MinimapModel {
  map: string;
  w: number;
  h: number;
  /** Row-major, as parseField. */
  cells: Array<Terrain | undefined>;
  /** Drawn in this order: the party last, on top. */
  marks: MinimapMark[];
}

export function minimapModel(world: World, story: Story, state: GameState): MinimapModel | null {
  const map = world.maps[state.world.map];
  if (!map) return null;
  const f = parseField(map);
  const marks: MinimapMark[] = [];
  for (const e of map.exits) marks.push({ kind: 'exit', x: e.x, y: e.y });
  for (const o of activeObjects(map, state.story)) {
    if (o.kind === 'chest') marks.push({ kind: o.flag && state.story.flags[o.flag] === true ? 'chestOpen' : 'chest', x: o.x, y: o.y });
    else if (o.kind === 'camp') marks.push({ kind: 'camp', x: o.x, y: o.y });
    else if (o.kind === 'shop') marks.push({ kind: 'shop', x: o.x, y: o.y });
    else if (o.kind === 'inn') marks.push({ kind: 'rest', x: o.x, y: o.y });
    else if (o.kind === 'shrine') marks.push({ kind: 'shrine', x: o.x, y: o.y });
  }
  for (const n of activeNpcs(map, state.story)) if (hasNews(world, story, state, n.npc, map.id)) marks.push({ kind: 'news', x: n.x, y: n.y });
  // Roaming foe groups still on the map (D-355).
  for (const t of foeGroups(map, state)) marks.push({ kind: 'foe', x: t.x, y: t.y });
  marks.push({ kind: 'party', x: state.world.x, y: state.world.y });
  return { map: map.id, w: f.w, h: f.h, cells: f.cells, marks };
}

/** Pixels per square so the longer side of the map is about `target` pixels: 3 to 8. */
export const minimapScale = (w: number, h: number, target = 132): number => Math.max(3, Math.min(8, Math.floor(target / Math.max(1, w, h))));
