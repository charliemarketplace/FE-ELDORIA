/// <reference types="vite/client" />
/**
 * The Giant Owl Egg (story/quests.yaml giant_owl_egg): Hesper's job in the market, the roost east off the north road,
 * the three ways to the egg (sneak, lure, fight), Tamsin at the roost, the pay, and the owl_roost field battle.
 * Every branch runs through the YAML story engine with fixed d20 rolls.
 */
import { describe, expect, it } from 'vitest';
import { battleAftermath } from '../src/rpg/aftermath';
import { giantOwl, OWL_HERO_SQUARES, OWL_NEST_SQUARE, OWL_ROOST, owlRoostSetup } from '../src/rpg/arenas';
import { battleResultLines, battleSetup, FIELD_BATTLES, startFieldBattle } from '../src/rpg/battles';
import { premadeParty, startingBag, suggestedParty } from '../src/rpg/character';
import { newGameState, Session } from '../src/rpg/session';
import type { Party, PartyMode, Settings } from '../src/rpg/types';
import { autoBattle } from '../src/rules/ai';
import { key, neighbors, type Pos } from '../src/rules/grid';
import { TERRAIN } from '../src/rules/terrain';
import { apply, currentGoal } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import type { Effect } from '../src/story/types';
import { startDialogue, type DialogueRun } from '../src/world/dialogue';
import { activeNpcs, activeObjects, exitAt, exitTarget, triggerAt } from '../src/world/field';
import { buildWorld, withWorldFlags } from '../src/world/load';
import { battlesReachable, mapsFrom, questDeadEnds, reachableContent } from '../src/world/reach';
import { KNOWN, type Exit, type NpcPlacement, type Spawn, type World } from '../src/world/types';
import { validateWorld } from '../src/world/validate';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

// ---- Links into the existing maps. The lead adds these to world/maps/north_road.yaml and eldoria_market.yaml
// (see /home/claude/agent-notes/owl-decisions.md). Until then the test adds them in memory; once they are in the
// files, linked() changes nothing and the test below checks the files match.
const ROAD_EXIT: Exit = { id: 'owl_roost', x: 13, y: 4, to: 'owl_roost', spawn: 'from_north_road' };
const ROAD_SPAWN: Spawn = { id: 'from_owl_roost', x: 12, y: 4, facing: 'left' };
const HESPER_AT: NpcPlacement = { id: 'hesper', npc: 'hesper', x: 11, y: 4, facing: 'down' };
const KNOWN_OWL = { ...KNOWN, battles: [...new Set([...KNOWN.battles, 'owl_roost'])] };

function linked(w: World): World {
  const out: World = { ...w, maps: { ...w.maps } };
  const road = w.maps.north_road;
  if (!road.exits.some((e) => e.to === 'owl_roost')) {
    out.maps.north_road = {
      ...road,
      tiles: road.tiles.map((r, y) => (y === ROAD_EXIT.y ? r.slice(0, ROAD_EXIT.x) + '.' + r.slice(ROAD_EXIT.x + 1) : r)),
      exits: [...road.exits, ROAD_EXIT],
      spawns: [...road.spawns, ROAD_SPAWN],
    };
  }
  const market = w.maps.eldoria_market;
  if (!market.npcs.some((n) => n.npc === 'hesper')) out.maps.eldoria_market = { ...market, npcs: [...market.npcs, HESPER_AT] };
  return out;
}

const fileWorld = buildWorld(worldFiles);
const world = linked(fileWorld);
const baseStory = buildStory(storyFiles);
const story = withWorldFlags(baseStory, world);

const party = (mode: PartyMode): Party => {
  if (mode === 'haterades') return { mode, members: premadeParty(), bag: {} };
  const members = suggestedParty();
  return { mode, members, bag: startingBag(members) };
};
const session = (mode: PartyMode = 'custom'): Session => new Session(newGameState(story, { seed: 11, party: party(mode) }), story);
const set = (s: Session, flags: Record<string, string | number | boolean>) => s.update((st) => apply(story, st.story, [{ set: flags }], () => 10));
const flag = (s: Session, f: string) => s.state.story.flags[f];
const quest = (s: Session) => s.state.story.quests.giant_owl_egg;
const goal = (s: Session) => currentGoal(story.quests.find((q) => q.id === 'giant_owl_egg')!, s.state.story)?.id;

/** Dialogue actions with a fixed d20, so skill checks are certain. */
const actions = (s: Session, roll: number) => ({
  effects: (e: Effect[]) => s.update((st) => apply(story, st.story, e, () => roll)),
  choose: () => {
    throw new Error('the owl egg uses no story choices');
  },
});
function talk(s: Session, npc: string, place: string, picks: string[] = [], roll = 10): DialogueRun {
  const run = startDialogue(world, story, s.state, npc, place, actions(s, roll));
  for (const p of picks) {
    const opt = run.node?.options.find((o) => o.text.startsWith(p));
    if (!opt) throw new Error(`no option "${p}" in ${run.node?.id}: ${run.node?.options.map((o) => o.text).join(' | ')}`);
    run.choose(opt.index);
  }
  return run;
}
const optionTexts = (run: DialogueRun) => run.node!.options.map((o) => o.text);

/** A custom party with the ford cleared and the job taken. */
function onTheJob(mode: PartyMode = 'custom', extra: Record<string, string | number | boolean> = {}): Session {
  const s = session(mode);
  set(s, { ford_cleared: true, ...extra });
  talk(s, 'hesper', 'eldoria_market', ["We'll take the job"]);
  return s;
}
/** A party past Tamsin (premade mode has no Tamsin at the roost). */
const atTheNest = (extra: Record<string, string | number | boolean> = {}) => onTheJob('haterades', extra);

describe('the job', () => {
  it('is real content now: not later, hidden until the ford is clear (or rank D), then available', () => {
    const q = story.quests.find((x) => x.id === 'giant_owl_egg')!;
    expect(q.later).toBeUndefined();
    const s = session();
    expect(quest(s)).toBe('hidden');
    set(s, { ford_cleared: true });
    expect(quest(s)).toBe('available');
    expect(goal(s)).toBe('see_hesper');
    const rankD = session();
    set(rankD, { guild_rank: 'D' });
    expect(quest(rankD)).toBe('available');
  });

  it('Hesper sends the party to the ford first', () => {
    const s = session();
    const run = talk(s, 'hesper', 'eldoria_market');
    expect(run.node!.id).toBe('early');
    expect(run.node!.lines.join(' ')).toMatch(/ford/i);
  });

  it('after the ford, Hesper offers the job and taking it makes it active', () => {
    const s = session();
    set(s, { ford_cleared: true });
    const run = talk(s, 'hesper', 'eldoria_market');
    expect(run.node!.id).toBe('offer');
    expect(run.node!.lines.join(' ')).toMatch(/120 gp/);
    expect(run.node!.lines.join(' ')).toMatch(/80 gp/);
    run.choose(run.node!.options.find((o) => o.text.startsWith("We'll take the job"))!.index);
    expect(quest(s)).toBe('active');
    expect(goal(s)).toBe('to_roost');
  });

  it('turning it down leaves it available', () => {
    const s = session();
    set(s, { ford_cleared: true });
    talk(s, 'hesper', 'eldoria_market', ['Not now']);
    expect(quest(s)).toBe('available');
  });

  it('sells mutton for the lure for 15 gp, once, and only with the gold', () => {
    const s = onTheJob();
    const gold = Number(flag(s, 'gold'));
    talk(s, 'hesper', 'eldoria_market', ['Buy a side of mutton']);
    expect(flag(s, 'owl_bait')).toBe(true);
    expect(flag(s, 'gold')).toBe(gold - 15);
    expect(optionTexts(talk(s, 'hesper', 'eldoria_market')).some((t) => t.startsWith('Buy'))).toBe(false);
    const poor = onTheJob('custom', { gold: 10 });
    expect(optionTexts(talk(poor, 'hesper', 'eldoria_market')).some((t) => t.startsWith('Buy'))).toBe(false);
  });
});

describe('the roost on foot', () => {
  it('the north road leads east to the roost, and back', () => {
    expect([...mapsFrom(world, 'eldoria_market')]).toContain('owl_roost');
    const road = world.maps.north_road;
    const exit = exitAt(road, ROAD_EXIT.x, ROAD_EXIT.y)!;
    expect(exitTarget(world, exit)).toMatchObject({ map: 'owl_roost' });
    const roost = world.maps.owl_roost;
    const back = roost.exits.find((e) => e.to === 'north_road')!;
    expect(exitTarget(world, back)).toMatchObject({ map: 'north_road', x: ROAD_SPAWN.x, y: ROAD_SPAWN.y });
  });

  it('the world checker passes with the roost, Hesper and the battle', () => {
    expect(validateWorld(world, baseStory, KNOWN_OWL)).toEqual([]);
  });

  it('the links match the lead patch once it is in the files', () => {
    const exit = fileWorld.maps.north_road.exits.find((e) => e.to === 'owl_roost');
    if (exit) expect(exit).toEqual(ROAD_EXIT);
    const h = fileWorld.maps.eldoria_market.npcs.find((n) => n.npc === 'hesper');
    if (h) expect(h).toEqual(HESPER_AT);
  });

  it('the battle is reachable and the quest has a reachable finish', () => {
    expect(battlesReachable(story, world)).toContain('owl_roost');
    expect(questDeadEnds(story, world)).toEqual([]);
    const done = reachableContent(story, world).effects.some((e) => 'quest' in e && e.quest.giant_owl_egg === 'done');
    expect(done).toBe(true);
  });
});

describe('Tamsin at the roost', () => {
  const tamsinHere = (s: Session) => activeNpcs(world.maps.owl_roost, s.state.story).some((n) => n.npc === 'tamsin');

  it('stands on the ledge steps only for a custom party while the Haterades are rivals', () => {
    expect(tamsinHere(onTheJob('custom'))).toBe(true);
    expect(tamsinHere(onTheJob('haterades'))).toBe(false);
    expect(tamsinHere(onTheJob('custom', { haterades_attitude: 'friendly' }))).toBe(false);
    expect(tamsinHere(onTheJob('custom', { haterades_attitude: 'hostile' }))).toBe(false);
    const s = session();
    set(s, { ford_cleared: true });
    expect(tamsinHere(s)).toBe(false); // job not taken yet
  });

  it('blocks the only way to the nest while she stands there', () => {
    const roost = world.maps.owl_roost;
    const t = roost.npcs.find((n) => n.npc === 'tamsin')!;
    const trig = roost.triggers.find((x) => x.battle === 'owl_roost')!;
    expect([t.x, t.y]).toEqual([trig.x, trig.y + 1]);
  });

  it('split: she steps aside, and the bonus halves', () => {
    const s = onTheJob();
    const run = talk(s, 'tamsin', 'owl_roost', ['Split the bonus']);
    expect(run.node!.id).toBe('split');
    expect(flag(s, 'owl_tamsin')).toBe('split');
    expect(tamsinHere(s)).toBe(false);
    expect(flag(s, 'owl_hen')).toBe('asleep');
  });

  it('race won (Climb): she leaves and the hen still sleeps', () => {
    const s = onTheJob();
    talk(s, 'tamsin', 'owl_roost', ['Race her up the cliff'], 20);
    expect(flag(s, 'owl_tamsin')).toBe('party_first');
    expect(flag(s, 'owl_hen')).toBe('asleep');
    expect(tamsinHere(s)).toBe(false);
  });

  it('race lost: her crew wakes the hen, so only a fight is left', () => {
    const s = onTheJob();
    const run = talk(s, 'tamsin', 'owl_roost', ['Race her up the cliff'], 1);
    expect(run.node!.lines.join(' ')).toMatch(/wakes/);
    expect(flag(s, 'owl_tamsin')).toBe('tamsin_first');
    expect(flag(s, 'owl_hen')).toBe('alert');
    expect(goal(s)).toBe('hen_awake');
    expect(talk(s, 'owl_nest', 'owl_roost').node!.id).toBe('awake');
  });
});

describe('at the nest', () => {
  it('before the job, the nest is only scenery', () => {
    const s = session();
    set(s, { ford_cleared: true });
    expect(talk(s, 'owl_nest', 'owl_roost').node!.id).toBe('quiet');
  });

  it('offers sneak, hide and attack; the lure only with bait', () => {
    const s = atTheNest();
    const opts = optionTexts(talk(s, 'owl_nest', 'owl_roost'));
    expect(opts.some((t) => /Move Silently check, DC 17/.test(t))).toBe(true);
    expect(opts.some((t) => /Hide check, DC 20/.test(t))).toBe(true);
    expect(opts.some((t) => t.startsWith('Attack the hen'))).toBe(true);
    expect(opts.some((t) => t.startsWith('Lure her off'))).toBe(false);
    set(s, { owl_bait: true });
    expect(optionTexts(talk(s, 'owl_nest', 'owl_roost')).some((t) => t.startsWith('Lure her off'))).toBe(true);
  });

  for (const how of ['Creep up', 'Hide in the rocks']) {
    it(`${how}: success takes the egg and the hen sleeps on`, () => {
      const s = atTheNest();
      talk(s, 'owl_nest', 'owl_roost', [how], 20);
      expect(flag(s, 'owl_egg')).toBe('carried');
      expect(flag(s, 'owl_hen')).toBe('asleep');
      expect(s.state.story.battles).toEqual([]);
      expect(goal(s)).toBe('bring_egg');
    });

    it(`${how}: failure wakes the hen and starts the fight`, () => {
      const s = atTheNest();
      const run = talk(s, 'owl_nest', 'owl_roost', [how], 1);
      expect(run.node!.lines.join(' ')).toMatch(/shriek/);
      expect(flag(s, 'owl_hen')).toBe('alert');
      expect(flag(s, 'owl_egg')).toBe('none');
      expect(s.state.story.battles).toEqual(['owl_roost']);
    });
  }

  it('the skill checks use the party skill ids', () => {
    const s = atTheNest();
    // Set after the last update: Session.update recomputes the skills from the heroes.
    s.state.story.skills.moveSilently = 7;
    talk(s, 'owl_nest', 'owl_roost', ['Creep up'], 10); // 10 + 7 = 17
    expect(flag(s, 'owl_egg')).toBe('carried');
    const h = atTheNest();
    h.state.story.skills.hide = 9;
    talk(h, 'owl_nest', 'owl_roost', ['Hide in the rocks'], 10); // 10 + 9 = 19 < 20
    expect(flag(h, 'owl_hen')).toBe('alert');
  });

  it('a Spot check finds the mossy side: the sneak there is DC 15; a miss leaves only the DC 17 climb (D-231)', () => {
    const s = atTheNest();
    s.state.story.skills.spot = 5;
    expect(talk(s, 'owl_nest', 'owl_roost', ['Study the ledge'], 10).node!.id).toBe('ledge'); // 10 + 5 = 15
    expect(flag(s, 'owl_ledge')).toBe('found');
    s.state.story.skills.moveSilently = 5;
    talk(s, 'owl_nest', 'owl_roost', ['Creep up the mossy side'], 10); // 10 + 5 = 15
    expect(flag(s, 'owl_egg')).toBe('carried');
    const m = atTheNest();
    m.state.story.skills.spot = 4;
    talk(m, 'owl_nest', 'owl_roost', ['Study the ledge'], 10); // 14 < 15
    const opts = optionTexts(talk(m, 'owl_nest', 'owl_roost'));
    expect([opts.some((t) => t.startsWith('Study the ledge')), opts.some((t) => t.includes('DC 17')), opts.some((t) => t.includes('mossy'))]).toEqual([false, true, false]);
  });

  it('lure: the bait is used, the hen lives and never sees the party', () => {
    const s = atTheNest({ owl_bait: true });
    const run = talk(s, 'owl_nest', 'owl_roost', ['Lure her off']);
    expect(run.node!.id).toBe('lured');
    expect(flag(s, 'owl_bait')).toBe(false);
    expect(flag(s, 'owl_hen')).toBe('lured');
    expect(flag(s, 'owl_egg')).toBe('carried');
    expect(s.state.story.battles).toEqual([]);
  });

  it('attack: the hen wakes and the fight starts', () => {
    const s = atTheNest();
    talk(s, 'owl_nest', 'owl_roost', ['Attack the hen']);
    expect(flag(s, 'owl_hen')).toBe('alert');
    expect(s.state.story.battles).toEqual(['owl_roost']);
  });

  it('an alert hen offers only the fight, and strikes when the party steps next to the nest', () => {
    const s = atTheNest({ owl_hen: 'alert' });
    const run = talk(s, 'owl_nest', 'owl_roost');
    expect(run.node!.id).toBe('awake');
    expect(optionTexts(run)).toEqual(['Fight her for the egg.', 'Back away.']);
    const roost = world.maps.owl_roost;
    expect(triggerAt(roost, s.state, OWL_NEST_FIELD.x, OWL_NEST_FIELD.y + 1)?.battle).toBe('owl_roost');
    const calm = atTheNest();
    expect(triggerAt(roost, calm.state, OWL_NEST_FIELD.x, OWL_NEST_FIELD.y + 1)).toBeNull();
    talk(s, 'owl_nest', 'owl_roost', ['Fight her']);
    expect(s.state.story.battles).toEqual(['owl_roost']);
  });
});
const OWL_NEST_FIELD: Pos = (() => {
  const n = buildWorld(worldFiles).maps.owl_roost.npcs.find((x) => x.npc === 'owl_nest')!;
  return { x: n.x, y: n.y };
})();

describe('the fight and the pay', () => {
  const fought = (won: boolean) => {
    const s = atTheNest({ owl_hen: 'alert' });
    const b = startFieldBattle('owl_roost', s.state.party, 'normal', 3);
    return { s, r: battleAftermath(s.state, story, world, 'owl_roost', won ? 'haterades' : 'monsters', b) };
  };

  it('a win kills the hen, gives the egg and XP to every hero, and no gold', () => {
    const { s, r } = fought(true);
    expect(r.state.story.flags.owl_hen).toBe('slain');
    expect(r.state.story.flags.owl_egg).toBe('carried');
    expect(r.state.story.flags.gold).toBe(s.state.story.flags.gold);
    r.state.party.members.forEach((m, i) => expect(m.xp).toBe(s.state.party.members[i].xp + FIELD_BATTLES.owl_roost.xpEach));
    expect(r.lines.join(' ')).toMatch(/bonus/);
    expect(r.lines.join(' ')).not.toMatch(/finds 0 gp/);
  });

  it('the result window says the hen is down, not that the roost is clear (D-221)', () => {
    expect(fought(true).r.headline).toBe('The hen is down.');
    expect(fought(false).r.headline).toBe('The fight at Owl Roost is lost.');
  });

  it('a loss leaves the hen alive and alert, and the egg in the nest', () => {
    const { r } = fought(false);
    expect(r.state.story.flags.owl_hen).toBe('alert');
    expect(r.state.story.flags.owl_egg).toBe('none');
    expect(r.lines[0]).toMatch(/ledge/);
  });

  const deliver = (hen: string, tamsin = 'none') => {
    const s = atTheNest({ owl_egg: 'carried', owl_hen: hen, owl_tamsin: tamsin });
    const gold = Number(flag(s, 'gold'));
    const clock = Number(flag(s, 'mother_clock'));
    const run = talk(s, 'hesper', 'eldoria_market');
    expect(run.node!.id).toBe('deliver');
    expect(run.node!.options.filter((o) => o.text.startsWith('Hand over'))).toHaveLength(1);
    run.choose(run.node!.options.find((o) => o.text.startsWith('Hand over'))!.index);
    expect(quest(s)).toBe('done');
    expect(flag(s, 'owl_egg')).toBe('delivered');
    expect(flag(s, 'mother_clock')).toBe(clock + 1);
    expect(goal(s)).toBe('paid');
    expect(talk(s, 'hesper', 'eldoria_market').node!.id).toBe('paid');
    return Number(flag(s, 'gold')) - gold;
  };

  it('pays 120 gp and the 80 gp bonus when the hen lives (sneak or lure)', () => {
    expect(deliver('asleep')).toBe(200);
    expect(deliver('lured')).toBe(200);
  });

  it('pays half the bonus after a split with Tamsin', () => {
    expect(deliver('asleep', 'split')).toBe(160);
  });

  it('pays no bonus when the hen died', () => {
    expect(deliver('slain')).toBe(120);
    expect(deliver('slain', 'split')).toBe(120);
  });
});

describe('the owl_roost battle', () => {
  const custom = (): Party => party('custom');
  const DIFFS: Settings['difficulty'][] = ['story', 'normal', 'hard'];

  it('is a field battle worth a fight after the ford', () => {
    const def = FIELD_BATTLES.owl_roost;
    expect(def).toMatchObject({ id: 'owl_roost', gold: 0 });
    expect(def.xpEach).toBeGreaterThan(0);
    expect(def.xpEach).toBeLessThan(FIELD_BATTLES.gravewatch_crypt.xpEach);
  });

  it('is a cliff ledge: every square known, every open square reachable, the nest on high ground', () => {
    for (const p of OWL_ROOST.squares()) expect(TERRAIN[OWL_ROOST.terrainId(p)], key(p)).toBeDefined();
    const open = [...OWL_ROOST.squares()].filter((p) => OWL_ROOST.passable(p));
    const seen = new Set([key(open[0])]);
    const stack: Pos[] = [open[0]];
    while (stack.length) {
      const p = stack.pop()!;
      for (const n of neighbors(p)) if (OWL_ROOST.passable(n) && !seen.has(key(n))) {
        seen.add(key(n));
        stack.push(n);
      }
    }
    for (const p of open) expect(seen.has(key(p)), key(p)).toBe(true);
    expect(OWL_ROOST.terrain(OWL_NEST_SQUARE).high).toBe(true);
    for (const p of OWL_HERO_SQUARES) expect(OWL_ROOST.passable(p), key(p)).toBe(true);
  });

  it('is the SRD giant owl on Normal, weaker on Story, tougher on Hard', () => {
    const n = giantOwl('normal');
    expect(n).toMatchObject({ race: 'Giant Owl', side: 'monsters', hp: 26, ac: 15, touchAc: 12, flatFootedAc: 12, init: 3, fort: 5, ref: 7, will: 3 });
    expect(n.attacks[0]).toMatchObject({ name: 'Claw', bonus: 7, dmgMod: 4 });
    expect(n.fullAttack!.map((a) => `${a.name} +${a.bonus}`)).toEqual(['Claw +7', 'Claw +7', 'Bite +2']);
    expect(giantOwl('story').hp).toBeLessThan(26);
    expect(giantOwl('hard').hp).toBeGreaterThan(26);
  });

  it('sets the standing heroes against the hen on her nest', () => {
    for (const d of DIFFS) {
      const p = custom();
      p.members[1].hp = 0;
      const setup = battleSetup('owl_roost', p, d);
      expect(setup).toEqual(owlRoostSetup(p, d));
      const heroes = setup.filter((x) => x.def.side === 'haterades');
      expect(heroes).toHaveLength(p.members.length - 1);
      const foes = setup.filter((x) => x.def.side === 'monsters');
      expect(foes).toHaveLength(1);
      expect(foes[0].pos).toEqual(OWL_NEST_SQUARE);
      heroes.forEach((h, i) => expect(h.pos).toEqual(OWL_HERO_SQUARES[i]));
    }
    expect(() => battleSetup('owl_roost', { ...custom(), members: custom().members.map((m) => ({ ...m, hp: 0 })) }, 'normal')).toThrow(/rest/);
  });

  it('builds the same battle from the same seed, on the roost map', () => {
    const a = startFieldBattle('owl_roost', custom(), 'normal', 9);
    const b = startFieldBattle('owl_roost', custom(), 'normal', 9);
    expect(a.map.name).toBe('Owl Roost');
    expect(autoBattle(a)).toBe(autoBattle(b));
    expect(a.log.map((l) => l.text)).toEqual(b.log.map((l) => l.text));
  });

  it('the suggested party usually wins on Normal, but the hen draws blood', () => {
    let wins = 0;
    let hurt = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const b = startFieldBattle('owl_roost', custom(), 'normal', seed);
      if (autoBattle(b) === 'haterades') wins++;
      if (b.units.some((u) => u.side === 'haterades' && u.hp < u.maxHp)) hurt++;
    }
    expect(wins).toBeGreaterThanOrEqual(14);
    expect(hurt).toBeGreaterThanOrEqual(10);
  });

  it('result lines: XP and the lost bonus on a win, a retreat on a loss', () => {
    const b = startFieldBattle('owl_roost', custom(), 'normal', 2);
    const won = battleResultLines('owl_roost', b, true);
    expect(won[0]).toBe(`Each hero gains ${FIELD_BATTLES.owl_roost.xpEach} XP, fallen heroes too.`);
    expect(won.join(' ')).toMatch(/egg/);
    const lost = battleResultLines('owl_roost', b, false);
    expect(lost.join(' ')).toMatch(/camp/);
  });
});

describe('the world around the owl job (playtest fixes, D-220)', () => {
  const tamsins = (s: Session) => ['eldoria_market', 'north_road', 'owl_roost'].filter((m) => activeNpcs(world.maps[m], s.state.story).some((n) => n.npc === 'tamsin'));

  it('given Tamsin waits at the roost, then she is not also in the market or on the north road', () => {
    const s = session('custom');
    expect(tamsins(s)).toEqual(['eldoria_market', 'north_road']);
    set(s, { ford_cleared: true, haterades_attitude: 'rival' });
    s.update((st) => apply(story, st.story, [{ quest: { giant_owl_egg: 'active' } }], () => 10));
    expect(tamsins(s)).toEqual(['owl_roost']);
    set(s, { owl_tamsin: 'split' });
    expect(tamsins(s)).toEqual(['eldoria_market', 'north_road']);
  });

  it('given the ford is clear, then the notice board posts the owl job; before, it posts the ford', () => {
    const s = session('custom');
    const board = () => activeObjects(world.maps.eldoria_market, s.state.story).filter((o) => o.x === 12 && o.y === 4).map((o) => o.text ?? '');
    expect(board()).toHaveLength(1);
    expect(board()[0]).toMatch(/ghouls on the north road/);
    set(s, { ford_cleared: true });
    expect(board()).toHaveLength(1);
    expect(board()[0]).toMatch(/giant owl egg/);
  });

  it('the north road shows a trail east to the roost exit', () => {
    expect(fileWorld.maps.north_road.tiles[4].slice(6)).toBe('========');
  });
});
