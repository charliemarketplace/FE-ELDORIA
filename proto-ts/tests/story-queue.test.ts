/**
 * Queued cutscenes and choices (src/story/queue.ts), in-battle story events (src/rpg/battleStory.ts), and the
 * choices-made list (StoryState.made) with its save repair. Built on a small story written here, so this file needs
 * no YAML and runs without the yaml package. tests/story-queue-data.test.ts checks the same paths on the real story.
 */
import { describe, expect, it } from 'vitest';
import { battleStoryEvents, battleStoryStep, mapActionNotes, watchBattle, type BattleView } from '../src/rpg/battleStory';
import { choiceRows, choicesForJournal, choicesMade, madeFromLog } from '../src/rpg/journal';
import { repair } from '../src/rpg/save';
import { apply, choose, fire, newState } from '../src/story/engine';
import { marksForOldSave, nextQueued, offerScene, waitingQueued } from '../src/story/queue';
import type { Choice, Cutscene, Story, StoryMap, StoryState } from '../src/story/types';

const noRoll = (): number => {
  throw new Error('no roll expected');
};

const option = (id: string, effects: Choice['options'][number]['effects'], when?: Choice['options'][number]['when']) => ({
  id, text: `Pick ${id}`, effects, short_term: 'now', long_term: 'later', ...(when ? { when } : {}),
});

const croc: Choice = {
  id: 'second_croc',
  title: 'The second crocodile',
  source: 'test',
  prompt: 'A second crocodile waits. Fight it?',
  when: { flag: 'croc_two', is: 'alive' },
  options: [option('fight', [{ set: { croc_two: 'fighting' } }]), option('leave', [{ set: { croc_two: 'left' } }, { battle: 'next_floor' }])],
};
const door: Choice = {
  id: 'door',
  title: 'The door',
  source: 'test',
  prompt: 'Open it?',
  options: [option('open', [{ set: { door_open: true } }, { cutscene: 'after_door' }], { flag: 'door_open', is: false })],
};
const scene = (id: string, extra: Partial<Cutscene> = {}): Cutscene => ({ id, title: id, source: 'test', location: 'test', cast: [], lines: [{ stage: id }], ...extra });
const floor: StoryMap = {
  id: 'test_floor',
  title: 'Test floor',
  source: 'test',
  art_ref: 'none',
  size: [6, 6],
  weather: 'none',
  features: [],
  foes: [],
  objectives: { win: ['win'] },
  triggers: [
    { id: 'every_round', on: 'round_start', do: [{ map: 'show_next_arc' }] },
    { id: 'round_two', on: 'round_start', round: 2, once: true, do: [{ add: { gold: 1 } }] },
    { id: 'first_croc', on: 'foe_defeated', target: 'croc_1', when: { flag: 'croc_two', is: 'alive' }, do: [{ offer: 'second_croc' }] },
    { id: 'all_crocs', on: 'foe_defeated', target: 'all_crocs', do: [{ add: { gold: 10 } }] },
    { id: 'exit', on: 'unit_enters_zone', target: 'exit', once: true, do: [{ map: 'end_trial_early' }, { cutscene: 'outro' }] },
    { id: 'last_round', on: 'round_start', round: 8, do: [{ map: 'saldana_ends_duel' }] },
  ],
};
const story: Story = {
  flags: {
    gold: { type: 'int', default: 0, about: 'gold' },
    croc_two: { type: 'enum', values: ['alive', 'fighting', 'left'], default: 'alive', about: 'croc' },
    door_open: { type: 'bool', default: false, about: 'door' },
    late: { type: 'bool', default: false, about: 'late' },
  },
  choices: [croc, door],
  quests: [],
  cutscenes: [scene('intro', { lines: [{ stage: 'intro' }, { do: [{ offer: 'second_croc' }] }] }), scene('after_door'), scene('outro'), scene('late_only', { when: { flag: 'late', is: true } })],
  maps: [floor],
};

const fresh = (): StoryState => newState(story);

describe('queued cutscenes and choices (nextQueued)', () => {
  it('a new game has marks at 0 and an empty list of choices made', () => {
    const st = fresh();
    expect(st.shown).toEqual({ cutscenes: 0, offers: 0 });
    expect(st.made).toEqual([]);
    expect(nextQueued(story, st)).toBeNull();
  });

  it('gives an offered choice as a one-line scene that holds only the choice', () => {
    const st = fresh();
    apply(story, st, [{ offer: 'second_croc' }], noRoll);
    const q = nextQueued(story, st);
    expect(q).toMatchObject({ kind: 'offer', id: 'second_croc' });
    expect(q!.scene).toEqual(offerScene(croc));
    expect(q!.scene.lines).toEqual([{ choice: 'second_croc' }]);
    expect(q!.scene.title).toBe(croc.title);
    expect(st.shown).toEqual({ cutscenes: 0, offers: 1 });
    expect(nextQueued(story, st)).toBeNull();
  });

  it('the pick of a queued choice runs its effects through the story engine and is recorded', () => {
    const st = fresh();
    apply(story, st, [{ offer: 'second_croc' }], noRoll);
    const q = nextQueued(story, st)!;
    choose(story, st, q.id, 'leave', noRoll);
    expect(st.flags.croc_two).toBe('left');
    expect(st.battles).toEqual(['next_floor']);
    expect(st.made).toEqual([{ choice: 'second_croc', option: 'leave' }]);
  });

  it('plays cutscenes first, in queue order, then choices; each once', () => {
    const st = fresh();
    apply(story, st, [{ offer: 'door' }, { cutscene: 'intro' }, { cutscene: 'outro' }], noRoll);
    expect(waitingQueued(st)).toEqual({ cutscenes: ['intro', 'outro'], offers: ['door'] });
    const order = [nextQueued(story, st), nextQueued(story, st), nextQueued(story, st), nextQueued(story, st)].map((q) => q && `${q.kind}:${q.id}`);
    expect(order).toEqual(['cutscene:intro', 'cutscene:outro', 'offer:door', null]);
    expect(waitingQueued(st)).toEqual({ cutscenes: [], offers: [] });
  });

  it('a choice made inside a scene queues its cutscene, and that cutscene comes next', () => {
    const st = fresh();
    apply(story, st, [{ offer: 'door' }], noRoll);
    const q = nextQueued(story, st)!;
    choose(story, st, q.id, 'open', noRoll);
    expect(nextQueued(story, st)).toMatchObject({ kind: 'cutscene', id: 'after_door' });
  });

  it('a cutscene line that offers a choice puts it after the scene', () => {
    const st = fresh();
    apply(story, st, [{ cutscene: 'intro' }], noRoll);
    const first = nextQueued(story, st)!;
    for (const l of first.scene.lines) if ('do' in l) apply(story, st, l.do, noRoll);
    expect(nextQueued(story, st)).toMatchObject({ kind: 'offer', id: 'second_croc' });
  });

  it('skips and marks seen what cannot show now: an unknown id, a failed when, a choice no longer offered or with no options', () => {
    const st = fresh();
    apply(story, st, [{ cutscene: 'nope' }, { cutscene: 'late_only' }, { offer: 'second_croc' }, { offer: 'missing' }, { offer: 'door' }], noRoll);
    st.flags.croc_two = 'left'; // second_croc is no longer offered
    st.flags.door_open = true; // door has no option left
    expect(nextQueued(story, st)).toBeNull();
    expect(st.shown).toEqual({ cutscenes: 2, offers: 3 });
  });

  it('a state with no marks (built by hand) starts at the start of the queues', () => {
    const st = fresh();
    delete st.shown;
    apply(story, st, [{ cutscene: 'outro' }], noRoll);
    expect(nextQueued(story, st)?.id).toBe('outro');
  });

  it('old saves count every queued entry as seen', () => {
    expect(marksForOldSave({ cutscenes: ['a', 'b'], offers: ['c'] })).toEqual({ cutscenes: 2, offers: 1 });
  });
});

describe('in-battle story events (battleStory)', () => {
  const watch = () => watchBattle({ storyMap: 'test_floor', zones: { exit: [{ x: 3, y: 0 }] }, foeGroups: { all_crocs: ['croc_1', 'croc_2'] } })!;
  const view = (round: number, heroAt = { x: 0, y: 0 }, down: string[] = []): BattleView => ({
    round,
    units: [
      { id: 'hero', side: 'haterades', down: false, pos: heroAt },
      { id: 'croc_1', side: 'monsters', down: down.includes('croc_1'), pos: { x: 5, y: 5 } },
      { id: 'croc_2', side: 'monsters', down: down.includes('croc_2'), pos: { x: 5, y: 4 } },
    ],
  });

  it('a battle with no story map gets no watch', () => {
    expect(watchBattle({})).toBeNull();
    expect(watchBattle(undefined)).toBeNull();
  });

  it('fires round_start once per round, catching up rounds a fast fight skipped', () => {
    const w = watch();
    expect(battleStoryEvents(w, view(1))).toEqual([{ on: 'round_start', round: 1 }]);
    expect(battleStoryEvents(w, view(1))).toEqual([]);
    expect(battleStoryEvents(w, view(3))).toEqual([{ on: 'round_start', round: 2 }, { on: 'round_start', round: 3 }]);
  });

  it('fires foe_defeated once per foe, and once for a group when its last member is down', () => {
    const w = watch();
    battleStoryEvents(w, view(1));
    expect(battleStoryEvents(w, view(1, undefined, ['croc_1']))).toEqual([{ on: 'foe_defeated', target: 'croc_1' }]);
    expect(battleStoryEvents(w, view(1, undefined, ['croc_1']))).toEqual([]);
    expect(battleStoryEvents(w, view(1, undefined, ['croc_1', 'croc_2']))).toEqual([
      { on: 'foe_defeated', target: 'croc_2' },
      { on: 'foe_defeated', target: 'all_crocs' },
    ]);
  });

  it('fires unit_enters_zone when a hero steps onto the zone from outside it', () => {
    const w = watch();
    battleStoryEvents(w, view(1));
    expect(battleStoryEvents(w, view(1, { x: 3, y: 0 }))).toEqual([{ on: 'unit_enters_zone', target: 'exit' }]);
    expect(battleStoryEvents(w, view(1, { x: 3, y: 0 }))).toEqual([]);
    battleStoryEvents(w, view(1, { x: 2, y: 0 }));
    expect(battleStoryEvents(w, view(1, { x: 3, y: 0 }))).toEqual([{ on: 'unit_enters_zone', target: 'exit' }]);
  });

  it('a foe in a zone fires nothing; only heroes enter zones', () => {
    const w = watch();
    const v: BattleView = { round: 1, units: [{ id: 'croc_1', side: 'monsters', down: false, pos: { x: 3, y: 0 } }] };
    expect(battleStoryEvents(w, v)).toEqual([{ on: 'round_start', round: 1 }]);
  });

  it('runs the map triggers for each event, with once-only triggers kept once per battle', () => {
    const st = fresh();
    const w = watch();
    let step = battleStoryStep(story, st, w, view(1), noRoll);
    expect(step.ran.map((t) => t.id)).toEqual(['every_round']);
    expect(step.mapActions).toEqual(['show_next_arc']);
    step = battleStoryStep(story, st, w, view(2, { x: 3, y: 0 }, ['croc_1']), noRoll);
    expect(step.ran.map((t) => t.id)).toEqual(['exit', 'first_croc', 'every_round', 'round_two']);
    expect(step.mapActions).toEqual(['end_trial_early', 'show_next_arc']);
    expect(st.flags.gold).toBe(1);
    // The cutscene and the choice that the triggers queued wait for the field.
    expect(waitingQueued(st)).toEqual({ cutscenes: ['outro'], offers: ['second_croc'] });
    // Back out of the zone and in again: the once-only exit trigger does not run again.
    battleStoryStep(story, st, w, view(2), noRoll);
    step = battleStoryStep(story, st, w, view(2, { x: 3, y: 0 }), noRoll);
    expect(step.events).toEqual([{ on: 'unit_enters_zone', target: 'exit' }]);
    expect(step.ran).toEqual([]);
  });

  it('reaches round 8 of a market fight and tells the player it is the last round', () => {
    const st = fresh();
    const w = watch();
    battleStoryStep(story, st, w, view(7), noRoll);
    const step = battleStoryStep(story, st, w, view(8), noRoll);
    expect(step.mapActions).toContain('saldana_ends_duel');
    expect(mapActionNotes(step.mapActions)).toEqual([expect.stringMatching(/last round/)]);
    expect(mapActionNotes(['show_next_arc', 'nope'])).toEqual([]);
  });

  it('fire with the same once set refuses a second run, as the engine does', () => {
    const st = fresh();
    const fired = new Set<string>();
    fire(story, st, 'test_floor', 'round_start', noRoll, { round: 2, fired });
    fire(story, st, 'test_floor', 'round_start', noRoll, { round: 2, fired });
    expect(st.flags.gold).toBe(1);
  });
});

describe('choices made (StoryState.made)', () => {
  it('reads choice rows from the state list, with titles and option text', () => {
    expect(choiceRows([{ choice: 'second_croc', option: 'fight' }, { choice: 'gone_choice', option: 'x' }], story)).toEqual([
      { choiceId: 'second_croc', optionId: 'fight', title: croc.title, text: 'Pick fight' },
      { choiceId: 'gone_choice', optionId: 'x', title: 'Gone Choice', text: 'x' },
    ]);
  });

  it('the Journal reads the state list, so a choice stays after its log line drops off', () => {
    const st = fresh();
    apply(story, st, [], noRoll);
    choose(story, st, 'second_croc', 'fight', noRoll);
    const log = Array.from({ length: 200 }, (_, i) => `line ${i}`); // the Choice line has dropped off the 200-line log
    expect(choicesForJournal({ story: st, log }, story).map((r) => r.choiceId)).toEqual(['second_croc']);
    expect(choicesMade(log, story)).toEqual([]);
  });

  it('a state with no list falls back to the log', () => {
    const st = fresh();
    delete st.made;
    expect(choicesForJournal({ story: st, log: ['Choice: door → open'] }, story)).toEqual([{ choiceId: 'door', optionId: 'open', title: 'The door', text: 'Pick open' }]);
  });

  it('madeFromLog reads both arrow forms and skips other lines', () => {
    expect(madeFromLog(['+5 gp: loot', 'Choice: a → b', 'Choice: c -> d', 'Choice: broken'])).toEqual([
      { choice: 'a', option: 'b' },
      { choice: 'c', option: 'd' },
    ]);
  });
});

describe('save repair of the queue marks and the choices made', () => {
  const oldSave = (story: Record<string, unknown>, log: unknown[] = []): Record<string, unknown> => ({ story, log });

  it('an old save gets marks at the end of its queues and its choices from the log', () => {
    const s = oldSave({ flags: {}, quests: {}, party: [], cutscenes: ['zone_of_truth'], offers: ['second_croc'] }, ['Choice: market_dispute → second_witness', 7]);
    repair(s);
    const st = s.story as StoryState;
    expect(st.shown).toEqual({ cutscenes: 1, offers: 1 });
    expect(st.made).toEqual([{ choice: 'market_dispute', option: 'second_witness' }]);
  });

  it('fixes bad marks into the lists and drops bad entries of the list', () => {
    const s = oldSave({
      flags: {}, quests: {}, party: [], cutscenes: ['a', 'b'], offers: [],
      shown: { cutscenes: 9, offers: -3 },
      made: [{ choice: 'a', option: 'b', extra: 1 }, { choice: 4 }, 'x', null],
    });
    repair(s);
    const st = s.story as StoryState;
    expect(st.shown).toEqual({ cutscenes: 2, offers: 0 });
    expect(st.made).toEqual([{ choice: 'a', option: 'b' }]);
    const t = oldSave({ flags: {}, quests: {}, party: [], cutscenes: ['a', 'b'], offers: ['c'], shown: { cutscenes: 1.7, offers: 'x' } });
    repair(t);
    expect((t.story as StoryState).shown).toEqual({ cutscenes: 1, offers: 1 });
  });

  it('keeps good marks and a good list as they are', () => {
    const s = oldSave({ flags: {}, quests: {}, party: [], cutscenes: ['a', 'b'], offers: ['c'], shown: { cutscenes: 1, offers: 0 }, made: [{ choice: 'a', option: 'b' }] });
    repair(s);
    expect((s.story as StoryState).shown).toEqual({ cutscenes: 1, offers: 0 });
    expect((s.story as StoryState).made).toEqual([{ choice: 'a', option: 'b' }]);
  });
});
