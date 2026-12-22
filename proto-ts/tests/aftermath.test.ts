/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { battleAftermath, BET_HEAL_LINE, replaceState } from '../src/rpg/aftermath';
import { FIELD_BATTLES, holdBattle, startFieldBattle } from '../src/rpg/battles';
import { canLevelUp, derive, partyUnitDefs, premadeParty, startingBag, suggestedParty, xpForLevel } from '../src/rpg/character';
import { newGameState, Session } from '../src/rpg/session';
import type { GameState, Party } from '../src/rpg/types';
import type { Battle } from '../src/rules/battle';
import { currentGoal, fillDefaults } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import { buildWorld, ensureWorldFlags, withWorldFlags } from '../src/world/load';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);
const FORD = FIELD_BATTLES.gravewatch_ford;
const DUEL = FIELD_BATTLES.market_duel;

const customParty = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};

/** A game as main.ts begins it, with the battle held in the save as startBattle does. */
function game(party: Party = customParty(), battleId = 'gravewatch_ford'): GameState {
  const st = newGameState(story, { seed: 99, party });
  ensureWorldFlags(st.story, world);
  fillDefaults(story, st.story);
  holdBattle(st, battleId);
  return st;
}

const gold = (st: GameState): number => Number(st.story.flags.gold);
const unitIds = (st: GameState): string[] => partyUnitDefs(st.party).map((d) => d.id);

/** End the battle by hand: every foe down (a win) or every hero down (a loss). */
function finish(b: Battle, won: boolean): void {
  for (const u of b.units) {
    if ((u.side === 'monsters') === won) {
      u.hp = -1;
      u.down = true;
    }
  }
  // A win ends here, with any chests left closed (the free sweep, D-348).
  if (won) b.left = true;
  expect(b.outcome()).toBe(won ? 'haterades' : 'monsters');
}

function ford(st: GameState): Battle {
  return startFieldBattle('gravewatch_ford', st.party, 'normal', 1);
}

describe('battle aftermath: the ford', () => {
  it('given a win with one hero down, then the fallen hero gets the same XP as the heroes standing, and wakes at 1 HP', () => {
    const st = game();
    const before = st.party.members.map((m) => m.xp);
    const b = ford(st);
    const ids = unitIds(st);
    const down = b.unit(ids[0]);
    down.hp = -3;
    down.down = true;
    const hurt = b.unit(ids[1]);
    hurt.hp = 4;
    finish(b, true);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', b.outcome(), b);
    const xp = r.state.party.members.map((m) => m.xp);
    for (let i = 0; i < xp.length; i++) expect(xp[i]).toBe(before[i] + FORD.xpEach);
    expect(xp[0] - before[0]).toBe(xp[1] - before[1]);
    expect(r.state.party.members[0].hp).toBe(1);
    expect(r.state.party.members[1].hp).toBe(4);
    expect(r.won).toBe(true);
    expect(r.state.victories).toEqual({ gravewatch_ford: 1 });
  });

  it('given a win, then the gold comes once, the ford is cleared, the held battle is released, and the input is not changed', () => {
    const st = game();
    const copy = JSON.parse(JSON.stringify(st));
    const b = ford(st);
    finish(b, true);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', 'haterades', b);
    expect(gold(r.state)).toBe(gold(st) + FORD.gold);
    expect(r.state.log.filter((l) => l.includes(`+${FORD.gold} gp`))).toHaveLength(1);
    expect(r.state.story.flags.ford_cleared).toBe(true);
    expect(r.state.pendingBattle).toBeUndefined();
    expect('pendingBattle' in r.state).toBe(false);
    expect(r.state.log.at(-1)).toBe(`Gravewatch Ford: victory in round ${b.round}.`);
    expect(r.headline).toBe('Gravewatch Ford is clear.');
    expect(r.lines).toContain(`Each hero gains ${FORD.xpEach} XP, fallen heroes too.`);
    expect(r.lines).toContain(`The party finds ${FORD.gold} gp on the riverbank.`);
    // Pure: the state passed in is untouched.
    expect(st).toEqual(copy);
    expect(r.state).not.toBe(st);
  });

  it('given a second win, then victories count 2 and the gold comes again (one payment per win)', () => {
    let st = game();
    let b = ford(st);
    finish(b, true);
    st = battleAftermath(st, story, world, 'gravewatch_ford', 'haterades', b).state;
    const mid = gold(st);
    b = ford(st);
    finish(b, true);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', 'haterades', b);
    expect(r.state.victories.gravewatch_ford).toBe(2);
    expect(gold(r.state)).toBe(mid + FORD.gold);
  });

  it('given a defeat, then no XP, no gold, no victory, every hero wakes at 1 HP and the held battle is released', () => {
    const st = game();
    const b = ford(st);
    finish(b, false);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', b.outcome(), b);
    expect(r.won).toBe(false);
    expect(r.state.party.members.map((m) => m.xp)).toEqual(st.party.members.map((m) => m.xp));
    expect(r.state.party.members.map((m) => m.hp)).toEqual(st.party.members.map(() => 1));
    expect(gold(r.state)).toBe(gold(st));
    expect(r.state.victories).toEqual({});
    expect(r.state.story.flags.ford_cleared).not.toBe(true);
    expect(r.state.pendingBattle).toBeUndefined();
    expect(r.headline).toBe('The fight at Gravewatch Ford is lost.');
    expect(r.lines[0]).toMatch(/pulls back across the river/);
    expect(r.lines.some((l) => /XP|level up/.test(l))).toBe(false);
    expect(r.state.log.at(-1)).toBe(`Gravewatch Ford: defeat in round ${b.round}.`);
  });

  it('a hero left at camp with 0 HP still gets the XP when the party wins, and wakes at 1 HP', () => {
    const st = game();
    st.party.members[2].hp = 0;
    const b = ford(st);
    expect(b.units.some((u) => u.id === unitIds(st)[2])).toBe(false);
    finish(b, true);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', 'haterades', b);
    expect(r.state.party.members[2].xp).toBe(st.party.members[2].xp + FORD.xpEach);
    expect(r.state.party.members[2].hp).toBe(1);
  });
});

describe('battle aftermath: level-up line', () => {
  it('given heroes close to the next level, when the win pushes them over, then the result names them', () => {
    const st = game();
    st.party.members[0].xp = xpForLevel(4) - 1;
    st.party.members[1].xp = xpForLevel(4) - 1;
    const b = ford(st);
    const down = b.unit(unitIds(st)[1]);
    down.hp = -1;
    down.down = true;
    finish(b, true);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', 'haterades', b);
    // The fallen hero gets the XP too (D-180), so both are named.
    const first = st.party.members[0].name.split(' ')[0];
    const second = st.party.members[1].name.split(' ')[0];
    expect(r.levelUp).toEqual([st.party.members[0].name, st.party.members[1].name]);
    expect(r.lines.at(-1)).toBe(`Ready to level up: ${first}, ${second}. Open the menu, then Party.`);
  });

  it('given a defeat, then no level-up line even when a hero already has the XP', () => {
    const st = game();
    st.party.members[0].xp = xpForLevel(4);
    const b = ford(st);
    finish(b, false);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', 'monsters', b);
    expect(r.levelUp).toEqual([]);
    expect(r.lines.some((l) => l.startsWith('Ready to level up'))).toBe(false);
  });
});

describe('battle aftermath: the bet with Theodogre', () => {
  const duel = (st: GameState): Battle => startFieldBattle('market_duel', st.party, 'normal', 3);

  it('given a win with a 100 gp bet, then the story pays the bet once, sets the result, and every hero gets the XP', () => {
    const st = game(customParty(), 'market_duel');
    st.story.flags.duel_wager = 100;
    const b = duel(st);
    expect(b.units.filter((u) => u.side === 'haterades')).toHaveLength(st.party.members.length);
    finish(b, true);
    const r = battleAftermath(st, story, world, 'market_duel', 'haterades', b);
    expect(r.state.story.flags.duel_result).toBe('won');
    expect(r.state.story.flags.theodogre_axe).toBe('held');
    expect(gold(r.state)).toBe(gold(st) + 100);
    expect(r.state.party.members.map((m) => m.xp)).toEqual(st.party.members.map((m) => m.xp + DUEL.xpEach));
    expect(r.state.victories).toEqual({ market_duel: 1 });
    expect(r.headline).toBe('You win the bet.');
    expect(r.lines).toContain(`Each hero gains ${DUEL.xpEach} XP, fallen heroes too.`);
    expect(r.lines).toContain('You win the bet: +100 gp.');
    expect(r.lines).toContain('Theodogre and the Haterades yield.');
    expect(r.lines).toContain(BET_HEAL_LINE);
    expect(r.state.party.members.map((m) => m.hp)).toEqual(r.state.party.members.map((m) => derive(m).hpMax));
    expect(r.state.pendingBattle).toBeUndefined();
  });

  for (const wager of [100, 150]) {
    it(`given a loss with a ${wager} gp bet, then the story takes the bet, gives no XP, and moves on to the ford`, () => {
      const st = game(customParty(), 'market_duel');
      st.story.flags.duel_wager = wager;
      st.story.flags.gold = 150;
      const b = duel(st);
      finish(b, false);
      const r = battleAftermath(st, story, world, 'market_duel', 'monsters', b);
      expect(r.state.story.flags.duel_result).toBe('lost');
      expect(gold(r.state)).toBe(150 - wager);
      expect(r.state.party.members.map((m) => m.xp)).toEqual(st.party.members.map((m) => m.xp));
      expect(r.state.victories.market_duel).toBeUndefined();
      expect(r.headline).toBe('You lose the bet.');
      expect(r.lines).toContain(`You lose the bet: -${wager} gp, and no XP.`);
      expect(r.lines.some((l) => l.startsWith('Each hero gains'))).toBe(false);
      expect(r.lines).toContain(BET_HEAL_LINE);
      expect(r.state.party.members.map((m) => m.hp)).toEqual(r.state.party.members.map((m) => derive(m).hpMax));
      expect(currentGoal(story.quests.find((q) => q.id === 'main_story')!, r.state.story)?.id).toBe('to_the_ford');
    });
  }

  it('given a fight for pride (no bet), then no gold changes hands either way', () => {
    for (const won of [true, false]) {
      const st = game(customParty(), 'market_duel');
      st.story.flags.duel_wager = 0;
      st.story.flags.gold = 40;
      const b = duel(st);
      finish(b, won);
      const r = battleAftermath(st, story, world, 'market_duel', won ? 'haterades' : 'monsters', b);
      expect(gold(r.state)).toBe(40);
      expect(r.lines.some((l) => l.includes('bet:'))).toBe(false);
      if (!won) expect(r.lines).toContain('No XP for a lost fight.');
    }
  });

  it('story dice for the result use the run counter, so the same state gives the same result', () => {
    const st = game(customParty(), 'market_duel');
    const b = duel(st);
    finish(b, true);
    const a = battleAftermath(st, story, world, 'market_duel', 'haterades', b);
    const c = battleAftermath(st, story, world, 'market_duel', 'haterades', b);
    expect(c.state).toEqual(a.state);
    expect(c.lines).toEqual(a.lines);
  });
});

describe('XP for a level', () => {
  it('given the suggested or the premade Haterades party wins the duel and then the ford with everyone standing, then every hero can reach level 4, and the two give exactly one level (3000 XP)', () => {
    expect(DUEL.xpEach + FORD.xpEach).toBe(xpForLevel(4) - xpForLevel(3));
    for (const [name, party] of [['suggested', customParty], ['premade Haterades', (): Party => ({ mode: 'haterades', members: premadeParty(), bag: {} })]] as const) {
      let st = game(party(), 'market_duel');
      expect(st.party.members.every((m) => m.level === 3 && m.xp === xpForLevel(3)), name).toBe(true);
      let b = startFieldBattle('market_duel', st.party, 'normal', 5);
      finish(b, true);
      st = battleAftermath(st, story, world, 'market_duel', 'haterades', b).state;
      expect(st.party.members.some((m) => canLevelUp(m)), name).toBe(false);
      holdBattle(st, 'gravewatch_ford');
      b = ford(st);
      finish(b, true);
      const r = battleAftermath(st, story, world, 'gravewatch_ford', 'haterades', b);
      for (const m of r.state.party.members) expect(canLevelUp(m), `${name}: ${m.name}`).toBe(true);
      expect(r.levelUp, name).toEqual(r.state.party.members.map((m) => m.name));
    }
  });
});

describe('replaceState', () => {
  it('copies the new state into the live object and drops keys the new state lacks', () => {
    const live = game();
    const party = live.party;
    const next = JSON.parse(JSON.stringify(live)) as GameState;
    delete next.pendingBattle;
    next.victories.gravewatch_ford = 1;
    replaceState(live, next);
    expect(live).toEqual(next);
    expect('pendingBattle' in live).toBe(false);
    expect(live.party).not.toBe(party);
  });

  it('works through a session update, so listeners hear the change once', () => {
    const s = new Session(game(), story);
    let heard = 0;
    s.on(() => heard++);
    const b = ford(s.state);
    finish(b, true);
    const r = battleAftermath(s.state, story, world, 'gravewatch_ford', 'haterades', b);
    s.update((st) => replaceState(st, r.state));
    expect(heard).toBe(1);
    expect(s.state.victories.gravewatch_ford).toBe(1);
    expect(s.state.pendingBattle).toBeUndefined();
  });
});

describe('battle aftermath: camp supports', () => {
  it('given a first ford win, then every pair that fought gains 1 bond and the result has one short camp line', () => {
    const st = game();
    const b = ford(st);
    finish(b, true);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', 'haterades', b);
    const n = b.units.filter((u) => u.side === 'haterades').length;
    const bonds = Object.values(r.state.camp?.bonds ?? {});
    expect(bonds).toHaveLength((n * (n - 1)) / 2);
    expect(bonds.every((v) => v === 1)).toBe(true);
    const campLines = r.lines.filter((l) => /grew closer/.test(l));
    expect(campLines).toEqual(n > 3 ? [`${(n * (n - 1)) / 2} pairs of heroes grew closer. See Camp in the menu.`] : campLines);
    expect(campLines.length).toBeGreaterThan(0);
    expect(campLines.length).toBeLessThanOrEqual(2);
  });

  it('given a loss, then no bonds change', () => {
    const st = game();
    const b = ford(st);
    finish(b, false);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', 'monsters', b);
    expect(r.state.camp).toBeUndefined();
    expect(r.lines.some((l) => /grew closer/.test(l))).toBe(false);
  });
});
