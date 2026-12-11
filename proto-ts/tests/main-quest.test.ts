/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { mainQuests, questLine, questsByStatus } from '../src/rpg/journal';
import { newGameState, Session } from '../src/rpg/session';
import { upgrade } from '../src/rpg/save';
import type { Character } from '../src/rpg/types';
import { runCase, type StoryCase } from '../src/story/cases';
import { currentGoal, fillDefaults, fire } from '../src/story/engine';
import { buildStory, storyTests } from '../src/story/load';
import { validate } from '../src/story/validate';
import type { Quest } from '../src/story/types';
import { afterBattle } from '../src/world/field';
import { buildWorld, withWorldFlags } from '../src/world/load';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const baseStory = buildStory(storyFiles);
const world = buildWorld(worldFiles);
const story = withWorldFlags(baseStory, world);
const ada: Character = {
  id: 'a', name: 'Ada', race: 'human', cls: 'fighter', level: 3, xp: 0,
  base: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 },
  method: 'pointBuy', ranks: {}, feats: [], equipment: { weapon: 'longsword', armor: 'chainmail' },
  role: 'lead', look: { color: '#c44', shape: 'circle' }, hp: 12, respecs: 0,
};
const session = (): Session => new Session(newGameState(story, { seed: 7, party: { mode: 'custom', members: [ada], bag: {} } }), story);

const main = (): Quest => {
  const q = story.quests.find((x) => x.main);
  if (!q) throw new Error('the story has no main quest');
  return q;
};
const goalId = (s: Session): string | undefined => currentGoal(main(), s.state.story)?.id;

describe('main quest', () => {
  it('is active with a plain-words goal in a fresh game', () => {
    const s = session();
    const q = main();
    expect(s.state.story.quests[q.id]).toBe('active');
    const goal = currentGoal(q, s.state.story);
    expect(goal?.id).toBe('meet_saldana');
    expect(goal?.text).toMatch(/Saldana/);
    const line = questLine(q, s.state);
    expect(line.main).toBe(true);
    expect(line.goal).toBe(goal?.text);
    expect(mainQuests(story, s.state).map((x) => x.id)).toEqual([q.id]);
  });

  it('stays out of the side-story groups', () => {
    const s = session();
    const shown = Object.values(questsByStatus(story, s.state)).flat();
    expect(shown.map((x) => x.id)).not.toContain(main().id);
  });

  it('moves on with the story: market scene, duel result, Gravewatch Ford, Saldana', () => {
    const s = session();
    const d20 = () => s.d20();
    s.choose('market_dispute', 'second_witness');
    expect(goalId(s)).toBe('honor_duel');
    s.choose('duel_terms', 'match_wager');
    s.update((st) => fire(story, st.story, 'market_duel', 'battle_won', d20));
    expect(s.state.story.flags.duel_result).toBe('won');
    expect(goalId(s)).toBe('to_the_ford');
    expect(questLine(main(), s.state).notes.join(' ')).toMatch(/won the honor duel/);
    afterBattle(s, world, 'gravewatch_ford', true);
    expect(goalId(s)).toBe('answer_saldana');
    s.choose('saldana_job', 'agree_alone');
    expect(goalId(s)).toBe('chapter_done');
    expect(s.state.story.quests[main().id]).toBe('active');
  });

  it('gives the investigate route its own goals', () => {
    const s = session();
    s.choose('market_dispute', 'investigate');
    expect(goalId(s)).toBe('search_forge');
    s.effects([{ quest: { theodogre_forge: 'done' } }]);
    expect(goalId(s)).toBe('show_contract');
    s.choose('market_dispute', 'present_evidence');
    expect(goalId(s)).toBe('honor_duel');
  });

  it('sends a party that walked away, or lost the duel, on to the ford', () => {
    const walked = session();
    walked.choose('market_dispute', 'stay_out');
    expect(goalId(walked)).toBe('to_the_ford');
    const lost = session();
    lost.choose('market_dispute', 'second_witness');
    lost.choose('duel_terms', 'refuse_exemption');
    lost.update((st) => fire(story, st.story, 'market_duel', 'battle_lost', () => 10));
    expect(goalId(lost)).toBe('to_the_ford');
  });

  it('keeps the market goal when the ford is cleared first', () => {
    const s = session();
    afterBattle(s, world, 'gravewatch_ford', true);
    expect(goalId(s)).toBe('meet_saldana');
  });

  it('becomes active in an old save that never had it', () => {
    const s = session();
    const raw = JSON.parse(JSON.stringify(s.state));
    delete raw.story.quests[main().id];
    raw.story.quests.theodogre_forge = 'active';
    raw.story.flags.theodogre_case = 'investigating';
    const loaded = upgrade(raw);
    fillDefaults(story, loaded.story);
    expect(loaded.story.quests[main().id]).toBe('active');
    expect(loaded.story.quests.theodogre_forge).toBe('active');
    expect(currentGoal(main(), loaded.story)?.id).toBe('search_forge');
  });

  it('also fills missing flags with their defaults', () => {
    const s = session();
    delete s.state.story.flags.duel_result;
    fillDefaults(story, s.state.story);
    expect(s.state.story.flags.duel_result).toBe('none');
  });
});

describe('main quest data', () => {
  it('passes the checker with the field flags', () => {
    expect(validate(baseStory, { fieldFlags: world.flags })).toEqual([]);
  });

  it('flags a goal that names an unknown flag', () => {
    const bad = { ...baseStory, quests: [{ ...main(), goals: [...(main().goals ?? []), { id: 'x', text: 'X.', when: { flag: 'no_such_flag', is: true } }] }] };
    expect(validate(bad, { fieldFlags: world.flags }).join('\n')).toMatch(/no_such_flag/);
  });

  it('has a story/tests case for every goal', () => {
    const cases = storyTests(storyFiles) as StoryCase[];
    const covered = new Set(cases.flatMap((c) => Object.values(c.then.goals ?? {})));
    for (const g of main().goals ?? []) expect(covered, `goal ${g.id}`).toContain(g.id);
  });

  it('runs the goal cases against the story with field flags', () => {
    const cases = (storyTests(storyFiles) as StoryCase[]).filter((c) => c.then.goals);
    expect(cases.length).toBeGreaterThan(0);
    for (const c of cases) expect(runCase(story, c), c.name).toEqual([]);
  });

  it('reports a wrong goal in a case', () => {
    expect(runCase(story, { name: 'x', then: { goals: { [main().id]: 'to_the_ford' } } })).toEqual([
      `goal of ${main().id}: expected "to_the_ford", got "meet_saldana"`,
    ]);
  });
});
