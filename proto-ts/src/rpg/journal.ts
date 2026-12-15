/**
 * Pure helpers for the journal and log windows: quest lists, branch notes that apply now,
 * choices made, NPC standing words and log rows. No DOM.
 */
import { currentGoal } from '../story/engine';
import type { ChoiceMade, Quest, QuestStatus, Story, Value } from '../story/types';
import type { GameState } from './types';

/** Journal groups: the quest statuses a player sees, plus 'later' for quests whose content is not in this build yet. */
export type ShownStatus = Exclude<QuestStatus, 'hidden'> | 'later';
export type QuestGroups = Record<ShownStatus, Quest[]>;

/** The main story quests the player may see (main: true in quests.yaml), shown above the side stories. */
export function mainQuests(story: Story, state: GameState): Quest[] {
  return story.quests.filter((q) => q.main && (state.story.quests[q.id] ?? 'hidden') !== 'hidden');
}

/**
 * Side stories the player may see, grouped by status. Key order is the display order: active first. Hidden and main
 * quests never appear. A quest marked `later` (no content in this build) is left out while it is only available, so
 * nothing is offered that cannot start; once a choice makes it active (or ends it), it goes in the 'later' group.
 */
export function questsByStatus(story: Story, state: GameState): QuestGroups {
  const out: QuestGroups = { active: [], available: [], done: [], failed: [], later: [] };
  for (const q of story.quests) {
    if (q.main) continue;
    const st = state.story.quests[q.id] ?? 'hidden';
    if (st === 'hidden') continue;
    if (q.later) {
      if (st !== 'available') out.later.push(q);
      continue;
    }
    out[st].push(q);
  }
  return out;
}

export interface QuestLine {
  id: string;
  title: string;
  status: QuestStatus;
  summary: string;
  /** Branch notes that apply now, in plain words. */
  notes: string[];
  /** The main story. */
  main: boolean;
  /** The current goal in plain words, for a quest with goals. */
  goal?: string;
}

/** "flag is value:" / "flag is N or more:" / "flag is N or less:" at the start of a branch note. */
const NOTE_RE = /^([a-z][a-z0-9_]*) is (.+?)( or more| or less)?:\s*(.*)$/s;

/** Title, summary and the branch notes that apply to the current flags. */
export function questLine(quest: Quest, state: GameState): QuestLine {
  const flags = state.story.flags;
  const notes: string[] = [];
  for (const note of quest.branches ?? []) {
    const m = NOTE_RE.exec(note.trim());
    if (!m || !(m[1] in flags)) {
      notes.push(note.trim());
      continue;
    }
    const [, flag, rawValue, bound, text] = m;
    const want = parseValue(rawValue);
    const have = flags[flag];
    let ok: boolean;
    if (bound && typeof want === 'number' && typeof have === 'number') ok = bound === ' or more' ? have >= want : have <= want;
    else ok = have === want;
    if (ok) notes.push(capitalize(text));
  }
  const goal = currentGoal(quest, state.story)?.text;
  return { id: quest.id, title: quest.title, status: state.story.quests[quest.id] ?? 'hidden', summary: quest.summary, notes, main: !!quest.main, ...(goal ? { goal } : {}) };
}

function parseValue(s: string): Value {
  const t = s.trim();
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  return t;
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** "old_tom" -> "Old Tom". */
export function prettyId(id: string): string {
  return id
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

export interface ChoiceRow {
  choiceId: string;
  optionId: string;
  /** The choice title from the story, or the id made readable. */
  title: string;
  /** What the player picked, from the story, or the option id. */
  text: string;
}

/** The choices in the log lines "Choice: <choice> → <option>", oldest first. Only lines still in the log count. */
export function madeFromLog(log: readonly string[]): ChoiceMade[] {
  const out: ChoiceMade[] = [];
  for (const line of log) {
    if (!line.startsWith('Choice:')) continue;
    const m = /^Choice:\s*(\S+)\s*(?:→|->)\s*(\S+)/.exec(line);
    if (m) out.push({ choice: m[1], option: m[2] });
  }
  return out;
}

/** Journal rows for choices made, oldest first, with titles and option text when the story knows them. */
export function choiceRows(made: readonly ChoiceMade[], story?: Story): ChoiceRow[] {
  return made.map(({ choice: choiceId, option: optionId }) => {
    const c = story?.choices.find((x) => x.id === choiceId);
    const o = c?.options.find((x) => x.id === optionId);
    return { choiceId, optionId, title: c?.title ?? prettyId(choiceId), text: o?.text ?? optionId };
  });
}

/**
 * The Journal's Choices made rows for a game: the story state's own list (StoryState.made, D-313). The log keeps only
 * its last 200 lines, so it is read only for a state with no list.
 */
export function choicesForJournal(state: Pick<GameState, 'story' | 'log'>, story?: Story): ChoiceRow[] {
  return choiceRows(state.story.made ?? madeFromLog(state.log), story);
}

/** Choices made, oldest first, from the session log lines "Choice: <choice> → <option>". */
export function choicesMade(log: string[], story?: Story): ChoiceRow[] {
  return choiceRows(madeFromLog(log), story);
}

export type StandingWord = 'hostile' | 'cold' | 'neutral' | 'warm' | 'friendly' | 'devoted';

/** -3 hostile, -2 and -1 cold, 0 neutral, 1 warm, 2 friendly, 3 devoted (rounded, clamped). */
export function standingWord(n: number): StandingWord {
  const v = Math.max(-3, Math.min(3, Math.round(n)));
  if (v <= -3) return 'hostile';
  if (v < 0) return 'cold';
  if (v === 0) return 'neutral';
  if (v === 1) return 'warm';
  if (v === 2) return 'friendly';
  return 'devoted';
}

export interface StandingRow {
  id: string;
  name: string;
  standing: number;
  word: StandingWord;
  met: number;
  lastPlace?: string;
}

/** One row per recurring NPC the party has met, sorted by name. */
export function standingRows(state: GameState, nameOf?: (id: string) => string | undefined): StandingRow[] {
  return Object.entries(state.npcs)
    .map(([id, m]) => ({
      id,
      name: nameOf?.(id) ?? prettyId(id),
      standing: m.standing,
      word: standingWord(m.standing),
      met: m.met,
      lastPlace: m.lastPlace,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface LogRow {
  text: string;
  source: 'battle' | 'journey';
  /** The line shows a d20 roll. */
  dice: boolean;
}

/** Log rows newest first: the battle log (if any) above the out-of-battle log. */
export function logEntries(journey: string[], battle?: string[]): LogRow[] {
  const row = (source: LogRow['source']) => (text: string): LogRow => ({ text, source, dice: /d20/i.test(text) });
  return [...(battle ?? []).slice().reverse().map(row('battle')), ...journey.slice().reverse().map(row('journey'))];
}
