/// <reference types="vite/client" />
/**
 * The story queues and in-battle story events on the real story data (story/, world/). Needs the yaml package, as
 * every test that loads the story does. tests/story-queue.test.ts checks the same code on a small story with no YAML.
 */
import { describe, expect, it } from 'vitest';
import { DUEL_ROUNDS } from '../src/rpg/arenas';
import { battleSetup, FIELD_BATTLES, startFieldBattle, storyEventsFor } from '../src/rpg/battles';
import { battleStoryStep, mapActionNotes, watchBattle, type BattleView } from '../src/rpg/battleStory';
import { startingBag, suggestedParty } from '../src/rpg/character';
import { choicesForJournal } from '../src/rpg/journal';
import { repair } from '../src/rpg/save';
import { newGameState, Session } from '../src/rpg/session';
import type { GameState, Party } from '../src/rpg/types';
import { autoBattle } from '../src/rules/ai';
import { fire, newState } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import { nextQueued } from '../src/story/queue';
import type { TriggerEvent } from '../src/story/types';
import { buildWorld, withWorldFlags } from '../src/world/load';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = withWorldFlags(buildStory(storyFiles), buildWorld(worldFiles));
const noRoll = (): number => {
  throw new Error('no roll expected');
};
const party = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};

/** Events the game fires: battle_start (openFieldBattle), the in-battle ones (battleStory), won and lost (aftermath). */
const FIRED: TriggerEvent[] = ['battle_start', 'round_start', 'foe_defeated', 'unit_enters_zone', 'battle_won', 'battle_lost'];

describe('battle story events on the real story maps', () => {
  const tied = Object.values(FIELD_BATTLES).filter((b) => b.storyMap);

  it('every field battle with a story map points at a real map, and every trigger there can fire', () => {
    expect(tied.map((b) => b.id)).toEqual(expect.arrayContaining(['gravewatch_crypt', 'market_duel']));
    for (const b of tied) {
      const map = story.maps.find((m) => m.id === b.storyMap);
      expect(map, b.id).toBeDefined();
      for (const t of map!.triggers) {
        expect(FIRED, `${b.id} ${t.id}`).toContain(t.on);
        if (t.on === 'unit_enters_zone') expect(Object.keys(b.zones ?? {}), `${b.id} ${t.id}: zone`).toContain(t.target);
        if (t.on === 'foe_defeated' && t.target) {
          const foes = ['story', 'normal', 'hard'].flatMap((d) => battleSetup(b.id, party(), d as 'normal').map((s) => s.def.id));
          expect([...foes, ...Object.keys(b.foeGroups ?? {})], `${b.id} ${t.id}: foe`).toContain(t.target);
        }
      }
    }
  });

  it('no field battle keeps a win flag: the field trigger sets ford_cleared', () => {
    for (const b of Object.values(FIELD_BATTLES)) expect('winFlag' in b, b.id).toBe(false);
  });

  it('the market fight: Saldana warns at the start of its last round, and only then', () => {
    const trigger = story.maps.find((m) => m.id === 'market_duel')!.triggers.find((t) => t.id === 'saldana_stops_it')!;
    expect(trigger.round).toBe(DUEL_ROUNDS);
    const st = newState(story);
    const w = watchBattle(FIELD_BATTLES.market_duel)!;
    const view = (round: number): BattleView => ({ round, units: [] });
    for (let r = 1; r < DUEL_ROUNDS; r++) expect(battleStoryStep(story, st, w, view(r), noRoll).mapActions).toEqual([]);
    const last = battleStoryStep(story, st, w, view(DUEL_ROUNDS), noRoll);
    expect(last.ran.map((t) => t.id)).toEqual(['saldana_stops_it']);
    expect(mapActionNotes(last.mapActions)).toHaveLength(1);
  });

  it('a real crypt fight, played out, fires every round and the mummy going down, then battle_won clears the crypt', () => {
    const st = newState(story);
    const b = startFieldBattle('gravewatch_crypt', party(), 'story', 4242);
    const w = watchBattle(FIELD_BATTLES.gravewatch_crypt)!;
    battleStoryStep(story, st, w, b, noRoll);
    autoBattle(b);
    const step = battleStoryStep(story, st, w, b, noRoll);
    const rounds = step.events.filter((e) => e.on === 'round_start').map((e) => e.round);
    expect(rounds).toEqual(Array.from({ length: b.round - 1 }, (_, i) => i + 2));
    const won = b.outcome() === 'haterades';
    expect(step.events.some((e) => e.on === 'foe_defeated' && e.target === 'mummy')).toBe(won);
    for (const e of storyEventsFor('gravewatch_crypt', won)) fire(story, st, e.map, e.on, noRoll);
    expect(st.flags.crypt_cleared).toBe(won);
  });

  it('a trial-floor trigger queues its choice, and the queue shows it with its options', () => {
    const st = newState(story);
    fire(story, st, 'fungal_mire', 'foe_defeated', noRoll, { target: 'croc_1' });
    const q = nextQueued(story, st);
    expect(q).toMatchObject({ kind: 'offer', id: 'second_croc' });
    expect(q!.scene.lines).toEqual([{ choice: 'second_croc' }]);
  });

  it('a trigger that queues a cutscene at the win: the queue plays it', () => {
    const st = newState(story);
    fire(story, st, 'sandstorm_crypt', 'battle_won', noRoll);
    expect(nextQueued(story, st)).toMatchObject({ kind: 'cutscene', id: 'the_true_exit' });
  });
});

describe('choices made in a real game', () => {
  it('a choice goes into the story state, and an old save gets it back from the log', () => {
    const s = new Session(newGameState(story, { seed: 5, party: party() }), story);
    s.choose('market_dispute', 'second_witness');
    expect(s.state.story.made).toEqual([{ choice: 'market_dispute', option: 'second_witness' }]);
    expect(choicesForJournal(s.state, story)[0]).toMatchObject({ choiceId: 'market_dispute', optionId: 'second_witness' });
    const old = JSON.parse(JSON.stringify(s.state)) as GameState;
    delete old.story.made;
    delete old.story.shown;
    repair(old as unknown as Record<string, unknown>);
    expect(old.story.made).toEqual(s.state.story.made);
    // The scene that choice queued played in the old build's dialogue box: the old save counts it as seen.
    expect(old.story.cutscenes).toEqual(['zone_of_truth']);
    expect(old.story.shown).toEqual({ cutscenes: 1, offers: 0 });
    expect(nextQueued(story, old.story)).toBeNull();
  });
});
