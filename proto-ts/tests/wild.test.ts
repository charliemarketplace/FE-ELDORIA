/// <reference types="vite/client" />
/**
 * Roaming foe groups and bandit ambushes (D-355). A group stands on a field map and attacks when the party steps into
 * its range (3 squares); a beaten group is gone; groups come at guild rank E or D. A bandit band steps out and asks for
 * its toll as the party comes onto its map: pay or fight.
 */
import { describe, expect, it } from 'vitest';
import { battleSetup, FIELD_BATTLES, mapFor } from '../src/rpg/battles';
import { startingBag, suggestedParty } from '../src/rpg/character';
import { newGameState } from '../src/rpg/session';
import type { GameState, Party } from '../src/rpg/types';
import { WILD, WILD_BATTLE_IDS, wildCount } from '../src/rpg/wild';
import { fillDefaults } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import { activeNpcs, foeGroups, squaresApart, triggerAt } from '../src/world/field';
import { buildWorld, ensureWorldFlags, withWorldFlags } from '../src/world/load';
import { minimapModel } from '../src/world/minimap';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);
const party = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};
function game(rank = 'E'): GameState {
  const st = newGameState(story, { seed: 3, party: party() });
  ensureWorldFlags(st.story, world);
  fillDefaults(story, st.story);
  st.story.flags.guild_rank = rank;
  return st;
}
const groups = () => Object.values(world.maps).flatMap((m) => m.triggers.filter((t) => t.near !== undefined).map((t) => ({ map: m, t })));

describe('roaming foe groups (D-355)', () => {
  it('there is one group for each roaming fight, two on each of the seven new maps', () => {
    const all = groups();
    expect(all.map((g) => g.t.battle).sort()).toEqual([...WILD_BATTLE_IDS].sort());
    const perMap = new Map<string, number>();
    for (const g of all) perMap.set(g.map.id, (perMap.get(g.map.id) ?? 0) + 1);
    expect([...perMap.values()]).toEqual(Array(7).fill(2));
    for (const g of all) expect(g.t).toMatchObject({ near: 3, once: true });
  });

  it('a group attacks on a step from outside its range to within 3 squares, not before and not again from inside', () => {
    const st = game();
    const m = world.maps.bandit_woods;
    const wolves = m.triggers.find((t) => t.id === 'wolves')!;
    const at = (dx: number) => ({ x: wolves.x + dx, y: wolves.y });
    expect(triggerAt(m, st, at(-3).x, at(-3).y, at(-4))?.battle).toBe('wild_woods_wolves');
    expect(triggerAt(m, st, at(-4).x, at(-4).y, at(-5))).toBeNull();
    expect(triggerAt(m, st, at(-2).x, at(-2).y, at(-3))).toBeNull(); // already in range: the party can walk away
    expect(triggerAt(m, st, at(-3).x, at(-3).y)).toBeNull(); // no step (arriving on the map)
  });

  it('a beaten group is gone from the map, the minimap and the triggers', () => {
    const st = game();
    const m = world.maps.bandit_woods;
    expect(foeGroups(m, st).map((t) => t.id)).toEqual(['wolves', 'worgs']);
    expect(minimapModel(world, story, { ...st, world: { map: 'bandit_woods', x: 8, y: 1, facing: 'down' } })!.marks.filter((k) => k.kind === 'foe')).toHaveLength(2);
    st.victories.wild_woods_wolves = 1;
    expect(foeGroups(m, st).map((t) => t.id)).toEqual(['worgs']);
  });

  it('groups come at guild rank E on the near maps and rank D on the far ones', () => {
    expect(foeGroups(world.maps.bandit_woods, game('F'))).toEqual([]);
    expect(foeGroups(world.maps.bandit_woods, game('E'))).toHaveLength(2);
    expect(foeGroups(world.maps.old_mine, game('E'))).toEqual([]);
    expect(foeGroups(world.maps.old_mine, game('D'))).toHaveLength(2);
  });

  it('no group stands within its range of a spawn or an exit, so the party never arrives in a fight', () => {
    for (const { map, t } of groups()) {
      for (const p of [...map.spawns, ...map.exits]) expect(squaresApart(t, p), `${map.id} ${t.id} ${p.id}`).toBeGreaterThan(t.near!);
    }
  });

  it('each fight is a field battle on the road ambush map, with foes on open squares and sizes that follow the party', () => {
    for (const id of WILD_BATTLE_IDS) {
      expect(FIELD_BATTLES[id]?.title, id).toBe(WILD[id].title);
      const map = mapFor(id);
      const setup = battleSetup(id, party(), 'normal');
      const foes = setup.filter((s) => s.def.side === 'monsters');
      expect(foes).toHaveLength(wildCount(id, 4, 'normal'));
      for (const f of foes) expect(map.passable(f.pos), `${id} ${f.def.id}`).toBe(true);
      expect(wildCount(id, 4, 'story')).toBeLessThanOrEqual(wildCount(id, 4, 'normal'));
    }
    expect(wildCount('wild_mirefen_crocodile', 4, 'hard')).toBe(1);
    expect(wildCount('wild_mine_kobolds', 4, 'hard')).toBe(7);
  });

  it('kobolds, gnolls and orcs carry a few coins; beasts and the undead carry nothing', () => {
    const purse = (id: string) => battleSetup(id, party(), 'normal').find((s) => s.def.side === 'monsters')!.purse;
    expect(purse('wild_mine_kobolds')?.gold).toBe(2);
    expect(purse('wild_reedwater_gnolls')?.gold).toBe(5);
    expect(purse('wild_woods_wolves')).toBeUndefined();
    expect(purse('wild_ruin_skeletons')).toBeUndefined();
  });
});

describe('bandit ambush (D-355)', () => {
  it('each road band is an ambush, and its talk asks to pay or fight with no way to walk away', () => {
    for (const [map, npc] of [['north_road', 'road_bandits'], ['gravewatch_approach', 'approach_bandits'], ['fortress_road', 'fortress_bandits']] as const) {
      expect(world.maps[map].npcs.find((n) => n.id === npc)?.ambush, npc).toBe(true);
      const root = world.dialogues[npc].nodes.find((n) => n.root)!;
      expect(root.lines[0], npc).toMatch(/block the road/);
      expect(root.options!.map((o) => o.text)).toEqual([expect.stringMatching(/^Pay the toll/), 'Fight them.']);
    }
  });

  it('the band is there to ambush only while it waits: once paid it is gone', () => {
    const st = game('E');
    st.story.flags.ford_cleared = true;
    expect(activeNpcs(world.maps.north_road, st.story).some((n) => n.ambush)).toBe(true);
    st.story.flags.bandits_north_road = 'paid';
    expect(activeNpcs(world.maps.north_road, st.story).some((n) => n.ambush)).toBe(false);
  });
});
