import { choose, currentGoal, fire, newState, offered, optionsFor, apply, sceneSpeakers } from './engine';
import type { QuestStatus, Story, StoryState, TriggerEvent, Value } from './types';

export interface StoryCase {
  name: string;
  given?: {
    flags?: Record<string, Value>;
    quests?: Record<string, QuestStatus>;
    party?: string[];
    skills?: Record<string, number>;
    rolls?: number[];
  };
  when?: Array<
    | { choose: string }
    | { event: { map: string; on: TriggerEvent; round?: number; target?: string } }
    | { quest: Record<string, QuestStatus> }
  >;
  then: {
    flags?: Record<string, Value>;
    quests?: Record<string, QuestStatus>;
    offered?: string[];
    not_offered?: string[];
    options?: Record<string, string[]>;
    cutscenes?: string[];
    offers?: string[];
    battles?: string[];
    map_actions?: string[];
    /** quest id -> the id of its current goal. */
    goals?: Record<string, string>;
    /** cutscene id -> the speakers of the say lines that play now, in order. */
    speakers?: Record<string, string[]>;
    error?: string;
  };
}

/** Runs one given/when/then case. Returns the problems found; empty means it passed. */
export function runCase(story: Story, c: StoryCase): string[] {
  const g = c.given ?? {};
  const state: StoryState = newState(story, g.party ?? [], g.skills ?? {});
  Object.assign(state.flags, g.flags ?? {});
  Object.assign(state.quests, g.quests ?? {});
  const rolls = [...(g.rolls ?? [])];
  const d20 = () => {
    const r = rolls.shift();
    if (r === undefined) throw new Error('the test ran out of d20 rolls; add more under given.rolls');
    return r;
  };
  apply(story, state, [], d20); // refresh quests for the given state
  const fired = new Set<string>();
  const problems: string[] = [];
  let error = '';
  try {
    for (const step of c.when ?? []) {
      if ('choose' in step) {
        const [choiceId, optionId] = step.choose.split('.');
        choose(story, state, choiceId, optionId, d20);
      } else if ('event' in step) {
        const e = step.event;
        fire(story, state, e.map, e.on, d20, { round: e.round, target: e.target, fired });
      } else if ('quest' in step) {
        apply(story, state, [{ quest: step.quest }], d20);
      }
    }
  } catch (e) {
    error = (e as Error).message;
  }
  const t = c.then;
  if (t.error !== undefined) {
    if (!error.includes(t.error)) problems.push(`expected an error with "${t.error}", got ${error ? `"${error}"` : 'none'}`);
    return problems;
  }
  if (error) return [`unexpected error: ${error}`];
  const eq = (what: string, got: unknown, want: unknown) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };
  for (const [k, v] of Object.entries(t.flags ?? {})) eq(`flag ${k}`, state.flags[k], v);
  for (const [k, v] of Object.entries(t.quests ?? {})) eq(`quest ${k}`, state.quests[k], v);
  for (const id of t.offered ?? []) {
    const ch = story.choices.find((x) => x.id === id);
    if (!ch || !offered(ch, state)) problems.push(`choice ${id} should be offered`);
  }
  for (const id of t.not_offered ?? []) {
    const ch = story.choices.find((x) => x.id === id);
    if (ch && offered(ch, state)) problems.push(`choice ${id} should not be offered`);
  }
  for (const [id, want] of Object.entries(t.options ?? {})) {
    const ch = story.choices.find((x) => x.id === id);
    eq(`options of ${id}`, ch ? optionsFor(ch, state).map((o) => o.id) : null, want);
  }
  if (t.cutscenes) eq('cutscenes', state.cutscenes, t.cutscenes);
  if (t.offers) eq('offers', state.offers, t.offers);
  if (t.battles) eq('battles', state.battles, t.battles);
  if (t.map_actions) eq('map actions', state.mapActions, t.map_actions);
  for (const [id, want] of Object.entries(t.goals ?? {})) {
    const q = story.quests.find((x) => x.id === id);
    if (!q) problems.push(`goal of ${id}: no such quest`);
    else eq(`goal of ${id}`, currentGoal(q, state)?.id ?? null, want);
  }
  for (const [id, want] of Object.entries(t.speakers ?? {})) {
    const scene = story.cutscenes.find((x) => x.id === id);
    if (!scene) problems.push(`speakers of ${id}: no such cutscene`);
    else eq(`speakers of ${id}`, sceneSpeakers(scene, state), want);
  }
  return problems;
}
