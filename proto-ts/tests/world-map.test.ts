/// <reference types="vite/client" />
/**
 * The world map window (menu > Map): which places the party knows, where it stands, what is done at each place,
 * and who has news. Places the party has not been to show as "?" when a known place has a road to them.
 */
import { describe, expect, it } from 'vitest';
import { placeEntryId } from '../src/rpg/codex';
import { suggestedParty, startingBag } from '../src/rpg/character';
import { newGameState } from '../src/rpg/session';
import type { GameState } from '../src/rpg/types';
import { MAP_LAYOUT, worldMapView, type MapNode } from '../src/rpg/worldMap';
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
  it('every field map has a place on the map, inside the drawing, and no two share a spot', () => {
    const ids = Object.keys(world.maps);
    for (const id of ids) expect(MAP_LAYOUT[id], id).toBeDefined();
    const spots = ids.map((id) => `${MAP_LAYOUT[id].x},${MAP_LAYOUT[id].y}`);
    expect(new Set(spots).size).toBe(ids.length);
  });

  it('a new game knows only the market; the roads out of it show as unknown places', () => {
    const st = game();
    const v = worldMapView(world, story, st);
    const market = v.nodes.find((n) => n.id === 'eldoria_market')!;
    expect(market).toMatchObject({ known: true, here: true, title: 'Eldoria Market' });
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

describe('world map: the drawing', () => {
  it('rings only the place where the party stands, and dashes roads to unknown places', () => {
    const svg = mapSvg(worldMapView(world, story, game({ at: 'north_road', been: ['north_road'] })));
    expect(svg.match(/class="wm-ring"/g)).toHaveLength(1);
    expect(svg).toMatch(/<g class="wm-place is-known is-here"[^>]*data-place="north_road"/);
    expect(svg).toMatch(/wm-road is-unknown/);
    expect(svg).toContain('>?</tspan>');
    expect(svg).not.toContain('Owl Roost');
  });

  it('draws the south gate road out of the bottom of the market, not as a second road north (D-235)', () => {
    const svg = mapSvg(worldMapView(world, story, game()));
    const road = svg.match(/data-road="[^"]*" d="M[\d.-]+,([\d.-]+)/);
    const market = svg.match(/data-place="eldoria_market">(?:<rect class="wm-ring"[^>]*>)?<rect class="wm-box" x="[\d.-]+" y="([\d.-]+)"/);
    expect(road && market).toBeTruthy();
    expect(Number(road![1])).toBeGreaterThanOrEqual(Number(market![1]) + 52); // starts at or under the box's bottom edge
    expect(svg).toContain('south gate');
  });

  it('escapes place names', () => {
    const svg = mapSvg({ nodes: [{ id: 'x', title: '<b>&"', x: 0, y: 0, known: true, here: false, sites: [], news: 0 }], links: [] });
    expect(svg).not.toContain('<b>');
    expect(svg).toContain('&#60;b&#62;&#38;&#34;');
  });
});
