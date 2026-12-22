/// <reference types="vite/client" />
/**
 * Act 2, The Stolen Fortress (story/quests.yaml stolen_fortress, D-340): Lyra's job, the goblin trail, the dying goblin,
 * the two ways into the yard, the yard and keep fights, Whereza as a guest, the cutscenes, the chief choice and the
 * end screen. Every branch runs through the YAML story and the field data.
 */
import { describe, expect, it } from 'vitest';
import { battleAftermath } from '../src/rpg/aftermath';
import { battleResultLines, FIELD_BATTLES, mapFor, startFieldBattle } from '../src/rpg/battles';
import { endScreenDue, endSummary } from '../src/rpg/ending';
import { startingBag, suggestedParty } from '../src/rpg/character';
import { chiefHp, fortressCount, wherezaDef, WHEREZA_ID } from '../src/rpg/fortress';
import { newGameState, Session } from '../src/rpg/session';
import type { Party } from '../src/rpg/types';
import { worldMapView } from '../src/rpg/worldMap';
import {
  FORTRESS_KEEP, FORTRESS_YARD, KEEP_HERO_SQUARES, YARD_GATE_HERO_SQUARES, YARD_MONSTER_GATE, YARD_SUPPLY_HERO_SQUARES,
} from '../src/data/fortress';
import { footprint, reachable, type Pos } from '../src/rules/grid';
import { apply, choose, currentGoal, test } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import type { Effect } from '../src/story/types';
import { startDialogue, type DialogueRun } from '../src/world/dialogue';
import { activeNpcs, activeObjects, exitAt } from '../src/world/field';
import { buildWorld, withWorldFlags } from '../src/world/load';
import { battlesReachable } from '../src/world/reach';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);

const party = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};
const session = (): Session => new Session(newGameState(story, { seed: 7, party: party() }), story);
type V = string | number | boolean;
const set = (s: Session, flags: Record<string, V>) => s.update((st) => apply(story, st.story, [{ set: flags }], () => 10));
const flag = (s: Session, f: string) => s.state.story.flags[f];
const quest = (s: Session) => s.state.story.quests.stolen_fortress;
const goal = (s: Session) => currentGoal(story.quests.find((q) => q.id === 'stolen_fortress')!, s.state.story)?.id;

const actions = (s: Session) => ({
  effects: (e: Effect[]) => s.update((st) => apply(story, st.story, e, () => 10)),
  choose: (choiceId: string, optionId: string) => s.update((st) => choose(story, st.story, choiceId, optionId, () => 10)),
});
function talk(s: Session, npc: string, place: string, picks: string[] = []): DialogueRun {
  const run = startDialogue(world, story, s.state, npc, place, actions(s));
  for (const p of picks) {
    const opt = run.node?.options.find((o) => o.text.startsWith(p));
    if (!opt) throw new Error(`no option "${p}" in ${run.node?.id}: ${run.node?.options.map((o) => o.text).join(' | ')}`);
    run.choose(opt.index);
  }
  return run;
}

/** Play a cutscene the way the panel does: each line's condition read as the scene goes; picks answer its choices. */
function play(s: Session, id: string, picks: Record<string, string> = {}): string[] {
  const scene = story.cutscenes.find((c) => c.id === id)!;
  const out: string[] = [];
  for (const line of scene.lines) {
    if (!test(line.when, s.state.story)) continue;
    if ('stage' in line) out.push(line.stage);
    else if ('say' in line) out.push(`${line.say.who}: ${line.say.text}`);
    else if ('do' in line) s.update((st) => apply(story, st.story, line.do, () => 10));
    else if ('choice' in line && picks[line.choice]) s.update((st) => choose(story, st.story, line.choice, picks[line.choice], () => 10));
  }
  return out;
}

/** A party with rank D, the boy helped, and Lyra's job. */
function onTheJob(extra: Record<string, V> = {}): Session {
  const s = session();
  set(s, { ford_cleared: true, trials_done: 5, guild_rank: 'D', lost_boy: 'helped', ...extra });
  s.update((st) => apply(story, st.story, [], () => 10));
  talk(s, 'lyra', 'eldoria_market', ["We'll take the job"]);
  return s;
}

/** Win a fortress fight: the story map's battle_won runs through the aftermath, as in play. */
function win(s: Session, id: 'fortress_yard' | 'fortress_keep', mapActions: string[] = []): Session {
  const b = startFieldBattle(id, s.state.party, 'normal', 1, { mapActions });
  for (const u of b.units) if (u.side !== 'haterades') u.down = true;
  const r = battleAftermath(s.state, story, world, id, 'haterades', b);
  return new Session(r.state, story);
}

describe('the maps', () => {
  it('every open square of the yard and the keep can be reached from the party start, doors counted as open', () => {
    for (const [map, start] of [[FORTRESS_YARD, YARD_GATE_HERO_SQUARES[0]], [FORTRESS_KEEP, KEEP_HERO_SQUARES[0]]] as const) {
      const open = map.clone();
      for (const p of open.squares()) if (open.terrainId(p) === 'doorClosed') open.setTerrain(p, 'doorOpen');
      const got = reachable(open, start, 999, () => null);
      const missed = [...open.squares()].filter((p) => open.passable(p) && !(p.x === start.x && p.y === start.y) && !got.has(`${p.x},${p.y}`));
      expect(missed.map((p) => `${map.name} ${p.x},${p.y}`)).toEqual([]);
    }
  });

  it('the supply door puts the party in the storeroom, behind the yard door, and the front gate on the road', () => {
    for (const p of YARD_SUPPLY_HERO_SQUARES) expect(p.x <= 3 && p.y <= 3, `${p.x},${p.y}`).toBe(true);
    for (const p of YARD_GATE_HERO_SQUARES) expect(p.y).toBeGreaterThanOrEqual(14);
    expect(FORTRESS_YARD.terrainId({ x: 4, y: 2 })).toBe('doorClosed');
    expect(FORTRESS_YARD.terrainId({ x: 9, y: 13 })).toBe('doorClosed');
    for (const p of YARD_MONSTER_GATE) expect(FORTRESS_YARD.terrain(p).high).toBe(true);
  });

  it('the ogre fits its 2 x 2 space by the dais, and fits through the hall gaps', () => {
    const b = startFieldBattle('fortress_keep', party(), 'normal', 1);
    const ogre = b.units.find((u) => u.id === 'ogre')!;
    expect(ogre.size).toBe('large');
    for (const p of footprint(ogre.pos, 2)) expect(FORTRESS_KEEP.passable(p), `${p.x},${p.y}`).toBe(true);
  });

  it('each fight is on its own map', () => {
    expect(mapFor('fortress_yard').name).toBe('Fortress Yard');
    expect(mapFor('fortress_keep').name).toBe('Inner Keep');
  });
});

describe('the foes', () => {
  it('through the supply door, the yard goblins hold their places; through the gate, they come at once', () => {
    const sneak = startFieldBattle('fortress_yard', party(), 'normal', 1, { mapActions: ['enter_by_supply_door'] });
    const loud = startFieldBattle('fortress_yard', party(), 'normal', 1);
    const foes = (b: typeof sneak) => b.units.filter((u) => u.side !== 'haterades');
    expect(foes(sneak).every((u) => (u.guardsWithin ?? 0) > 0)).toBe(true);
    expect(foes(loud).every((u) => !u.guardsWithin)).toBe(true);
    expect(sneak.units.find((u) => u.id.startsWith('hero'))!.pos.y).toBeLessThanOrEqual(3);
  });

  it('an alerted keep has two more hobgoblins and an awake ogre and chief', () => {
    const calm = startFieldBattle('fortress_keep', party(), 'normal', 1);
    const ready = startFieldBattle('fortress_keep', party(), 'normal', 1, { mapActions: ['keep_alerted'] });
    expect(ready.units.length - calm.units.length).toBe(2);
    expect(calm.units.find((u) => u.id === 'ogre')!.guardsWithin).toBe(3);
    expect(ready.units.find((u) => u.id === 'ogre')!.guardsWithin).toBeUndefined();
    expect(ready.units.find((u) => u.id === 'goblin_chief')!.guardsWithin).toBeUndefined();
  });

  it('counts scale with the party and the difficulty', () => {
    expect(fortressCount(9, 4, 'normal', 10, 2)).toBe(5);
    expect(fortressCount(9, 4, 'story', 10, 2)).toBe(3);
    expect(fortressCount(9, 4, 'hard', 10, 2)).toBe(7);
    expect(chiefHp(4, 'normal')).toBe(27);
    expect(chiefHp(7, 'normal')).toBeGreaterThan(chiefHp(4, 'normal'));
  });

  it('Whereza joins as a guest on the party side, and only with the map action', () => {
    const w = wherezaDef();
    expect(w.side).toBe('haterades');
    expect(w.id).toBe(WHEREZA_ID);
    expect(w.spells?.length).toBeGreaterThan(0);
    const b = startFieldBattle('fortress_yard', party(), 'normal', 1, { mapActions: ['whereza_joins'] });
    expect(b.units.some((u) => u.id === WHEREZA_ID)).toBe(true);
    expect(startFieldBattle('fortress_keep', party(), 'normal', 1).units.some((u) => u.id === WHEREZA_ID)).toBe(false);
  });

  it('the result lines name the XP and the gold, and say where to go after a loss', () => {
    const b = startFieldBattle('fortress_yard', party(), 'normal', 1);
    expect(battleResultLines('fortress_yard', b, true).join(' ')).toMatch(/1500 XP.*600 gp/);
    expect(battleResultLines('fortress_keep', b, false).join(' ')).toMatch(/camp/);
    expect(FIELD_BATTLES.fortress_yard.storyMap).toBe('fortress_yard');
  });
});

describe('the job and the road', () => {
  it('rank D: Lyra gives the job and a scry tag, and the quest goes active', () => {
    const s = onTheJob();
    expect(flag(s, 'fortress_job')).toBe(true);
    expect(quest(s)).toBe('active');
    expect(goal(s)).toBe('to_fortress');
    expect(talk(s, 'lyra', 'eldoria_market').node!.id).toBe('fortress_going');
  });

  it('the goblin trail off the north road is shut until the party has the job', () => {
    const s = session();
    set(s, { guild_rank: 'D', lost_boy: 'helped' });
    const road = world.maps.north_road;
    expect(exitAt(road, 0, 4)?.to).toBe('fortress_road');
    expect(activeObjects(road, s.state.story).some((o) => o.id === 'fortress_trail')).toBe(true);
    const t = onTheJob();
    expect(activeObjects(road, t.state.story).some((o) => o.id === 'fortress_trail')).toBe(false);
  });

  it('a party that rushed for the boy at rank F has the quest, but Lyra and the trail wait for rank D', () => {
    const s = session();
    set(s, { lost_boy: 'rushed' });
    s.update((st) => apply(story, st.story, [{ quest: { stolen_fortress: 'active' } }], () => 10));
    expect(goal(s)).toBe('rank_f');
    expect(activeObjects(world.maps.north_road, s.state.story).some((o) => o.id === 'fortress_trail')).toBe(true);
  });

  it('Whereza asks to come once the party has the job, and leaves the market when he does', () => {
    const s = onTheJob();
    const run = talk(s, 'lost_boy', 'eldoria_market');
    expect(run.node!.id).toBe('come_along');
    run.choose(run.node!.options.find((o) => o.choice?.option === 'join')!.index);
    expect(flag(s, 'whereza')).toBe('joined');
    expect(activeNpcs(world.maps.eldoria_market, s.state.story).some((n) => n.npc === 'lost_boy')).toBe(false);
    expect(activeNpcs(world.maps.fortress_road, s.state.story).some((n) => n.npc === 'lost_boy')).toBe(true);
  });

  it('a party that ignored the boy is not asked', () => {
    const s = onTheJob({ lost_boy: 'ignored' });
    expect(talk(s, 'lost_boy', 'eldoria_market').node!.id).toBe('ignored');
  });

  it('the dying goblin tells of the supply door for water, and the door shows', () => {
    const s = onTheJob();
    const road = world.maps.fortress_road;
    expect(activeNpcs(road, s.state.story).some((n) => n.id === 'supply_door')).toBe(false);
    const run = talk(s, 'dying_goblin', 'fortress_road', ['Give him water', 'Did you see a woman']);
    expect(run.node!.lines.join(' ')).toMatch(/cells by the yard/);
    run.choose(run.node!.options[0].index);
    expect(flag(s, 'supply_door')).toBe(true);
    expect(activeNpcs(road, s.state.story).some((n) => n.id === 'supply_door')).toBe(true);
  });

  it('the goblin knows when the mother was moved into the keep', () => {
    const s = onTheJob({ mother_clock: 2 });
    const run = talk(s, 'dying_goblin', 'fortress_road', ['Give him water', 'Did you see a woman']);
    expect(run.node!.lines.join(' ')).toMatch(/into the keep/);
  });

  it('the gate and the supply door each start the yard fight and record the way in', () => {
    const a = onTheJob();
    expect(talk(a, 'fortress_gate', 'fortress_road', ['Break in']).node).toBeNull();
    expect(flag(a, 'fortress_entry')).toBe('gate');
    expect(a.state.story.battles.at(-1)).toBe('fortress_yard');
    const b = onTheJob({ supply_door: true });
    talk(b, 'supply_door', 'fortress_road', ['Go in through']);
    expect(flag(b, 'fortress_entry')).toBe('supply');
  });

  it('both fights can be reached on foot from a new game', () => {
    const got = battlesReachable(story, world);
    expect(got).toContain('fortress_yard');
    expect(got).toContain('fortress_keep');
  });
});

describe('the fights and the scenes', () => {
  it('a hero on the cracked ring throws the scry tag, once', () => {
    const s = onTheJob();
    const yard = story.maps.find((m) => m.id === 'fortress_yard')!;
    const t = yard.triggers.find((x) => x.on === 'unit_enters_zone' && x.target === 'monster_gate')!;
    s.update((st) => apply(story, st.story, t.do, () => 10));
    expect(flag(s, 'scry_tags')).toBe(1);
    expect(test(t.when, s.state.story)).toBe(false);
  });

  it('helped boy, mother in the outer cells: the yard frees her, the keep is calm, and the chief is the last choice', () => {
    let s = onTheJob({ whereza: 'joined' });
    s = win(s, 'fortress_yard', ['whereza_joins']);
    expect(flag(s, 'fortress_yard')).toBe(true);
    expect(s.state.story.cutscenes.at(-1)).toBe('fortress_yard_taken');
    const lines = play(s, 'fortress_yard_taken').join('\n');
    expect(lines).toMatch(/scry tag/);
    expect(lines).toMatch(/know her from the boy's words/);
    expect(flag(s, 'whoseya')).toBe('freed');
    expect(flag(s, 'scry_tags')).toBe(1);
    expect(goal(s)).toBe('keep_chief');
    const road = world.maps.fortress_road;
    expect(activeNpcs(road, s.state.story).map((n) => n.id)).toEqual(expect.arrayContaining(['keep_door', 'whoseya']));
    expect(activeNpcs(road, s.state.story).some((n) => n.id === 'fortress_gate')).toBe(false);
    s = win(s, 'fortress_keep');
    const gold = Number(flag(s, 'gold'));
    play(s, 'keep_taken', { goblin_chief: 'slay' });
    expect(flag(s, 'goblin_chief')).toBe('slain');
    expect(Number(flag(s, 'gold'))).toBe(gold + 300);
    expect(s.state.story.cutscenes).toContain('mamama_hall');
    const hall = play(s, 'mamama_hall').join('\n');
    expect(hall).toMatch(/never been wrong/);
    expect(flag(s, 'mamama_counsel')).toBe(true);
    expect(flag(s, 'guild_rank')).toBe('C');
    expect(quest(s)).toBe('done');
    expect(endScreenDue(s.state.story.flags)).toBe('fortress');
    expect(endSummary(s.state).title).toBe('Rank C');
    expect(endSummary(s.state).lines.join(' ')).toMatch(/killed the goblin chief/);
    expect(talk(s, 'lyra', 'eldoria_market').node!.id).toBe('rank_c');
  });

  it('mother moved into the keep: the yard cells hold others, and she is freed after the keep', () => {
    let s = onTheJob({ mother_clock: 2 });
    s = win(s, 'fortress_yard');
    expect(play(s, 'fortress_yard_taken').join(' ')).toMatch(/carried her into the keep/);
    expect(flag(s, 'whoseya')).toBe('missing');
    expect(goal(s)).toBe('keep_mother');
    s = win(s, 'fortress_keep');
    play(s, 'keep_taken', { goblin_chief: 'take' });
    expect(flag(s, 'whoseya')).toBe('freed');
    expect(flag(s, 'goblin_chief')).toBe('taken');
    expect(s.state.story.cutscenes).toEqual(expect.arrayContaining(['chief_questioned', 'mamama_hall']));
    expect(play(s, 'chief_questioned').join(' ')).toMatch(/Equestrian border/);
  });

  it('a party that ignored the boy searches every cell, and the keep fight starts alerted', () => {
    let s = onTheJob({ lost_boy: 'ignored' });
    s = win(s, 'fortress_yard');
    expect(play(s, 'fortress_yard_taken').join(' ')).toMatch(/open every one/);
    const keep = story.maps.find((m) => m.id === 'fortress_keep')!;
    const start = keep.triggers.filter((t) => t.on === 'battle_start' && test(t.when, s.state.story)).flatMap((t) => t.do);
    expect(start).toContainEqual({ map: 'keep_alerted' });
  });

  it('the world map shows the fortress and its two fights', () => {
    let s = onTheJob();
    s.state.world.map = 'fortress_road';
    let node = worldMapView(world, story, s.state).nodes.find((n) => n.id === 'fortress_road')!;
    expect(node.sites.map((x) => x.status)).toEqual(['Goblins hold it']);
    s = win(s, 'fortress_yard');
    s.state.world.map = 'fortress_road';
    node = worldMapView(world, story, s.state).nodes.find((n) => n.id === 'fortress_road')!;
    expect(node.sites.map((x) => x.status)).toEqual(['Taken', 'The chief is inside']);
  });
});

/** Every square in a list is open ground on the map. */
const allOpen = (map: typeof FORTRESS_YARD, ps: Pos[]) => ps.every((p) => map.passable(p));
describe('start squares', () => {
  it('every start square is open and different', () => {
    for (const [map, ps] of [[FORTRESS_YARD, YARD_GATE_HERO_SQUARES], [FORTRESS_YARD, YARD_SUPPLY_HERO_SQUARES], [FORTRESS_KEEP, KEEP_HERO_SQUARES]] as const) {
      expect(allOpen(map, ps)).toBe(true);
      expect(new Set(ps.map((p) => `${p.x},${p.y}`)).size).toBe(ps.length);
      expect(ps.length).toBeGreaterThanOrEqual(7);
    }
  });
});
