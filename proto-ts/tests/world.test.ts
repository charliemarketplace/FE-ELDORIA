/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { newGameState, Session } from '../src/rpg/session';
import type { GameState, PartyMode, WorldPos } from '../src/rpg/types';
import { newState } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import {
  activeNpcs, adjacent, afterBattle, blockersFor, describeLoot, exitAt, exitTarget, interactTarget, openChest,
  parseField, passable, path, pathNextTo, spawnPos, step, terrainAt, triggerAt, walkable,
} from '../src/world/field';
import { buildWorld, loadWorld, withWorldFlags } from '../src/world/load';
import { TERRAINS, type World, type WorldMap } from '../src/world/types';
import { validateWorld } from '../src/world/validate';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const baseStory = buildStory(storyFiles);
const world = buildWorld(worldFiles);
const story = withWorldFlags(baseStory, world);

const session = (mode: PartyMode = 'custom'): Session =>
  new Session(newGameState(story, { seed: 7, party: { mode, members: [], bag: {} } }), story);

const MAPS = [
  'eldoria_market', 'north_road', 'gravewatch_approach', 'owl_roost', 'fortress_road',
  // The new field maps (D-353).
  'reedwater_crossing', 'mirefen_marsh', 'sealed_ruin', 'old_mine', 'hillfort_approach', 'bandit_woods', 'empty_hamlet',
];

describe('world data', () => {
  it('has the three field maps and a registry', () => {
    expect(Object.keys(world.maps).sort()).toEqual([...MAPS].sort());
    expect(Object.keys(world.npcs).length).toBeGreaterThanOrEqual(7);
    expect(loadWorld().maps.eldoria_market.title).toBe('Eldoria Market');
  });

  it('passes the world checker', () => {
    expect(validateWorld(world, baseStory)).toEqual([]);
  });

  it('gives every square of every map a legend terrain', () => {
    for (const m of Object.values(world.maps)) {
      const f = parseField(m);
      expect(f.cells.length).toBe(f.w * f.h);
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) expect(TERRAINS, `${m.id} ${x},${y}`).toContain(terrainAt(f, x, y));
    }
  });

  it('starts a new game on the market spawn', () => {
    const s = session();
    const m = world.maps[s.state.world.map];
    expect(spawnPos(m)).toEqual(s.state.world);
  });

  it('merges the field flags into the story with their defaults', () => {
    const st = newState(story);
    expect(st.flags.ford_cleared).toBe(false);
    expect(st.flags.north_road_chest).toBe(false);
  });
});

describe('walking', () => {
  it('blocks walls, water, trees, buildings and shrubs and turns the leader', () => {
    for (const m of Object.values(world.maps)) {
      const f = parseField(m);
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
        if (!walkable(f, x, y)) continue;
        for (const dir of ['up', 'down', 'left', 'right'] as const) {
          const to = step(f, { map: m.id, x, y, facing: 'up' }, dir);
          expect(to.facing).toBe(dir);
          const moved = to.x !== x || to.y !== y;
          expect(moved, `${m.id} ${x},${y} ${dir}`).toBe(walkable(f, to.x, to.y) && moved);
          if (!moved) {
            const t = terrainAt(f, x + (dir === 'left' ? -1 : dir === 'right' ? 1 : 0), y + (dir === 'up' ? -1 : dir === 'down' ? 1 : 0));
            expect(['wall', 'water', 'tree', 'building', 'shrub', undefined]).toContain(t);
          }
        }
      }
    }
  });

  it('stops at the market fountain and at an NPC', () => {
    const m = world.maps.eldoria_market;
    const f = parseField(m);
    expect(terrainAt(f, 9, 6)).toBe('water');
    expect(step(f, { map: m.id, x: 8, y: 6, facing: 'down' }, 'right')).toEqual({ map: m.id, x: 8, y: 6, facing: 'right' });
    const st = session().state.story;
    const block = blockersFor(m, st);
    expect(step(f, { map: m.id, x: 13, y: 7, facing: 'up' }, 'right', block)).toMatchObject({ x: 13, y: 7 }); // Veras at 14,7
    expect(step(f, { map: m.id, x: 13, y: 7, facing: 'up' }, 'right')).toMatchObject({ x: 14, y: 7 });
  });

  it('tap-to-walk reaches a square next to every NPC and object from the spawn', () => {
    for (const mode of ['custom', 'haterades'] as const) {
      const st = session(mode).state.story;
      st.flags.ford_cleared = true;
      for (const m of Object.values(world.maps)) {
        const f = parseField(m);
        const block = blockersFor(m, st);
        const start = spawnPos(m);
        for (const t of [...activeNpcs(m, st), ...m.objects]) {
          const p = pathNextTo(f, start, t, block);
          expect(p, `${m.id} ${t.id}`).not.toBeNull();
          let at = { x: start.x, y: start.y };
          for (const sq of p!) {
            expect(adjacent(at, sq)).toBe(true);
            expect(passable(f, sq.x, sq.y, block)).toBe(true);
            at = sq;
          }
          expect(adjacent(at, t)).toBe(true);
        }
      }
    }
  });

  it('finds no path into water or onto an NPC', () => {
    const m = world.maps.eldoria_market;
    const f = parseField(m);
    const block = blockersFor(m, session().state.story);
    expect(path(f, spawnPos(m), { x: 9, y: 6 }, block)).toBeNull();
    expect(path(f, spawnPos(m), { x: 14, y: 7 }, block)).toBeNull();
    expect(path(f, spawnPos(m), { x: 10, y: 12 }, block)).toEqual([]);
    expect(path(f, spawnPos(m), { x: 10, y: 10 }, block)).toEqual([{ x: 10, y: 11 }, { x: 10, y: 10 }]);
  });

  it('finds the NPC in front of the leader', () => {
    const m = world.maps.eldoria_market;
    const st = session().state.story;
    const t = interactTarget(m, st, { map: m.id, x: 13, y: 7, facing: 'right' });
    expect(t?.kind === 'npc' && t.npc.npc).toBe('veras');
    const o = interactTarget(m, st, { map: m.id, x: 13, y: 6, facing: 'right' });
    expect(o?.kind === 'object' && o.obj.kind).toBe('shop');
    expect(interactTarget(m, st, { map: m.id, x: 13, y: 7, facing: 'left' })).toBeNull();
  });

  it('has the Tutorial Arena gate on the market, always there, three squares east of the start and in front of a party walking east', () => {
    const m = world.maps.eldoria_market;
    const st = session().state.story;
    const gate = m.objects.find((o) => o.kind === 'arena')!;
    expect(gate).toMatchObject({ id: 'arena_gate', name: 'Tutorial Arena', label: true, x: 13, y: 12 });
    expect(gate.when).toBeUndefined();
    const start = spawnPos(m, 'start');
    expect([gate.x - start.x, gate.y - start.y]).toEqual([3, 0]);
    const t = interactTarget(m, st, { map: m.id, x: 12, y: 12, facing: 'right' });
    expect(t?.kind === 'object' && t.obj.id).toBe('arena_gate');
  });
});

describe('exits', () => {
  it('every exit lands on a walkable spawn, and the way back leads home', () => {
    for (const m of Object.values(world.maps)) {
      for (const e of m.exits) {
        const there: WorldPos = exitTarget(world, e);
        const tm = world.maps[there.map];
        const tf = parseField(tm);
        expect(walkable(tf, there.x, there.y)).toBe(true);
        expect(exitAt(tm, there.x, there.y)).toBeNull();
        // Walk to the nearest exit back to where we came from, take it, and land next to the exit we used.
        const backs = tm.exits.filter((b) => b.to === m.id);
        expect(backs.length, `${tm.id} has no way back to ${m.id}`).toBeGreaterThan(0);
        const route = backs.map((b) => ({ b, p: path(tf, there, b) })).filter((r) => r.p).sort((a, b) => a.p!.length - b.p!.length)[0];
        expect(route).toBeDefined();
        const home = exitTarget(world, route.b);
        expect(home.map).toBe(m.id);
        const near = m.exits.filter((x) => x.to === tm.id).some((x) => Math.abs(x.x - home.x) + Math.abs(x.y - home.y) <= 1);
        expect(near, `${m.id} exit ${e.id}`).toBe(true);
      }
    }
  });
});

describe('NPC placement', () => {
  it('shows the Haterades as rivals in the market only in custom mode', () => {
    const custom = activeNpcs(world.maps.eldoria_market, session('custom').state.story).map((n) => n.npc);
    const premade = activeNpcs(world.maps.eldoria_market, session('haterades').state.story).map((n) => n.npc);
    expect(custom).toEqual(expect.arrayContaining(['tamsin', 'gorza']));
    expect(premade).not.toContain('tamsin');
    expect(premade).not.toContain('gorza');
    expect(activeNpcs(world.maps.north_road, session('haterades').state.story).map((n) => n.npc)).toEqual(['oswin']);
  });

  it('has at least three NPCs that recur on more than one map', () => {
    const maps = new Map<string, Set<string>>();
    for (const m of Object.values(world.maps)) for (const n of m.npcs) {
      if (!maps.has(n.npc)) maps.set(n.npc, new Set());
      maps.get(n.npc)!.add(m.id);
    }
    expect([...maps.values()].filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(3);
  });
});

describe('Gravewatch Ford trigger', () => {
  it('starts the battle on the bridge until the party wins, then Veras camps there', () => {
    const s = session();
    const m = world.maps.gravewatch_approach;
    expect(triggerAt(m, s.state, 7, 1)?.battle).toBe('gravewatch_ford');
    expect(triggerAt(m, s.state, 7, 2)).toBeNull();
    expect(activeNpcs(m, s.state.story).map((n) => n.npc)).not.toContain('veras');
    expect(afterBattle(s, world, 'gravewatch_ford', false)).toBe(true);
    expect(s.state.story.flags.ford_cleared).toBe(false);
    afterBattle(s, world, 'gravewatch_ford', true);
    expect(s.state.story.flags.ford_cleared).toBe(true);
    expect(triggerAt(m, s.state, 7, 1)).toBeNull();
    expect(triggerAt(m, s.state, 8, 1)).toBeNull();
    expect(activeNpcs(m, s.state.story).map((n) => n.npc)).toContain('veras');
  });

  it('a once trigger stops after a recorded win', () => {
    const s = session();
    const st: GameState = s.state;
    st.victories.gravewatch_ford = 1;
    expect(triggerAt(world.maps.gravewatch_approach, st, 7, 1)).toBeNull();
  });

  it('the road from the market spawn reaches the ford on foot', () => {
    const m = world.maps.gravewatch_approach;
    const f = parseField(m);
    expect(path(f, spawnPos(m), { x: 7, y: 1 }, blockersFor(m, session().state.story))).not.toBeNull();
  });
});

describe('chests', () => {
  it('a chest gives its loot once', () => {
    const s = session();
    const chest = world.maps.north_road.objects.find((o) => o.kind === 'chest')!;
    const gold = s.gold;
    const loot = openChest(s, chest);
    expect(loot).toEqual({ gold: 40, items: { potionCureLight: 1 } });
    expect(describeLoot(loot!)).toBe('40 gp, 1 potion cure light');
    expect(s.gold).toBe(gold + 40);
    expect(s.state.party.bag.potionCureLight).toBe(1);
    expect(s.state.story.flags.north_road_chest).toBe(true);
    expect(openChest(s, chest)).toBeNull();
    expect(s.gold).toBe(gold + 40);
  });
});

describe('the checker catches mistakes', () => {
  const broken = (patch: (m: WorldMap, w: World) => void): string[] => {
    const w: World = structuredClone(world);
    patch(w.maps.north_road, w);
    return validateWorld(w, baseStory);
  };
  it('uneven rows and unknown characters', () => {
    expect(broken((m) => { m.tiles[2] = m.tiles[2] + '.'; }).join('\n')).toMatch(/row 2 is 15 wide/);
    expect(broken((m) => { m.tiles[2] = 'T....?==.....T'; }).join('\n')).toMatch(/"\?", which is not in the legend/);
  });
  it('NPCs on walls, exits to nowhere, unreachable NPCs', () => {
    // Row 4 opens west onto the goblin trail (Act 2), so the wall test uses row 3.
    expect(broken((m) => { m.npcs[0].x = 0; m.npcs[0].y = 3; }).join('\n')).toMatch(/npc oswin: square 0,3 is not walkable/);
    expect(broken((m) => { m.exits[0].to = 'atlantis'; }).join('\n')).toMatch(/unknown map "atlantis"/);
    expect(broken((m) => { m.exits[0].spawn = 'nope'; }).join('\n')).toMatch(/has no spawn "nope"/);
    expect(broken((m) => { m.tiles[10] = 'T~~~~~~~~~~~~T'; }).join('\n')).toMatch(/cannot be reached on foot/);
    expect(broken((m) => { m.npcs[1].id = 'oswin'; }).join('\n')).toMatch(/duplicate id/);
  });
  it('unknown flags, choices, shops, battles and dialogue nodes, and loops', () => {
    expect(broken((_, w) => {
      const opt = w.dialogues.owl_nest.nodes.find((n) => n.id === 'nest')!.options!.find((o) => o.text.includes('DC 17'))!;
      (opt.effects![0] as { check: { dc: number } }).check.dc = 2;
    }).join('\n')).toMatch(/must say "\(Move Silently check, DC 2\)"/);
    expect(broken((m) => { m.triggers.push({ id: 't', x: 6, y: 3, battle: 'moon_base' }); }).join('\n')).toMatch(/unknown battle "moon_base"/);
    expect(broken((m) => { m.objects[1].flag = 'no_such_flag'; }).join('\n')).toMatch(/no_such_flag/);
    expect(broken((_m, w) => { w.dialogues.veras.nodes[0].options![0].opens = { shop: 'mall' }; }).join('\n')).toMatch(/unknown shop "mall"/);
    expect(broken((_m, w) => { w.dialogues.saldana.nodes[0].choice = 'nope'; }).join('\n')).toMatch(/unknown choice "nope"/);
    expect(broken((_m, w) => { w.dialogues.oswin.nodes[0].options![0].goto = 'nowhere'; }).join('\n')).toMatch(/goto unknown node "nowhere"/);
    expect(broken((_m, w) => {
      w.dialogues.oswin.nodes.push(
        { id: 'loop_a', root: true, when: { flag: 'ford_cleared', is: true }, lines: ['a'], options: [{ text: 'b', goto: 'loop_b' }] },
        { id: 'loop_b', lines: ['b'], options: [{ text: 'a', goto: 'loop_a' }] },
      );
    }).join('\n')).toMatch(/loop_a: loops/);
  });
});
