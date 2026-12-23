/// <reference types="vite/client" />
/**
 * The Map window (menu > Map), the region map (D-351): which places the party knows, where it stands, what is done
 * at each place, who has news, and where fast travel can go. Places the party has not been to show as "?" when a
 * known place has a road to them.
 */
import { describe, expect, it } from 'vitest';
import { placeEntryId } from '../src/rpg/codex';
import { suggestedParty, startingBag } from '../src/rpg/character';
import { newGameState } from '../src/rpg/session';
import type { GameState } from '../src/rpg/types';
import { travelTarget, worldMapView, type MapNode } from '../src/rpg/worldMap';
import { validateWorld } from '../src/world/validate';
import { mapSvg } from '../src/ui/mapView';
import { fillDefaults } from '../src/story/engine';
import { hasNews } from '../src/world/dialogue';
import { activeNpcs } from '../src/world/field';
import { buildStory } from '../src/story/load';
import { buildWorld, ensureWorldFlags, withWorldFlags } from '../src/world/load';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);

function game(opts: { at?: string; been?: string[]; flags?: Record<string, string | number | boolean> } = {}): GameState {
  const members = suggestedParty();
  const st = newGameState(story, { seed: 5, party: { mode: 'custom', members, bag: startingBag(members) } });
  ensureWorldFlags(st.story, world);
  fillDefaults(story, st.story);
  st.codex.push(placeEntryId(st.world.map)); // main.ts opens the start map's entry when the game begins
  if (opts.at) st.world = { ...st.world, map: opts.at };
  for (const m of opts.been ?? []) st.codex.push(placeEntryId(m));
  Object.assign(st.story.flags, opts.flags ?? {});
  return st;
}

const node = (st: GameState, id: string): MapNode | undefined => worldMapView(world, story, st).nodes.find((n) => n.id === id);
const site = (st: GameState, map: string, id: string) => node(st, map)?.sites.find((s) => s.id === id);

describe('world map: places', () => {
  it('every field map has a point on the region map, inside the drawing, and no two points sit within 40 units', () => {
    const r = world.region;
    for (const id of Object.keys(world.maps)) expect(r.points.find((p) => p.id === id), id).toBeDefined();
    for (const p of r.points) {
      expect(p.x).toBeGreaterThanOrEqual(20);
      expect(p.x).toBeLessThanOrEqual(r.w - 20);
      expect(p.y).toBeGreaterThanOrEqual(20);
      expect(p.y).toBeLessThanOrEqual(r.h - 20);
      for (const q of r.points) if (q !== p) expect(Math.hypot(p.x - q.x, p.y - q.y), `${p.id} and ${q.id}`).toBeGreaterThanOrEqual(40);
    }
  });

  it('the world checker finds no problem with the region map; it reports a missing road and a missing point', () => {
    expect(validateWorld(world, story).filter((e) => e.startsWith('region') || e.includes('region map'))).toEqual([]);
    const noRoad = { ...world, region: { ...world.region, roads: world.region.roads.filter((r) => r.b !== 'owl_roost') } };
    expect(validateWorld(noRoad, story)).toContainEqual(expect.stringMatching(/north_road and owl_roost share an exit but have no road/));
    const noPoint = { ...world, region: { ...world.region, points: world.region.points.filter((p) => p.id !== 'owl_roost') } };
    expect(validateWorld(noPoint, story)).toContainEqual('map owl_roost: has no point on the region map (world/region.yaml)');
  });

  it('a new game knows only the market; the roads out of it show as unknown places', () => {
    const st = game();
    const v = worldMapView(world, story, st);
    const market = v.nodes.find((n) => n.id === 'eldoria_market')!;
    expect(market).toMatchObject({ known: true, here: true, title: 'Eldoria', kind: 'town' });
    const road = v.nodes.find((n) => n.id === 'north_road')!;
    expect(road).toMatchObject({ known: false, here: false, title: '?' });
    expect(road.sites).toEqual([]);
    // Two roads away: not drawn at all.
    expect(v.nodes.find((n) => n.id === 'owl_roost')).toBeUndefined();
    expect(v.links.some((l) => [l.a, l.b].includes('owl_roost'))).toBe(false);
  });

  it('a place the party has been to shows its name and opens the next road', () => {
    const st = game({ at: 'north_road', been: ['north_road'] });
    expect(node(st, 'north_road')).toMatchObject({ known: true, here: true, title: 'North Road' });
    expect(node(st, 'eldoria_market')).toMatchObject({ known: true, here: false });
    expect(node(st, 'owl_roost')).toMatchObject({ known: false, title: '?' });
  });

  it('draws each road once, solid between two known places and dashed to an unknown one', () => {
    const v = worldMapView(world, story, game({ been: ['north_road'] }));
    const keys = v.links.map((l) => [l.a, l.b].sort().join('|'));
    expect(new Set(keys).size).toBe(keys.length);
    const link = (a: string, b: string) => v.links.find((l) => [l.a, l.b].sort().join('|') === [a, b].sort().join('|'));
    expect(link('eldoria_market', 'north_road')?.known).toBe(true);
    expect(link('north_road', 'owl_roost')?.known).toBe(false);
  });
});

describe('world map: what is done where', () => {
  it('the ford is open until the party wins it, then the crypt appears', () => {
    const before = game({ been: ['gravewatch_approach'] });
    expect(site(before, 'gravewatch_approach', 'ford')).toMatchObject({ label: 'Gravewatch Ford', done: false });
    expect(site(before, 'gravewatch_approach', 'crypt')).toBeUndefined();
    const after = game({ been: ['gravewatch_approach'], flags: { ford_cleared: true } });
    expect(site(after, 'gravewatch_approach', 'ford')).toMatchObject({ done: true, status: 'Cleared' });
    expect(site(after, 'gravewatch_approach', 'crypt')).toMatchObject({ done: false });
    const crypt = game({ been: ['gravewatch_approach'], flags: { ford_cleared: true, crypt_cleared: true } });
    expect(site(crypt, 'gravewatch_approach', 'crypt')).toMatchObject({ done: true, status: 'Cleared' });
  });

  it('the duel shows its result', () => {
    expect(site(game(), 'eldoria_market', 'duel')).toBeUndefined();
    expect(site(game({ flags: { duel_result: 'won' } }), 'eldoria_market', 'duel')).toMatchObject({ done: true, status: 'Won' });
    expect(site(game({ flags: { duel_result: 'lost' } }), 'eldoria_market', 'duel')).toMatchObject({ done: true, status: 'Lost' });
  });

  it('the owl nest says what became of the hen and the egg', () => {
    const at = (flags: Record<string, string>) => site(game({ been: ['owl_roost'], flags }), 'owl_roost', 'nest');
    expect(at({})).toMatchObject({ done: false, status: 'The hen sleeps on her egg' });
    expect(at({ owl_hen: 'alert' })).toMatchObject({ done: false, status: 'The hen is awake' });
    expect(at({ owl_egg: 'carried', owl_hen: 'lured' })).toMatchObject({ done: true, status: 'Egg taken, hen lured off' });
    expect(at({ owl_egg: 'delivered', owl_hen: 'slain' })).toMatchObject({ done: true, status: 'Egg taken, hen slain' });
    expect(at({ owl_egg: 'carried', owl_hen: 'asleep' })).toMatchObject({ done: true, status: 'Egg taken, hen still asleep' });
  });

  it('an unknown place gives nothing away', () => {
    const st = game({ flags: { ford_cleared: true, owl_egg: 'carried' } });
    const n = node(st, 'gravewatch_approach')!;
    expect(n).toMatchObject({ known: false, title: '?', news: 0, sites: [] });
  });
});

describe('world map: people with news', () => {
  it('counts the people at a known place who show a "!" there', () => {
    const st = game();
    const market = world.maps.eldoria_market;
    const expected = activeNpcs(market, st.story).filter((n) => hasNews(world, story, st, n.npc, market.id)).length;
    expect(expected).toBeGreaterThan(0);
    expect(node(st, 'eldoria_market')!.news).toBe(expected);
  });
});

describe('world map: fast travel (D-351)', () => {
  it('a known place other than the one the party stands on is a stop; an unknown place and the place underfoot are not', () => {
    const st = game({ at: 'north_road', been: ['north_road'] });
    expect(node(st, 'eldoria_market')!.travel).toBe(true);
    expect(node(st, 'north_road')!.travel).toBe(false);
    expect(node(st, 'owl_roost')!.travel).toBe(false);
    expect(travelTarget(world, story, st, 'owl_roost')).toBeNull();
    expect(travelTarget(world, story, st, 'north_road')).toBeNull();
  });

  it("puts the party on the place's spawn from the region map", () => {
    const st = game({ at: 'north_road', been: ['north_road', 'owl_roost'] });
    expect(travelTarget(world, story, st, 'owl_roost')).toEqual({ map: 'owl_roost', x: 1, y: 5, facing: 'right' });
    expect(travelTarget(world, story, st, 'eldoria_market')).toMatchObject({ map: 'eldoria_market', x: 10, y: 12 });
  });

  it("every point's spawn is a square the party can stand on", () => {
    for (const p of world.region.points) {
      const st = game({ been: world.region.points.map((q) => q.id), at: p.id === 'north_road' ? 'eldoria_market' : 'north_road' });
      expect(travelTarget(world, story, st, p.id), p.id).not.toBeNull();
    }
  });

  it('there is no fast travel during the opening', () => {
    const st = game({ been: ['north_road'] });
    st.prologue = { step: 'fight' } as unknown as GameState['prologue'];
    expect(node(st, 'north_road')!.travel).toBe(false);
  });
});

describe('world map: bandits', () => {
  it('marks a known place where a road bandit band waits', () => {
    expect(node(game({ been: ['north_road'] }), 'north_road')!.band).toBe(false);
    expect(node(game({ been: ['north_road'], flags: { ford_cleared: true } }), 'north_road')!.band).toBe(true);
    expect(node(game({ been: ['north_road'], flags: { ford_cleared: true, bandits_north_road: 'paid' } }), 'north_road')!.band).toBe(false);
  });
});

describe('world map: the drawing', () => {
  it('rings only the place where the party stands, and dashes roads to unknown places', () => {
    const svg = mapSvg(worldMapView(world, story, game({ at: 'north_road', been: ['north_road'] })));
    expect(svg.match(/class="wm-ring"/g)).toHaveLength(1);
    expect(svg).toMatch(/<g class="wm-place is-fork is-known is-here"[^>]*data-place="north_road"/);
    expect(svg).toMatch(/wm-road is-unknown/);
    expect(svg).toContain('>?</text>');
    expect(svg).not.toContain('Owl Roost');
  });

  it('draws the land (river, woods, hills) and the south gate road round the town walls (D-235)', () => {
    const svg = mapSvg(worldMapView(world, story, game({ been: ['gravewatch_approach'] })));
    for (const c of ['wm-river', 'wm-forest', 'wm-hills', 'wm-walls']) expect(svg).toContain(c);
    const road = svg.match(/data-road="eldoria_market-gravewatch_approach" d="([^"]+)"/);
    expect(road).toBeTruthy();
    expect(road![1].split('L').length).toBeGreaterThan(3); // it bends round the walls, not straight north
    expect(svg).toContain('south gate road');
  });

  it('escapes place names', () => {
    const svg = mapSvg({
      w: 100,
      h: 100,
      features: [],
      nodes: [{ id: 'x', title: '<b>&"', kind: 'site', x: 50, y: 50, known: true, here: false, sites: [], news: 0, band: false, travel: false }],
      links: [],
    });
    expect(svg).not.toContain('<b>');
    expect(svg).toContain('&#60;b&#62;&#38;&#34;');
  });
});
