/// <reference types="vite/client" />
/**
 * Fixes from the PR 38 review: story text that did not match the state, dead ends, the end screen and the
 * mummy fight in the story path. Each test names the review item it covers.
 */
import { describe, expect, it } from 'vitest';
import { FIELD_BATTLES, battleSetup, mummyHp, startFieldBattle } from '../src/rpg/battles';
import { endScreenDue, endSummary, fieldBeat } from '../src/rpg/ending';
import { questsByStatus } from '../src/rpg/journal';
import { COST_PER_LEVEL } from '../src/rpg/respec';
import { newGameState, Session } from '../src/rpg/session';
import { premadeParty, startingBag, suggestedParty } from '../src/rpg/character';
import type { Party, PartyMode } from '../src/rpg/types';
import { apply, choose, promptFor, sceneLines, sceneSpeakers } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import type { Effect } from '../src/story/types';
import { DialogueRun, startDialogue } from '../src/world/dialogue';
import { activeNpcs, activeObjects, exitAt, exitTarget, parseField, path, blockersFor, spawnPos, triggerAt } from '../src/world/field';
import { buildWorld, withWorldFlags } from '../src/world/load';
import { battlesReachable, mapsFrom, questDeadEnds } from '../src/world/reach';
import { validateWorld } from '../src/world/validate';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const baseStory = buildStory(storyFiles);
const story = withWorldFlags(baseStory, world);

const party = (mode: PartyMode): Party => {
  if (mode === 'haterades') return { mode, members: premadeParty(), bag: {} };
  const members = suggestedParty();
  return { mode, members, bag: startingBag(members) };
};
const session = (mode: PartyMode = 'custom'): Session => new Session(newGameState(story, { seed: 5, party: party(mode) }), story);

/** Dialogue actions with a fixed d20, so skill checks are certain. */
const actions = (s: Session, roll = 10) => ({
  effects: (e: Effect[]) => s.update((st) => apply(story, st.story, e, () => roll)),
  choose: (c: string, o: string) => s.update((st) => choose(story, st.story, c, o, () => roll)),
});
function play(s: Session, npc: string, place: string, picks: string[], roll = 10): DialogueRun {
  const run = startDialogue(world, story, s.state, npc, place, actions(s, roll));
  for (const p of picks) {
    const opt = run.node?.options.find((o) => o.text.startsWith(p));
    if (!opt) throw new Error(`no option "${p}" in ${run.node?.id}: ${run.node?.options.map((o) => o.text).join(' | ')}`);
    run.choose(opt.index);
  }
  return run;
}
const set = (s: Session, flags: Record<string, string | number | boolean>) => s.update((st) => Object.assign(st.story.flags, flags));

describe('1a: Tamsin on the North Road matches the duel result', () => {
  const road = (result: string | null, extra: Record<string, string | boolean> = {}) => {
    const s = session();
    play(s, 'tamsin', 'eldoria_market', ["We'll see"]);
    if (result) set(s, { theodogre_case: 'witnessed', duel_result: result });
    set(s, extra);
    return startDialogue(world, story, s.state, 'tamsin', 'north_road', actions(s)).node!;
  };

  it('after a won duel she does not claim the Haterades won', () => {
    const n = road('won');
    expect(n.id).toBe('road_followed');
    expect(n.lines.join(' ')).not.toMatch(/We beat you/);
    expect(n.lines.join(' ')).toMatch(/lucky/i);
  });

  it('after a lost duel she says they beat you', () => {
    expect(road('lost').lines).toContain('We beat you once. We can do it again.');
  });

  it('with no duel yet, or none at all, she says neither', () => {
    const waiting = road(null, { theodogre_case: 'witnessed' }).lines.join(' ');
    expect(waiting).not.toMatch(/beat you|lucky/i);
    expect(waiting).toMatch(/duel/i);
    const walked = road(null, { theodogre_case: 'walked_free' }).lines.join(' ');
    expect(walked).not.toMatch(/beat you|lucky/i);
  });
});

describe('1b: the Zone of Truth knows whose side the Haterades are on', () => {
  const zone = story.cutscenes.find((c) => c.id === 'zone_of_truth')!;
  const duel = story.choices.find((c) => c.id === 'duel_terms')!;

  it('a custom party sees Tamsin and Gorza join Theodogre', () => {
    const s = session('custom');
    const said = sceneSpeakers(zone, s.state.story);
    expect(said).toEqual(expect.arrayContaining(['tamsin', 'gorza']));
    const text = sceneLines(zone, s.state.story).map((l) => ('say' in l ? `${l.say.who}: ${l.say.text}` : 'stage' in l ? l.stage : ''));
    expect(text.join('\n')).toMatch(/tamsin: We will stand with him/);
    expect(text.join('\n')).toMatch(/Haterades push to the front/);
    expect(promptFor(duel, s.state.story)).toMatch(/Haterades join Theodogre/);
  });

  it('the Haterades party sees Theodogre stand alone, with Tamsin on the party side', () => {
    const s = session('haterades');
    const lines = sceneLines(zone, s.state.story);
    const said = lines.filter((l) => 'say' in l).map((l) => ('say' in l ? `${l.say.who}: ${l.say.text}` : ''));
    expect(said.join('\n')).not.toMatch(/We will stand with him/);
    expect(said.join('\n')).not.toMatch(/tamsin: We ask for exemption/);
    expect(said.join('\n')).toMatch(/theodogre: .*exemption from death/);
    const stage = lines.filter((l) => 'stage' in l).map((l) => ('stage' in l ? l.stage : '')).join(' ');
    expect(stage).not.toMatch(/Haterades push to the front/);
    expect(promptFor(duel, s.state.story)).not.toMatch(/Haterades join/);
  });

  it('Saldana and the duel terms do not set the Haterades party against itself', () => {
    const s = session('haterades');
    set(s, { theodogre_case: 'witnessed' });
    const n = startDialogue(world, story, s.state, 'saldana', 'eldoria_market', actions(s)).node!;
    expect(n.id).toBe('duel');
    expect(n.lines.join(' ')).not.toMatch(/Haterades stand with Theodogre/);
    expect(n.options.map((o) => o.choice?.option).filter(Boolean)).toContain('refuse_exemption_alone');
    play(s, 'saldana', 'eldoria_market', ['Refuse the exemption']);
    expect(s.state.story.flags.haterades_attitude).toBe('rival');
    expect(s.state.story.flags.duel_lethal).toBe(true);
    const c = session('custom');
    set(c, { theodogre_case: 'witnessed' });
    play(c, 'saldana', 'eldoria_market', ['Refuse the exemption']);
    expect(c.state.story.flags.haterades_attitude).toBe('hostile');
  });
});

describe('1c: Oriel quotes the price the code charges', () => {
  it('says the first rebuild is free and names the per-level price from respec.ts', () => {
    const s = session();
    const run = play(s, 'oriel', 'eldoria_market', ['What does it cost']);
    const text = run.node!.lines.join(' ');
    expect(text).toMatch(/first rebuild of each hero is free/i);
    expect(text).toContain(`${COST_PER_LEVEL} gold for each level`);
    expect(text).toContain(`${COST_PER_LEVEL * 3} gold`);
    expect(text).not.toMatch(/one hundred/i);
  });
});

describe('2a: the forge search', () => {
  const ask = (s: Session) => play(s, 'saldana', 'eldoria_market', ['Ask for time']);

  it('shows the forge only while the search is on', () => {
    const s = session();
    const forge = () => activeNpcs(world.maps.eldoria_market, s.state.story).some((n) => n.npc === 'forge_cellar');
    expect(forge()).toBe(false);
    ask(s);
    expect(s.state.story.quests.theodogre_forge).toBe('active');
    expect(forge()).toBe(true);
  });

  it('a good Search finds the contract, and Saldana takes it as evidence', () => {
    const s = session();
    ask(s);
    const run = play(s, 'forge_cellar', 'eldoria_market', ['Search the cellar'], 20);
    expect(run.node!.lines.join(' ')).toMatch(/contract/);
    expect(s.state.story.quests.theodogre_forge).toBe('done');
    expect(s.state.story.flags.theodogre_evidence).toBe(true);
    const n = startDialogue(world, story, s.state, 'saldana', 'eldoria_market', actions(s)).node!;
    expect(n.options.map((o) => o.choice?.option)).toContain('present_evidence');
  });

  it('a failed Search runs out the day; the case goes back to Saldana without evidence', () => {
    const s = session();
    ask(s);
    const run = play(s, 'forge_cellar', 'eldoria_market', ['Search the cellar'], 1);
    expect(run.node!.lines.join(' ')).toMatch(/sundown/i);
    expect(s.state.story.quests.theodogre_forge).toBe('failed');
    expect(s.state.story.flags.theodogre_evidence).toBe(false);
    const n = startDialogue(world, story, s.state, 'saldana', 'eldoria_market', actions(s)).node!;
    expect(n.options.map((o) => o.choice?.option).filter(Boolean)).toEqual(['second_witness', 'stay_out']);
    expect(activeNpcs(world.maps.eldoria_market, s.state.story).some((x) => x.npc === 'forge_cellar')).toBe(false);
  });
});

describe('2b and 2d: quests with no content are labelled, not left active', () => {
  it('the lost boy rush option says the fortress is not in this build, and the journal files it there', () => {
    const s = session();
    const run = startDialogue(world, story, s.state, 'lost_boy', 'eldoria_market', actions(s));
    const rush = run.node!.options.find((o) => o.choice?.option === 'rush')!;
    expect(rush.text).toMatch(/not in this build yet/i);
    run.choose(rush.index);
    const g = questsByStatus(story, s.state);
    expect(g.active.map((q) => q.id)).not.toContain('stolen_fortress');
    expect(g.later.map((q) => q.id)).toContain('stolen_fortress');
  });

  it('the Giant Owl Egg does not show as available with no way to start it', () => {
    const s = session();
    const g = questsByStatus(story, s.state);
    expect([...g.active, ...g.available].map((q) => q.id)).not.toContain('giant_owl_egg');
  });

  it('every quest a player can open has a reachable way to finish, or is labelled not in this build', () => {
    expect(questDeadEnds(story, world)).toEqual([]);
  });

  it('the dead-end check catches a quest with no finish', () => {
    const broken = { ...story, quests: story.quests.map((q) => (q.id === 'theodogre_forge' ? { ...q } : q)) };
    const noForge = { ...world, maps: { ...world.maps, eldoria_market: { ...world.maps.eldoria_market, npcs: world.maps.eldoria_market.npcs.filter((n) => n.npc !== 'forge_cellar') } } };
    expect(questDeadEnds(broken, noForge).join('\n')).toMatch(/theodogre_forge/);
  });

  it('refusing Saldana opens Return to Saldana, and she takes the job back', () => {
    const s = session();
    set(s, { theodogre_case: 'walked_free' });
    play(s, 'saldana', 'eldoria_market', ['Disagree']);
    expect(s.state.story.quests.return_to_saldana).toBe('available');
    const run = play(s, 'saldana', 'eldoria_market', ['We will take the job']);
    expect(s.state.story.quests.return_to_saldana).toBe('done');
    expect(run.node?.options.map((o) => o.choice?.option)).toContain('agree_alone');
  });
});

describe("2c: Saldana's job opens the south gate", () => {
  const market = world.maps.eldoria_market;
  const f = parseField(market);
  const gateExit = market.exits.find((e) => e.id === 'south_gate_w')!;

  it('the gate is barred until the job is answered, then the road leads to Gravewatch Approach', () => {
    const s = session();
    const start = spawnPos(market);
    expect(path(f, start, gateExit, blockersFor(market, s.state.story))).toBeNull();
    expect(activeObjects(market, s.state.story).find((o) => o.id === 'gate_sign')?.text).toMatch(/Closed/);
    set(s, { theodogre_case: 'walked_free' });
    play(s, 'saldana', 'eldoria_market', ['Take the job, but join no alliance']);
    expect(s.state.story.flags.gate_open).toBe(true);
    expect(path(f, start, gateExit, blockersFor(market, s.state.story))).not.toBeNull();
    expect(activeObjects(market, s.state.story).find((o) => o.id === 'gate_sign_open')?.text).toMatch(/open/i);
    expect(exitTarget(world, exitAt(market, gateExit.x, gateExit.y)!).map).toBe('gravewatch_approach');
  });

  it('the guild road is barred from the Approach side too while the gate is shut', () => {
    const s = session();
    const m = world.maps.gravewatch_approach;
    const fa = parseField(m);
    const back = m.exits.find((e) => e.to === 'eldoria_market')!;
    const from = spawnPos(m);
    expect(path(fa, from, back, blockersFor(m, s.state.story))).toBeNull();
    set(s, { gate_open: true });
    expect(path(fa, from, back, blockersFor(m, s.state.story))).not.toBeNull();
  });
});

describe('3: the end screen', () => {
  const flags = (f: Record<string, string | boolean>) => ({ ...newGameState(story, { seed: 1, party: party('custom') }).story.flags, ...f });

  it('is not due before the ford, and the crypt question comes first after it', () => {
    const s = session();
    expect(fieldBeat(s.state)).toBeNull();
    set(s, { ford_cleared: true });
    expect(fieldBeat(s.state)).toBeNull(); // the crypt scene plays where the door is
    s.state.world = { map: 'gravewatch_approach', x: 7, y: 1, facing: 'up' };
    expect(fieldBeat(s.state)).toEqual({ kind: 'cutscene', id: 'crypt_door' });
    s.state.pendingBattle = 'gravewatch_crypt';
    expect(fieldBeat(s.state)).toBeNull();
  });

  it('is due after the party leaves the crypt for later, or wins it, once each', () => {
    expect(endScreenDue(flags({ ford_cleared: true }))).toBeNull();
    expect(endScreenDue(flags({ ford_cleared: true, crypt_door: 'later' }))).toBe('ford');
    expect(endScreenDue(flags({ ford_cleared: true, crypt_door: 'later', end_shown: 'ford' }))).toBeNull();
    expect(endScreenDue(flags({ ford_cleared: true, crypt_door: 'entered' }))).toBeNull();
    expect(endScreenDue(flags({ ford_cleared: true, crypt_door: 'entered', crypt_cleared: true }))).toBe('crypt');
    expect(endScreenDue(flags({ ford_cleared: true, crypt_door: 'later', crypt_cleared: true, end_shown: 'ford' }))).toBe('crypt');
    expect(endScreenDue(flags({ ford_cleared: true, crypt_cleared: true, end_shown: 'crypt' }))).toBeNull();
  });

  it('sums up the duel, the choices and each hero level', () => {
    const s = session();
    set(s, { theodogre_case: 'witnessed', duel_result: 'won', theodogre_axe: 'sold', saldana_job: 'agreed', alliance: 'ironfist_vanguard', ford_cleared: true, crypt_door: 'later', lost_boy: 'helped' });
    const sum = endSummary(s.state);
    const text = sum.lines.join('\n');
    expect(text).toMatch(/won the honor duel/);
    expect(text).toMatch(/sold Theodogre's axe/);
    expect(text).toMatch(/Ironfist Vanguard/);
    expect(text).toMatch(/crypt.*later/i);
    expect(sum.heroes.map((h) => h.name)).toEqual(s.state.party.members.map((m) => m.name));
    expect(sum.heroes[0]).toMatchObject({ level: 3 });
    const lost = session('haterades');
    set(lost, { theodogre_case: 'walked_free' });
    expect(endSummary(lost.state).lines.join('\n')).toMatch(/No honor duel/);
  });
});

describe('4: the mummy fight is in the story path', () => {
  it('is a field battle with a story map that marks the crypt cleared', () => {
    const def = FIELD_BATTLES.gravewatch_crypt;
    expect(def.storyMap).toBe('gravewatch_crypt');
    const m = story.maps.find((x) => x.id === 'gravewatch_crypt')!;
    expect(m.triggers.some((t) => t.on === 'battle_won' && t.do.some((e) => 'set' in e && e.set.crypt_cleared === true))).toBe(true);
  });

  it('is reachable on foot from the market: ford first, then the crypt door', () => {
    expect([...mapsFrom(world, 'eldoria_market')]).toEqual(expect.arrayContaining(['north_road', 'gravewatch_approach']));
    const reach = battlesReachable(story, world, 'eldoria_market');
    expect(reach.has('gravewatch_ford')).toBe(true);
    expect(reach.has('gravewatch_crypt')).toBe(true);
    const s = session();
    const approach = world.maps.gravewatch_approach;
    expect(activeNpcs(approach, s.state.story).some((n) => n.npc === 'crypt_door')).toBe(false);
    set(s, { ford_cleared: true });
    expect(triggerAt(approach, s.state, 7, 1)).toBeNull();
    expect(activeNpcs(approach, s.state.story).some((n) => n.npc === 'crypt_door')).toBe(true);
    play(s, 'crypt_door', 'gravewatch_approach', ['Go into the crypt']);
    expect(s.state.story.battles).toContain('gravewatch_crypt');
    expect(s.state.story.flags.crypt_door).toBe('entered');
  });

  it('builds the SRD mummy against the party, scaled to party size like the ford', () => {
    for (const mode of ['custom', 'haterades'] as const) {
      const p = party(mode);
      const setup = battleSetup('gravewatch_crypt', p, 'normal');
      const foes = setup.filter((x) => x.def.side !== 'haterades');
      expect(foes.map((x) => x.def.race)).toEqual(['Mummy']);
      expect(foes[0].def.hp).toBe(mummyHp(p.members.length, 'normal'));
      const b = startFieldBattle('gravewatch_crypt', p, 'normal', 3);
      expect(b.units.some((u) => u.race === 'Mummy')).toBe(true);
    }
    expect(mummyHp(7, 'normal')).toBe(55);
    expect(mummyHp(7, 'hard')).toBe(55);
    expect(mummyHp(4, 'normal')).toBe(18);
    expect(mummyHp(4, 'hard')).toBeGreaterThan(mummyHp(4, 'normal'));
    expect(mummyHp(4, 'story')).toBeLessThan(mummyHp(4, 'normal'));
    expect(mummyHp(1, 'story')).toBe(12);
  });

  it('the world checker still passes with the new door, forge and gate', () => {
    expect(validateWorld(world, baseStory)).toEqual([]);
  });
});
