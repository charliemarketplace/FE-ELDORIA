/// <reference types="vite/client" />
/**
 * Reloading the page in the middle of a story battle (the market duel). main.ts autosaves just before a
 * battle starts; Continue must go straight back into that battle with the terms already chosen, so the
 * player never sees the terms again and no choice applies its effects twice.
 */
import { describe, expect, it } from 'vitest';
import { holdBattle, openFieldBattle, pendingBattle, releaseBattle, storyEventsFor } from '../src/rpg/battles';
import { startingBag, suggestedParty } from '../src/rpg/character';
import { load, memoryStore, save, upgrade } from '../src/rpg/save';
import { newGameState, Session } from '../src/rpg/session';
import type { GameState } from '../src/rpg/types';
import { autoBattle } from '../src/rules/ai';
import { fire, offered } from '../src/story/engine';
import { buildStory } from '../src/story/load';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);
const clock = (): string => '2026-12-11T00:00:00.000Z';
const terms = story.choices.find((c) => c.id === 'duel_terms')!;

const witnessed = (): Session => {
  const members = suggestedParty();
  const s = new Session(newGameState(story, { seed: 11, party: { mode: 'custom', members, bag: startingBag(members) } }), story);
  s.update((st) => {
    st.story.flags.theodogre_case = 'witnessed';
    st.story.flags.gold = 150;
  });
  return s;
};

/** main.ts startBattle up to the autosave: the battle is held in the state, then saved. */
const saveBeforeBattle = (s: Session, store = memoryStore()) => {
  holdBattle(s.state, 'market_duel');
  save(store, 'auto', s.state, clock);
  return store;
};

/** main.ts endBattle: story events for the result, the held battle released. */
const endBattle = (s: Session, battleId: string, won: boolean): void => {
  s.update((st) => {
    releaseBattle(st);
    for (const e of storyEventsFor(battleId, won)) fire(s.story, st.story, e.map, e.on, () => s.d20());
  });
};

describe('reload during the market duel', () => {
  it('Continue resumes the duel; raise_wager adds fame once and the terms are not offered again', () => {
    const s = witnessed();
    expect(offered(terms, s.state.story)).toBe(true);
    s.choose('duel_terms', 'raise_wager'); // the cutscene's choice button
    expect(s.state.story.flags.fame).toBe(1);
    expect(s.state.story.battles).toEqual(['market_duel']);
    const store = saveBeforeBattle(s);
    const first = openFieldBattle(s, 'market_duel'); // the battle the player was in when the page reloaded

    // Reload, Continue.
    const loaded = new Session(load(store, 'auto'), story);
    expect(pendingBattle(loaded.state)).toBe('market_duel');
    expect(loaded.state.story.flags.fame).toBe(1);
    expect(loaded.state.story.flags.duel_wager).toBe(150);

    // Continue starts the same duel again, with the same seed, so the player cannot reroll it.
    const again = openFieldBattle(loaded, 'market_duel');
    expect(again.seed).toBe(first.seed);
    const out = autoBattle(again);
    endBattle(loaded, 'market_duel', out === 'haterades');

    expect(loaded.state.story.flags.fame).toBe(1);
    expect(loaded.state.story.flags.duel_result).toBe(out === 'haterades' ? 'won' : 'lost');
    expect(loaded.state.story.flags.gold).toBe(out === 'haterades' ? 300 : 0);
    expect(offered(terms, loaded.state.story)).toBe(false);
    expect(() => loaded.choose('duel_terms', 'raise_wager')).toThrow(/not offered/);

    // The save after the battle no longer holds it: the next Continue goes to the field.
    save(store, 'auto', loaded.state, clock);
    expect(pendingBattle(load(store, 'auto'))).toBeNull();
  });

  it('a second reload during the resumed duel still resumes it and changes nothing', () => {
    const s = witnessed();
    s.choose('duel_terms', 'raise_wager');
    const store = saveBeforeBattle(s);
    const one = new Session(load(store, 'auto'), story);
    // main.ts autosaves again as the resumed battle starts.
    saveBeforeBattle(one, store);
    const two = new Session(load(store, 'auto'), story);
    expect(pendingBattle(two.state)).toBe('market_duel');
    expect(two.state.story.flags.fame).toBe(1);
    expect(two.state.rolls).toBe(s.state.rolls);
  });

  it('works for any held field battle, and ignores a missing or unknown one', () => {
    const s = witnessed();
    expect(pendingBattle(s.state)).toBeNull();
    holdBattle(s.state, 'gravewatch_ford');
    expect(pendingBattle(s.state)).toBe('gravewatch_ford');
    releaseBattle(s.state);
    expect(pendingBattle(s.state)).toBeNull();
    s.state.pendingBattle = 'no_such_battle';
    expect(pendingBattle(s.state)).toBeNull();
  });

  it('an old save without the field loads, and a damaged value is dropped', () => {
    const s = witnessed();
    const raw = JSON.parse(JSON.stringify(s.state)) as Record<string, unknown>;
    expect(pendingBattle(upgrade(raw))).toBeNull();
    raw.pendingBattle = 42;
    const fixed: GameState = upgrade(raw);
    expect('pendingBattle' in fixed).toBe(false);
  });
});
