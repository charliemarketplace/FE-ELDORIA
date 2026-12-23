/// <reference types="vite/client" />
/**
 * The minimap on the field (D-352): the plan of the current map with its exits, the party, people with news, and
 * chests open or not. Hidden things stay hidden.
 */
import { describe, expect, it } from 'vitest';
import { suggestedParty, startingBag } from '../src/rpg/character';
import { newGameState } from '../src/rpg/session';
import type { GameState } from '../src/rpg/types';
import { fillDefaults } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import { hasNews } from '../src/world/dialogue';
import { activeNpcs } from '../src/world/field';
import { buildWorld, ensureWorldFlags, withWorldFlags } from '../src/world/load';
import { minimapModel, minimapScale } from '../src/world/minimap';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);

function game(map: string, x: number, y: number, flags: Record<string, string | number | boolean> = {}): GameState {
  const members = suggestedParty();
  const st = newGameState(story, { seed: 5, party: { mode: 'custom', members, bag: startingBag(members) } });
  ensureWorldFlags(st.story, world);
  fillDefaults(story, st.story);
  st.world = { map, x, y, facing: 'down' };
  Object.assign(st.story.flags, flags);
  return st;
}

describe('minimap (D-352)', () => {
  it('has one square per map square and marks every exit and the party, the party last', () => {
    const st = game('north_road', 6, 8);
    const m = minimapModel(world, story, st)!;
    const map = world.maps.north_road;
    expect(m).toMatchObject({ map: 'north_road', w: map.tiles[0].length, h: map.tiles.length });
    expect(m.cells).toHaveLength(m.w * m.h);
    expect(m.marks.filter((k) => k.kind === 'exit')).toHaveLength(map.exits.length);
    expect(m.marks[m.marks.length - 1]).toEqual({ kind: 'party', x: 6, y: 8 });
  });

  it('shows a chest as closed, then open once its flag is set', () => {
    expect(minimapModel(world, story, game('north_road', 6, 8))!.marks).toContainEqual({ kind: 'chest', x: 12, y: 2 });
    expect(minimapModel(world, story, game('north_road', 6, 8, { north_road_chest: true }))!.marks).toContainEqual({ kind: 'chestOpen', x: 12, y: 2 });
  });

  it('marks each person with news, as the "!" on the field does', () => {
    const st = game('eldoria_market', 10, 12);
    const map = world.maps.eldoria_market;
    const expected = activeNpcs(map, st.story).filter((n) => hasNews(world, story, st, n.npc, map.id)).length;
    expect(expected).toBeGreaterThan(0);
    expect(minimapModel(world, story, st)!.marks.filter((k) => k.kind === 'news')).toHaveLength(expected);
  });

  it('shows the campfire, and nothing for an object whose condition does not hold', () => {
    const marks = minimapModel(world, story, game('north_road', 6, 8))!.marks;
    expect(marks).toContainEqual({ kind: 'camp', x: 4, y: 7 });
    // The goblin sign hides once the trail opens; signs are never marked.
    expect(marks.some((k) => k.x === 1 && k.y === 4 && k.kind !== 'exit')).toBe(false);
  });

  it('gives nothing for an unknown map, and keeps a big map near 132 pixels', () => {
    expect(minimapModel(world, story, game('nowhere', 0, 0))).toBeNull();
    expect(minimapScale(16, 12)).toBe(8);
    expect(minimapScale(30, 24)).toBe(4);
    expect(minimapScale(60, 50)).toBe(3);
  });
});
