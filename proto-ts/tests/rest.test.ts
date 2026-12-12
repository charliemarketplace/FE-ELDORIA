/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { battleAftermath } from '../src/rpg/aftermath';
import { holdBattle, startFieldBattle } from '../src/rpg/battles';
import { derive, startingBag, suggestedParty } from '../src/rpg/character';
import { campBlocked, campHealer, campRest, coinRest, INN_FEE, innCost, innRest, partyHurt, REST_HINT } from '../src/rpg/rest';
import { repair } from '../src/rpg/save';
import { newGameState } from '../src/rpg/session';
import type { GameState } from '../src/rpg/types';
import type { Battle } from '../src/rules/battle';
import { fillDefaults } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import { buildWorld, ensureWorldFlags, withWorldFlags } from '../src/world/load';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);

function game(): GameState {
  const members = suggestedParty();
  const st = newGameState(story, { seed: 7, party: { mode: 'custom', members, bag: startingBag(members) } });
  ensureWorldFlags(st.story, world);
  fillDefaults(story, st.story);
  return st;
}

/** Every hero down to this many hit points. */
const wound = (st: GameState, hp = 1): void => {
  for (const m of st.party.members) m.hp = hp;
};
const full = (st: GameState): boolean => st.party.members.every((m) => m.hp === derive(m).hpMax);

/** End a ford battle with every foe down (a win) or every hero down (a loss). */
function finish(b: Battle, won: boolean): void {
  for (const u of b.units) if ((u.side === 'monsters') === won) { u.hp = -1; u.down = true; }
}

describe('resting', () => {
  it('given a hurt party at the inn, when it pays, then everyone is full and the gold is 10 a hero lower', () => {
    const st = game();
    wound(st);
    const gold = Number(st.story.flags.gold);
    const r = innRest(st);
    expect(innCost(st.party)).toBe(INN_FEE * 4);
    expect(Number(st.story.flags.gold)).toBe(gold - 40);
    expect(full(st)).toBe(true);
    expect(r.lines[0]).toContain('40 gp');
  });

  it('given too little gold, then the inn refuses and nothing changes', () => {
    const st = game();
    wound(st);
    st.story.flags.gold = 39;
    expect(() => innRest(st)).toThrow(/costs 40 gp/);
    expect(st.story.flags.gold).toBe(39);
    expect(st.party.members.every((m) => m.hp === 1)).toBe(true);
  });

  it('given a rest coin, then spending it heals everyone and leaves one fewer coin; with none it refuses', () => {
    const st = game();
    wound(st);
    st.story.flags.rest_coins = 1;
    coinRest(st);
    expect(full(st)).toBe(true);
    expect(st.story.flags.rest_coins).toBe(0);
    expect(() => coinRest(st)).toThrow(/no rest coin/);
  });

  it('given the suggested party, then the cleric makes the camp Heal check', () => {
    const st = game();
    const healer = campHealer(st.party);
    expect(healer.name).toBe('Hild Stonebrow');
    expect(healer.mod).toBeGreaterThan(0);
  });

  it('given a camp, then the party cannot camp again until a fight, won or lost, ends', () => {
    const st = game();
    wound(st, 5);
    campRest(st, () => 2);
    expect(campBlocked(st)).toMatch(/already camped/);
    holdBattle(st, 'gravewatch_ford');
    const b = startFieldBattle('gravewatch_ford', st.party, 'normal', 1);
    finish(b, false);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', b.outcome(), b);
    expect(campBlocked(r.state)).toBeNull();
  });

  it('given the inn, then it also lets the party camp again', () => {
    const st = game();
    wound(st, 5);
    campRest(st, () => 2);
    wound(st, 5);
    innRest(st);
    expect(campBlocked(st)).toBeNull();
  });

  it('given a fight that leaves a hero hurt, then the result window says how to heal, once', () => {
    const st = game();
    holdBattle(st, 'gravewatch_ford');
    const b = startFieldBattle('gravewatch_ford', st.party, 'normal', 1);
    b.units.find((u) => u.side === 'haterades')!.hp = 3;
    finish(b, true);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', b.outcome(), b);
    expect(partyHurt(r.state.party)).toBe(true);
    expect(r.lines).toContain(REST_HINT);
    expect(r.state.restHintShown).toBe(true);
    holdBattle(r.state, 'gravewatch_ford');
    const b2 = startFieldBattle('gravewatch_ford', r.state.party, 'normal', 2);
    finish(b2, true);
    expect(battleAftermath(r.state, story, world, 'gravewatch_ford', b2.outcome(), b2).lines).not.toContain(REST_HINT);
  });

  it('given a save with broken rest marks, then repair drops them', () => {
    const raw = { campedSinceFight: 'yes', restHintShown: 1, story: {}, party: {} } as Record<string, unknown>;
    repair(raw);
    expect('campedSinceFight' in raw).toBe(false);
    expect('restHintShown' in raw).toBe(false);
  });

  it('every campfire and the inn show their name on the field', () => {
    const places = Object.values(world.maps).flatMap((m) => m.objects.filter((o) => o.kind === 'camp' || o.kind === 'inn'));
    expect(places.some((o) => o.kind === 'inn')).toBe(true);
    expect(places.filter((o) => o.kind === 'camp').length).toBeGreaterThanOrEqual(3);
    for (const o of places) expect(o.label, o.id).toBe(true);
  });
});
