/**
 * The world map window (menu > Map). Pure TypeScript: it turns the field maps, their exits and the save into a
 * small graph to draw. A place is known once the party has been there (its Encyclopedia place entry is open) or
 * stands there now. A place one road away from a known place shows as "?"; places further off are not drawn.
 */
import type { Story } from '../story/types';
import { hasNews } from '../world/dialogue';
import { activeNpcs } from '../world/field';
import type { World } from '../world/types';
import { placeEntryId } from './codex';
import type { GameState } from './types';

/** Where each field map sits on the drawing, in grid cells (x to the east, y to the south). */
export const MAP_LAYOUT: Record<string, { x: number; y: number }> = {
  gravewatch_approach: { x: 1, y: 0 },
  north_road: { x: 1, y: 1 },
  owl_roost: { x: 2, y: 1 },
  fortress_road: { x: 0, y: 1 },
  eldoria_market: { x: 1, y: 2 },
};

export interface MapSite {
  id: string;
  label: string;
  /** What has happened there, in a few words. */
  status: string;
  done: boolean;
}

export interface MapNode {
  id: string;
  /** The map's title, or "?" for a place the party has not been to. */
  title: string;
  x: number;
  y: number;
  known: boolean;
  here: boolean;
  /** Fights and spots worth knowing about. Empty for an unknown place. */
  sites: MapSite[];
  /** People there who have something new to say (the "!" on the field). 0 for an unknown place. */
  news: number;
}

export interface MapLink {
  a: string;
  b: string;
  /** Both ends known. */
  known: boolean;
}

export interface WorldMapView {
  nodes: MapNode[];
  links: MapLink[];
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

export function worldMapView(world: World, story: Story, state: GameState): WorldMapView {
  const here = state.world.map;
  const been = new Set(state.codex);
  const isKnown = (id: string): boolean => id === here || been.has(placeEntryId(id));
  const ids = Object.keys(world.maps).filter((id) => MAP_LAYOUT[id]);
  const known = new Set(ids.filter(isKnown));

  const links = new Map<string, MapLink>();
  for (const a of known) {
    for (const e of world.maps[a].exits) {
      const b = e.to;
      if (b === a || !MAP_LAYOUT[b] || !world.maps[b]) continue;
      const k = [a, b].sort().join('|');
      if (!links.has(k)) links.set(k, { a, b, known: known.has(b) });
    }
  }
  const drawn = new Set<string>(known);
  for (const l of links.values()) drawn.add(l.a).add(l.b);

  const nodes = ids.filter((id) => drawn.has(id)).map((id): MapNode => {
    const k = known.has(id);
    const map = world.maps[id];
    return {
      id,
      title: k ? map.title : '?',
      ...MAP_LAYOUT[id],
      known: k,
      here: id === here,
      sites: k ? sitesAt(id, state.story.flags) : [],
      news: k ? activeNpcs(map, state.story).filter((n) => hasNews(world, story, state, n.npc, id)).length : 0,
    };
  });
  return { nodes, links: [...links.values()] };
}
