/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { autoBattle } from '../src/rules/ai';
import type { Battle } from '../src/rules/battle';
import { partyUnitDefs, startingBag, suggestedParty } from '../src/rpg/character';
import { ITEMS } from '../src/rpg/items';
import { newGameState, Session } from '../src/rpg/session';
import { buy, buyPrice, VERAS_STALL } from '../src/rpg/shop';
import {
  ARENA_ALCHEMIST,
  ARENA_FOE_SQUARES,
  ARENA_HERO_SQUARES,
  ARENA_SMITH,
  ARENA_WAVES,
  arenaAftermath,
  arenaBlocked,
  arenaSetup,
  newArenaRun,
  startArenaWave,
  TUTORIAL_ARENA,
  waveFoes,
  waveLine,
} from '../src/rpg/tutorialArena';
import type { GameState, Party } from '../src/rpg/types';
import { buildStory } from '../src/story/load';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);

const party = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};
const game = (p: Party = party()): GameState => newGameState(story, { seed: 99, party: p });
const key = (p: { x: number; y: number }): string => `${p.x},${p.y}`;

/** End the battle by hand: every foe down (a win) or every hero down (a loss). */
function finish(b: Battle, won: boolean): void {
  for (const u of b.units) {
    if ((u.side === 'monsters') === won) {
      u.hp = -1;
      u.down = true;
    }
  }
  expect(b.outcome()).toBe(won ? 'haterades' : 'monsters');
}

describe('tutorial arena: the map', () => {
  it('is an open 12 x 10 ring: every square passable, nothing gives cover or high ground, start squares distinct', () => {
    expect([TUTORIAL_ARENA.width, TUTORIAL_ARENA.height]).toEqual([12, 10]);
    for (const p of TUTORIAL_ARENA.squares()) {
      const t = TUTORIAL_ARENA.terrain(p);
      expect(t.passable && !t.blocksSight && !t.high && t.concealment === 0 && t.cost === 1, key(p)).toBe(true);
    }
    const starts = [...ARENA_HERO_SQUARES, ...ARENA_FOE_SQUARES].map(key);
    expect(new Set(starts).size).toBe(starts.length);
    expect(ARENA_HERO_SQUARES.length).toBe(7);
  });
});

describe('tutorial arena: waves', () => {
  it('for four heroes on Normal, gives the listed waves; past the list the mummy comes back with one more ghoul a wave', () => {
    ARENA_WAVES.forEach((w, i) => expect([...waveFoes(i + 1, 4, 'normal')].sort(), `wave ${i + 1}`).toEqual([...w].sort()));
    expect(waveFoes(8, 4, 'normal')).toEqual(['mummy', 'ghoul']);
    expect(waveFoes(9, 4, 'normal')).toEqual(['mummy', 'ghoul', 'ghoul']);
    expect(waveFoes(40, 4, 'normal').length).toBe(ARENA_FOE_SQUARES.length);
    expect(() => waveFoes(0, 4, 'normal')).toThrow(/no wave/);
  });

  it('scales beetles and ghouls with party size and difficulty, never below one creature', () => {
    expect(waveFoes(1, 1, 'normal')).toEqual(['beetle']);
    expect(waveFoes(1, 4, 'story')).toEqual(['beetle']);
    expect(waveFoes(1, 4, 'hard')).toEqual(['beetle', 'beetle', 'beetle']);
    expect(waveFoes(2, 7, 'normal').length).toBe(5);
    expect(waveFoes(5, 7, 'hard')).toEqual(['owl']);
    expect(waveLine(4, 4, 'normal')).toBe('2 Ghouls, 2 Giant Fire Beetles');
    expect(waveLine(5, 4, 'normal')).toBe('1 Giant Owl');
  });

  it('puts standing heroes west and the wave east; the owl comes at once; a downed hero sits out; all down cannot fight', () => {
    const p = party();
    p.members[1].hp = 0;
    const setup = arenaSetup(5, p, 'normal');
    const ids = setup.map((s) => s.def.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(setup.filter((s) => s.def.side === 'haterades').length).toBe(3);
    const owl = setup.find((s) => s.def.side === 'monsters')!;
    expect(owl.def.race).toBe('Giant Owl');
    expect(owl.def.guardsWithin).toBeUndefined();
    expect(arenaSetup(7, party(), 'normal').find((s) => s.def.side === 'monsters')!.def.race).toBe('Mummy');
    for (const m of p.members) m.hp = 0;
    expect(() => arenaSetup(1, p, 'normal')).toThrow(/every hero is down/);
  });

  it('plays a wave to the end on the arena map (seeded, both sides by the computer)', () => {
    const st = game();
    const b = startArenaWave(1, st.party, 'normal', 7);
    expect(b.map.name).toBe('Tutorial Arena');
    expect(b.units.filter((u) => u.side === 'monsters').map((u) => u.race)).toEqual(['Giant Fire Beetle', 'Giant Fire Beetle']);
    expect(autoBattle(b)).not.toBe('draw');
  });
});

describe('tutorial arena: after a wave', () => {
  it('a win gives every hero 100 XP, fallen heroes too, wakes them with 1 HP and moves the run on; the old state is unchanged', () => {
    const st = game();
    const before = st.party.members.map((m) => m.xp);
    const b = startArenaWave(1, st.party, 'normal', 3);
    const fallen = b.unit(partyUnitDefs(st.party)[0].id);
    finish(b, true);
    fallen.hp = -2;
    fallen.down = true;
    st.campedSinceFight = true;
    const r = arenaAftermath(st, newArenaRun(), 'haterades', b);
    expect(r.won).toBe(true);
    expect(r.state.party.members.map((m) => m.xp)).toEqual(before.map((x) => x + 100));
    expect(r.state.party.members[0].hp).toBe(1);
    expect(r.run).toEqual({ wave: 2, cleared: 1, xpEach: 100 });
    expect(r.lines[0]).toBe('Each hero gains 100 XP, fallen heroes too.');
    expect(r.state.campedSinceFight).toBeUndefined();
    expect(Number(r.state.story.flags.gold)).toBe(Number(st.story.flags.gold));
    expect(st.party.members.map((m) => m.xp)).toEqual(before);
    const r2 = arenaAftermath(r.state, r.run, 'haterades', startArenaWave(2, r.state.party, 'normal', 4));
    expect(r2.run).toEqual({ wave: 3, cleared: 2, xpEach: 200 });
    expect(r2.lines).toContain('This run: 2 waves, 200 XP each.');
  });

  it('a loss gives no XP, keeps the run where it was and says the XP already won is kept', () => {
    const st = game();
    const before = st.party.members.map((m) => m.xp);
    const b = startArenaWave(3, st.party, 'normal', 5);
    finish(b, false);
    const run = { wave: 3, cleared: 2, xpEach: 200 };
    const r = arenaAftermath(st, run, 'monsters', b);
    expect(r.won).toBe(false);
    expect(r.state.party.members.map((m) => m.xp)).toEqual(before);
    expect(r.state.party.members.every((m) => m.hp === 1)).toBe(true);
    expect(r.run).toEqual(run);
    expect(r.lines[0]).toBe('The run ends after 2 waves: 200 XP each, kept.');
  });

  it('a used fire flask leaves the bag, as after any fight', () => {
    const p = party();
    p.bag.alchemistsFire = 2;
    const st = game(p);
    const b = startArenaWave(1, st.party, 'normal', 3);
    const thrower = b.units.find((u) => u.side === 'haterades' && (u.alchemistsFire ?? 0) > 0)!;
    thrower.alchemistsFire = (thrower.alchemistsFire ?? 0) - 1;
    finish(b, true);
    expect(arenaAftermath(st, newArenaRun(), 'haterades', b).state.party.bag.alchemistsFire).toBe(1);
  });
});

describe('tutorial arena: who can go in', () => {
  it('not during the opening, and not with every hero down', () => {
    const st = game();
    expect(arenaBlocked(st)).toBeNull();
    st.prologue = { stage: 'classes', recruits: [] };
    expect(arenaBlocked(st)).toMatch(/picked their classes/);
    delete st.prologue;
    for (const m of st.party.members) m.hp = 0;
    expect(arenaBlocked(st)).toMatch(/Every hero is down/);
  });
});

describe('tutorial arena: merchants', () => {
  it('between them they sell all that Veras sells: the smith the gear, the alchemist the consumables, at list price', () => {
    for (const id of [...ARENA_SMITH.stock, ...ARENA_ALCHEMIST.stock]) expect(ITEMS[id], id).toBeDefined();
    expect(ARENA_SMITH.stock.every((id) => ITEMS[id].kind !== 'consumable')).toBe(true);
    expect(ARENA_ALCHEMIST.stock.every((id) => ITEMS[id].kind === 'consumable')).toBe(true);
    expect([...ARENA_SMITH.stock, ...ARENA_ALCHEMIST.stock].sort()).toEqual([...VERAS_STALL.stock].sort());
    expect(ARENA_SMITH.discountFlag).toBeUndefined();
    expect(ARENA_ALCHEMIST.discountFlag).toBeUndefined();
  });

  it('buying takes the list price from the party gold, even when Veras likes the party', () => {
    const s = new Session(game(), story);
    s.state.story.flags.veras_relation = 1;
    const g = s.gold;
    expect(buy(s, 'longsword', ARENA_SMITH)).toBe(buyPrice(ITEMS.longsword));
    expect(s.gold).toBe(g - 15);
    expect(() => buy(s, 'longsword', ARENA_ALCHEMIST)).toThrow(/does not sell/);
  });
});
