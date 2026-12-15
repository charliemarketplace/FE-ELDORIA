import type {
  Choice,
  ChoiceOption,
  Condition,
  Cutscene,
  CutsceneLine,
  Effect,
  MapTrigger,
  Quest,
  QuestGoal,
  QuestStatus,
  Story,
  StoryState,
  TriggerEvent,
  Value,
} from './types';

/** A d20 source. The game passes its seeded Rng; tests pass fixed rolls. */
export type D20 = () => number;

/** New-game state: every flag at its default, every quest hidden. */
export function newState(story: Story, party: string[] = [], skills: Record<string, number> = {}): StoryState {
  const flags: Record<string, Value> = {};
  for (const [id, def] of Object.entries(story.flags)) flags[id] = def.default;
  const quests: Record<string, QuestStatus> = {};
  for (const q of story.quests) quests[q.id] = 'hidden';
  const state: StoryState = {
    flags, quests, party, skills, cutscenes: [], offers: [], battles: [], mapActions: [], shown: { cutscenes: 0, offers: 0 }, made: [],
  };
  refreshQuests(story, state);
  return state;
}

export function test(cond: Condition | undefined, state: StoryState): boolean {
  if (!cond) return true;
  if ('all' in cond) return cond.all.every((c) => test(c, state));
  if ('any' in cond) return cond.any.some((c) => test(c, state));
  if ('none' in cond) return !cond.none.some((c) => test(c, state));
  if ('quest' in cond) return state.quests[cond.quest] === cond.is;
  if ('party_has' in cond) return state.party.includes(cond.party_has);
  const v = state.flags[cond.flag];
  if (cond.is !== undefined && v !== cond.is) return false;
  if (cond.not !== undefined && v === cond.not) return false;
  if (cond.gte !== undefined && !(typeof v === 'number' && v >= cond.gte)) return false;
  if (cond.lte !== undefined && !(typeof v === 'number' && v <= cond.lte)) return false;
  if (cond.in !== undefined && !cond.in.includes(v)) return false;
  return true;
}

export function apply(story: Story, state: StoryState, effects: Effect[], d20: D20): void {
  for (const e of effects) {
    if ('set' in e) Object.assign(state.flags, e.set);
    else if ('add' in e) for (const [k, n] of Object.entries(e.add)) state.flags[k] = Number(state.flags[k]) + n;
    else if ('quest' in e) {
      for (const [id, status] of Object.entries(e.quest)) {
        const was = state.quests[id];
        state.quests[id] = status;
        const q = story.quests.find((x) => x.id === id);
        if (q && was !== status && status === 'done' && q.on_done) apply(story, state, q.on_done, d20);
        if (q && was !== status && status === 'failed' && q.on_fail) apply(story, state, q.on_fail, d20);
      }
    }
    else if ('cutscene' in e) state.cutscenes.push(e.cutscene);
    else if ('offer' in e) state.offers.push(e.offer);
    else if ('battle' in e) state.battles.push(e.battle);
    else if ('map' in e) state.mapActions.push(e.map);
    else if ('check' in e) {
      const total = d20() + (state.skills[e.check.skill] ?? 0);
      apply(story, state, total >= e.check.dc ? e.check.on_success : e.check.on_fail, d20);
    }
  }
  refreshQuests(story, state);
}

/** Hidden main quests become active. Hidden quests whose unlock condition now holds become available. */
export function refreshQuests(story: Story, state: StoryState): void {
  for (const q of story.quests) {
    if (state.quests[q.id] !== 'hidden') continue;
    if (q.main) state.quests[q.id] = 'active';
    else if (q.unlock_when && test(q.unlock_when, state)) state.quests[q.id] = 'available';
  }
}

/**
 * For a state from an older save: flags and quests added to the story since get their defaults
 * (a missing main quest becomes active), then quests refresh.
 */
export function fillDefaults(story: Story, state: StoryState): void {
  for (const [id, def] of Object.entries(story.flags)) if (!(id in state.flags)) state.flags[id] = def.default;
  for (const q of story.quests) if (!(q.id in state.quests)) state.quests[q.id] = 'hidden';
  refreshQuests(story, state);
}

/** The quest's current goal: the last goal in story order whose `when` holds. */
export function currentGoal(quest: Quest, state: StoryState): QuestGoal | undefined {
  let goal: QuestGoal | undefined;
  for (const g of quest.goals ?? []) if (test(g.when, state)) goal = g;
  return goal;
}

export function offered(choice: Choice, state: StoryState): boolean {
  return test(choice.when, state);
}

/** The prompt for the state: the first of `prompts` whose condition holds, else `prompt`. */
export function promptFor(choice: Choice, state: StoryState): string {
  return choice.prompts?.find((p) => test(p.when, state))?.text ?? choice.prompt;
}

/** The cutscene lines whose `when` holds for this state, in order (conditions read before any `do` line runs). */
export function sceneLines(scene: Cutscene, state: StoryState): CutsceneLine[] {
  return scene.lines.filter((l) => test(l.when, state));
}

/** Who speaks, line by line, in a cutscene for this state (NPC ids and party slots). */
export function sceneSpeakers(scene: Cutscene, state: StoryState): string[] {
  return sceneLines(scene, state).flatMap((l) => ('say' in l ? [l.say.who] : []));
}

export function optionsFor(choice: Choice, state: StoryState): ChoiceOption[] {
  return choice.options.filter((o) => test(o.when, state));
}

function findChoice(story: Story, id: string): Choice {
  const c = story.choices.find((x) => x.id === id);
  if (!c) throw new Error(`no choice "${id}"`);
  return c;
}

/** Pick one option. Throws if the choice or the option is not on offer. */
export function choose(story: Story, state: StoryState, choiceId: string, optionId: string, d20: D20): void {
  const choice = findChoice(story, choiceId);
  if (!offered(choice, state)) throw new Error(`choice "${choiceId}" is not offered now`);
  const opt = optionsFor(choice, state).find((o) => o.id === optionId);
  if (!opt) throw new Error(`option "${choiceId}.${optionId}" is not offered now`);
  // Recorded before the effects run, so the list stays in the order the player chose, also when an effect leads on.
  (state.made ??= []).push({ choice: choiceId, option: optionId });
  apply(story, state, opt.effects, d20);
}

/**
 * Run a map's triggers for one battle event. `fired` holds the ids of
 * once-only triggers that already ran in this battle.
 */
export function fire(
  story: Story,
  state: StoryState,
  mapId: string,
  event: TriggerEvent,
  d20: D20,
  opts: { round?: number; target?: string; fired?: Set<string> } = {},
): MapTrigger[] {
  const map = story.maps.find((m) => m.id === mapId);
  if (!map) throw new Error(`no map "${mapId}"`);
  const ran: MapTrigger[] = [];
  for (const t of map.triggers) {
    if (t.on !== event) continue;
    if (t.round !== undefined && t.round !== opts.round) continue;
    if (t.target !== undefined && t.target !== opts.target) continue;
    if (t.once && opts.fired?.has(t.id)) continue;
    if (!test(t.when, state)) continue;
    apply(story, state, t.do, d20);
    opts.fired?.add(t.id);
    ran.push(t);
  }
  return ran;
}
