/// <reference types="vite/client" />
import { parse } from 'yaml';
import type { FlagDef, Story, StoryState } from '../story/types';
import type { DialogueTree, NpcDef, Region, World, WorldMap } from './types';

/**
 * Builds the field world from raw YAML texts keyed by file path (like src/story/load.ts).
 * maps/*.yaml hold one map each, dialogue/*.yaml one tree each, npcs.yaml the registry,
 * flags.yaml the field-only story flags, region.yaml the region map (D-351).
 */
export function buildWorld(files: Record<string, string>): World {
  const world: World = { maps: {}, npcs: {}, dialogues: {}, flags: {}, region: { w: 360, h: 640, points: [], roads: [], features: [] } };
  for (const [path, text] of Object.entries(files)) {
    const p = path.replace(/\\/g, '/');
    const doc = parse(text);
    if (p.includes('/maps/')) {
      const m = doc as WorldMap;
      world.maps[m.id] = {
        ...m,
        tiles: m.tiles ?? [],
        spawns: m.spawns ?? [],
        exits: m.exits ?? [],
        npcs: m.npcs ?? [],
        objects: m.objects ?? [],
        triggers: m.triggers ?? [],
      };
    } else if (p.includes('/dialogue/')) {
      const t = doc as DialogueTree;
      const id = t.id ?? p.split('/').pop()!.replace(/\.ya?ml$/, '');
      world.dialogues[id] = { ...t, id, nodes: t.nodes ?? [] };
    } else if (p.endsWith('/npcs.yaml')) {
      for (const n of (doc.npcs ?? []) as NpcDef[]) world.npcs[n.id] = n;
    } else if (p.endsWith('/region.yaml')) {
      const r = doc as Partial<Region>;
      world.region = { w: r.w ?? 360, h: r.h ?? 640, points: r.points ?? [], roads: r.roads ?? [], features: r.features ?? [] };
    } else if (p.endsWith('/flags.yaml')) {
      Object.assign(world.flags, (doc.flags ?? {}) as Record<string, FlagDef>);
    }
  }
  return world;
}

/** The story with the field flags added. Build the Session with this so a new game has their defaults. */
export function withWorldFlags(story: Story, world: World): Story {
  return { ...story, flags: { ...story.flags, ...world.flags } };
}

/** Give every field flag its default if the state lacks it (an older save, or a story built without them). */
export function ensureWorldFlags(state: StoryState, world: World): void {
  for (const [id, def] of Object.entries(world.flags)) if (!(id in state.flags)) state.flags[id] = def.default;
}

let cached: World | null = null;

/** The world from proto-ts/world/, loaded once (Vite bundles the YAML texts). */
export function loadWorld(): World {
  if (!cached) {
    const files = import.meta.glob('../../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    cached = buildWorld(files);
  }
  return cached;
}
