/**
 * The Map window (menu > Map): the region map (world/region.yaml, D-351). Pure TypeScript: it turns the region's
 * points and roads and the save into a drawing to show. A place is known once the party has been there (its
 * Encyclopedia place entry is open) or stands there now. A place one road away from a known place shows as "?";
 * places further off are not drawn. A known place other than the one the party stands on is a fast-travel stop.
 */
import type { Story } from '../story/types';
import { hasNews } from '../world/dialogue';
import { activeNpcs, spawnPos } from '../world/field';
import type { RegionPoint, World } from '../world/types';
import { placeEntryId } from './codex';
import type { GameState, WorldPos } from './types';

export interface MapSite {
  id: string;
  label: string;
  /** What has happened there, in a few words. */
  status: string;
  done: boolean;
}

export interface MapNode {
  id: string;
  /** The place's name, or "?" for a place the party has not been to. */
  title: string;
  kind: RegionPoint['kind'];
  /** On the region drawing, in its units (360 x 640). */
  x: number;
  y: number;
  known: boolean;
  here: boolean;
  /** Fights and spots worth knowing about. Empty for an unknown place. */
  sites: MapSite[];
  /** People there who have something new to say (the "!" on the field). 0 for an unknown place. */
  news: number;
  /** A road bandit band waits there (D-345). False for an unknown place. */
  band: boolean;
  /** Fast travel can go there now. */
  travel: boolean;
}

export interface MapLink {
  a: string;
  b: string;
  /** Both ends known. */
  known: boolean;
  via: Array<[number, number]>;
  label?: string;
}

export interface WorldMapView {
  w: number;
  h: number;
  nodes: MapNode[];
  links: MapLink[];
  features: World['region']['features'];
}

const OWL_HEN_AFTER: Record<string, string> = { asleep: 'still asleep', alert: 'awake', lured: 'lured off', slain: 'slain' };
const OWL_HEN_BEFORE: Record<string, string> = {
  asleep: 'The hen sleeps on her egg',
  alert: 'The hen is awake',
  lured: 'The hen is off chasing the bait',
  slain: 'The hen is dead',
};

function sitesAt(map: string, flags: GameState['story']['flags']): MapSite[] {
  const out: MapSite[] = [];
  if (map === 'eldoria_market' && flags.duel_result !== undefined && flags.duel_result !== 'none') {
    out.push({ id: 'duel', label: 'Market Square bet', status: flags.duel_result === 'won' ? 'Won' : 'Lost', done: true });
  }
  if (map === 'gravewatch_approach') {
    const ford = flags.ford_cleared === true;
    out.push({ id: 'ford', label: 'Gravewatch Ford', status: ford ? 'Cleared' : 'Ghouls hold the crossing', done: ford });
    if (ford) {
      const crypt = flags.crypt_cleared === true;
      out.push({ id: 'crypt', label: 'Gravewatch Crypt', status: crypt ? 'Cleared' : 'Across the bridge', done: crypt });
    }
  }
  if (map === 'owl_roost') {
    const hen = String(flags.owl_hen ?? 'asleep');
    const egg = String(flags.owl_egg ?? 'none');
    const taken = egg === 'carried' || egg === 'delivered';
    const status = taken ? `Egg taken, hen ${OWL_HEN_AFTER[hen] ?? hen}` : OWL_HEN_BEFORE[hen] ?? 'The nest';
    out.push({ id: 'nest', label: 'Owl nest', status, done: taken });
  }
  if (map === 'fortress_road') {
    const yard = flags.fortress_yard === true;
    out.push({ id: 'yard', label: 'Fortress yard', status: yard ? 'Taken' : 'Goblins hold it', done: yard });
    if (yard) {
      const keep = flags.goblin_chief !== undefined && flags.goblin_chief !== 'none';
      out.push({ id: 'keep', label: 'Inner keep', status: keep ? 'Taken' : 'The chief is inside', done: keep });
    }
  }
  return out;
}

/** A bandit band's NPC id ends in _bandits (world/maps/*.yaml, D-345). */
const isBand = (npc: string): boolean => npc.endsWith('_bandits');

/** Fast travel is for the field: not during the opening (the training fight and class choice). */
export const canFastTravel = (state: GameState): boolean => !state.prologue;

export function worldMapView(world: World, story: Story, state: GameState): WorldMapView {
  const here = state.world.map;
  const been = new Set(state.codex);
  const region = world.region;
  const points = new Map(region.points.filter((p) => world.maps[p.id]).map((p) => [p.id, p]));
  const isKnown = (id: string): boolean => id === here || been.has(placeEntryId(id));
  const known = new Set([...points.keys()].filter(isKnown));

  const links: MapLink[] = [];
  for (const r of region.roads) {
    if (!points.has(r.a) || !points.has(r.b) || !(known.has(r.a) || known.has(r.b))) continue;
    links.push({ a: r.a, b: r.b, known: known.has(r.a) && known.has(r.b), via: r.via ?? [], label: r.label });
  }
  const drawn = new Set<string>(known);
  for (const l of links) drawn.add(l.a).add(l.b);
  const travel = canFastTravel(state);

  const nodes = [...points.values()].filter((p) => drawn.has(p.id)).map((p): MapNode => {
    const k = known.has(p.id);
    const map = world.maps[p.id];
    const people = k ? activeNpcs(map, state.story) : [];
    return {
      id: p.id,
      title: k ? p.name ?? map.title : '?',
      kind: p.kind,
      x: p.x,
      y: p.y,
      known: k,
      here: p.id === here,
      sites: k ? sitesAt(p.id, state.story.flags) : [],
      news: people.filter((n) => hasNews(world, story, state, n.npc, p.id)).length,
      band: people.some((n) => isBand(n.npc)),
      travel: k && travel && p.id !== here,
    };
  });
  return { w: region.w, h: region.h, nodes, links, features: region.features };
}

/** Where fast travel to `id` puts the party, or null when it cannot go there now. */
export function travelTarget(world: World, story: Story, state: GameState, id: string): WorldPos | null {
  const node = worldMapView(world, story, state).nodes.find((n) => n.id === id);
  const point = world.region.points.find((p) => p.id === id);
  if (!node?.travel || !point) return null;
  return spawnPos(world.maps[id], point.spawn);
}
