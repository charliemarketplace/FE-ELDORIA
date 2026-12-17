/// <reference types="vite/client" />
/**
 * The guild trials: the five floors of the Sanctioned Depths (src/data/depths.ts, src/rpg/trials.ts, D-321).
 * Win rates are in tests/trials.balance.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { DEPTHS_MAPS } from '../src/data/depths';
import { MAPS } from '../src/data/maps';
import { battleAftermath } from '../src/rpg/aftermath';
import { FIELD_BATTLES, holdBattle, startFieldBattle, trialCount } from '../src/rpg/battles';
import { startingBag, suggestedParty } from '../src/rpg/character';
import { entry, monsterEntryId } from '../src/rpg/codex';
import { newGameState } from '../src/rpg/session';
import { TRIAL_FLOORS, TrialBattle, trialGoalNotes, trialResultLines, trialStartLines } from '../src/rpg/trials';
import type { GameState, Party } from '../src/rpg/types';
import { key } from '../src/rules/grid';
import { immuneToCrits } from '../src/rules/units';
import { fillDefaults } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import { buildWorld, ensureWorldFlags, withWorldFlags } from '../src/world/load';
import { battlesReachable } from '../src/world/reach';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);
const FLOORS = Object.keys(TRIAL_FLOORS);

const party = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};

function game(battleId: string): GameState {
  const st = newGameState(story, { seed: 7, party: party() });
  ensureWorldFlags(st.story, world);
  fillDefaults(story, st.story);
  holdBattle(st, battleId);
  return st;
}

describe('the trial floors', () => {
  it('are five battles, floors 1 to 5 in order, each with its own map in MAPS (so the map tests cover them)', () => {
    expect(FLOORS).toEqual(['storm_cavern', 'fungal_mire', 'frozen_hall', 'ember_rift', 'sandstorm_crypt']);
    expect(FLOORS.map((id) => TRIAL_FLOORS[id].floor)).toEqual([1, 2, 3, 4, 5]);
    for (const id of FLOORS) {
      expect(FIELD_BATTLES[id]?.storyMap, id).toBe(id);
      expect(TRIAL_FLOORS[id].goal.trim(), id).not.toBe('');
    }
    for (const m of DEPTHS_MAPS) expect(MAPS).toContain(m);
  });

  it.each(FLOORS.flatMap((id) => (['story', 'normal', 'hard'] as const).map((d) => [id, d] as const)))(
    'puts every unit of %s (%s) on its own open square, with the exit open ground',
    (id, d) => {
      const b = startFieldBattle(id, party(), d, 1);
      expect(b).toBeInstanceOf(TrialBattle);
      const seen = new Set<string>();
      for (const u of b.units) {
        expect(b.map.passable(u.pos), `${u.id} at ${key(u.pos)}`).toBe(true);
        expect(seen.has(key(u.pos)), `${u.id} shares ${key(u.pos)}`).toBe(false);
        seen.add(key(u.pos));
      }
      for (const p of (b as TrialBattle).rules.exits) expect(b.map.passable(p), `exit ${key(p)}`).toBe(true);
      expect(b.units.some((u) => u.side === 'monsters')).toBe(true);
    },
  );

  it('has a codex entry for every monster on the floors', () => {
    for (const id of FLOORS) {
      for (const u of startFieldBattle(id, party(), 'hard', 1).units.filter((x) => x.side === 'monsters')) {
        expect(entry(monsterEntryId(u.race))?.category, `${id}: ${u.race}`).toBe('monsters');
      }
    }
  });

  it('sends fewer foes on Story and more on Hard', () => {
    expect(trialCount(6, 4, 'story', 9)).toBeLessThan(trialCount(6, 4, 'normal', 9));
    expect(trialCount(6, 4, 'hard', 9)).toBeGreaterThan(trialCount(6, 4, 'normal', 9));
    expect(trialCount(6, 1, 'story', 9)).toBe(1);
    expect(trialCount(20, 7, 'hard', 9)).toBe(9);
  });

  it('are reached through Lyra in the market', () => {
    const reach = battlesReachable(story, world, 'eldoria_market');
    for (const id of FLOORS) expect(reach.has(id), id).toBe(true);
  });
});

describe('a trial battle', () => {
  it('is won when a standing hero reaches the floor exit, and the result says so', () => {
    const b = startFieldBattle('storm_cavern', party(), 'normal', 1) as TrialBattle;
    expect(b.outcome()).toBeNull();
    const hero = b.units.find((u) => u.side === 'haterades')!;
    hero.pos = { ...b.rules.exits[0] };
    expect(b.outcome()).toBe('haterades');
    expect(trialResultLines('storm_cavern', b, true)[0]).toMatch(/reaches the floor exit/);
    hero.down = true;
    expect(b.escaped).toBeUndefined();
  });

  it('on floor 2, opens the exit only once the first crocodile is down', () => {
    const b = startFieldBattle('fungal_mire', party(), 'normal', 1) as TrialBattle;
    const hero = b.units.find((u) => u.side === 'haterades')!;
    hero.pos = { ...b.rules.exits[0] };
    expect(b.outcome()).toBeNull();
    const croc = b.units.find((u) => u.id === 'croc_1')!;
    croc.hp = -1;
    croc.down = true;
    expect(b.outcome()).toBe('haterades');
  });

  it('on floor 5, is won when the mummy commander falls, with its battalion still standing', () => {
    const b = startFieldBattle('sandstorm_crypt', party(), 'normal', 1) as TrialBattle;
    const mc = b.units.find((u) => u.id === 'mummy_commander')!;
    mc.hp = -1;
    mc.down = true;
    expect(b.units.some((u) => u.side === 'monsters' && !u.down)).toBe(true);
    expect(b.outcome()).toBe('haterades');
    expect(trialResultLines('sandstorm_crypt', b, true)[0]).toMatch(/commander falls/);
  });

  it('keeps its rules through an undo', () => {
    const b = startFieldBattle('frozen_hall', party(), 'normal', 3) as TrialBattle;
    const u = b.current();
    const moves = [...b.moveOptions(u, true).values()].filter((o) => o.cost > 0);
    if (u.side === 'haterades' && moves.length) {
      b.exec({ t: 'move', to: moves[0].path[moves[0].path.length - 1] });
      const back = b.undo();
      expect(back).toBeInstanceOf(TrialBattle);
      expect((back as TrialBattle).rules).toEqual(b.rules);
    }
  });

  it('on floor 5 with the Arcane Eye broadcast, the commander and the ghouls do not hold back', () => {
    const quiet = startFieldBattle('sandstorm_crypt', party(), 'normal', 1);
    const seen = startFieldBattle('sandstorm_crypt', party(), 'normal', 1, { mapActions: ['enemy_full_info'] });
    expect(quiet.units.find((u) => u.id === 'mummy_commander')!.guardsWithin).toBe(6);
    expect(seen.units.find((u) => u.id === 'mummy_commander')!.guardsWithin).toBeUndefined();
    expect(seen.units.filter((u) => u.race === 'Ghoul').every((u) => u.guardsWithin === undefined)).toBe(true);
  });

  it('tells the goal, the pamphlet note, and the scout route', () => {
    expect(trialGoalNotes('storm_cavern', {})).toEqual([TRIAL_FLOORS.storm_cavern.goal]);
    expect(trialGoalNotes('sandstorm_crypt', { crypt_strategy: 'true_exit' })[1]).toMatch(/Gate A/);
    expect(trialStartLines('storm_cavern', ['reveal_exit'])).toContain(TRIAL_FLOORS.storm_cavern.pamphlet);
    expect(trialStartLines('storm_cavern', [])).not.toContain(TRIAL_FLOORS.storm_cavern.pamphlet);
    expect(trialGoalNotes('gravewatch_ford', {})).toEqual([]);
  });
});

describe('trial XP from the story', () => {
  it('pays the floor XP to every hero once, and not again in the next fight', () => {
    const st = game('storm_cavern');
    const before = st.party.members.map((m) => m.xp);
    const b = startFieldBattle('storm_cavern', st.party, 'normal', 1);
    for (const u of b.units) if (u.side === 'monsters') { u.hp = -1; u.down = true; }
    const r = battleAftermath(st, story, world, 'storm_cavern', b.outcome(), b);
    expect(r.state.story.flags.trials_done).toBe(1);
    const paid = Number(r.state.story.flags.xp);
    expect(paid).toBeGreaterThan(0);
    r.state.party.members.forEach((m, i) => expect(m.xp).toBe(before[i] + paid));
    expect(r.state.storyXpPaid).toBe(paid);
    expect(r.lines.some((l) => l === `Each hero gains ${paid} XP, fallen heroes too.`)).toBe(true);

    holdBattle(r.state, 'gravewatch_ford');
    const ford = startFieldBattle('gravewatch_ford', r.state.party, 'normal', 1);
    for (const u of ford.units) if (u.side === 'monsters') { u.hp = -1; u.down = true; }
    const r2 = battleAftermath(r.state, story, world, 'gravewatch_ford', ford.outcome(), ford);
    expect(r2.lines.some((l) => l.includes(`${paid} XP`))).toBe(false);
  });
});

describe('elementals', () => {
  it('are immune to critical hits and sneak attacks, like the undead', () => {
    expect(immuneToCrits({ type: 'elemental' } as never)).toBe(true);
    expect(immuneToCrits({ type: 'undead' } as never)).toBe(true);
    expect(immuneToCrits({ type: 'outsider' } as never)).toBe(false);
    expect(immuneToCrits({ type: 'animal' } as never)).toBe(false);
  });
});

describe('trial monster figures', () => {
  it('draws each trial monster with its own pixel figure, not the stand-in fighter', async () => {
    const { unitFigure, PIXEL_ARTS } = await import('../src/rpg/castSprites');
    for (const race of ['Storm Elemental', 'Dire Rat', 'Giant Crocodile', 'Ice Mephit', 'Thoqqua']) {
      const fig = unitFigure({ id: 'x', race });
      expect(fig, race).not.toBe('npc-foe');
      expect(PIXEL_ARTS[fig], race).toBeDefined();
    }
  });
});
