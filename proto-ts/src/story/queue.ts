/**
 * The story queues that reach the player: cutscenes (`cutscene:` effects) and choices (`offer:` effects).
 *
 * Effects push ids to `StoryState.cutscenes` and `StoryState.offers`, and the lists only grow. `StoryState.shown`
 * counts how many entries of each list the player has already seen. The game takes the next entry with
 * `nextQueued` each time it can show a scene (src/main.ts): when a dialogue box closes, when a scene ends, when
 * the field takes input again after a battle or a window, and just before a battle for the scenes that its
 * battle_start triggers queued. See docs/story.md, "Queued cutscenes and choices".
 *
 * Pure: no DOM, no Phaser. Tests: tests/story-queue.test.ts.
 */
import { offered, optionsFor, test } from './engine';
import type { Choice, Cutscene, Story, StoryState } from './types';

/** The next thing to show: a queued cutscene, or a queued choice as a one-line scene that holds only the choice. */
export interface Queued {
  kind: 'cutscene' | 'offer';
  /** The cutscene id or the choice id from the queue. */
  id: string;
  /** What to play. For an offer, a scene with one `choice` line (see offerScene). */
  scene: Cutscene;
}

/** How far the player has seen each queue. A state with no marks (a hand-built test state) starts at 0. */
export function shownMarks(state: StoryState): { cutscenes: number; offers: number } {
  if (!state.shown) state.shown = { cutscenes: 0, offers: 0 };
  return state.shown;
}

/**
 * A queued choice as a scene: its title on the panel and one `choice` line, so it plays in the same panel, with the
 * same keys and pad, as a choice inside a cutscene (src/ui/cutsceneView.ts).
 */
export function offerScene(choice: Choice): Cutscene {
  return { id: `offer:${choice.id}`, title: choice.title, source: choice.source, location: '', cast: [], lines: [{ choice: choice.id }] };
}

/** A queued cutscene plays when it exists and its `when` holds now. */
function playableScene(story: Story, state: StoryState, id: string): Cutscene | null {
  const scene = story.cutscenes.find((c) => c.id === id);
  return scene && test(scene.when, state) ? scene : null;
}

/** A queued choice shows when it exists, is offered now and has at least one option now. */
function showableChoice(story: Story, state: StoryState, id: string): Choice | null {
  const choice = story.choices.find((c) => c.id === id);
  return choice && offered(choice, state) && optionsFor(choice, state).length ? choice : null;
}

/**
 * Take the next queued cutscene or choice and mark it seen. Cutscenes come first, in queue order, then choices.
 * An entry that cannot show now (an unknown id, a cutscene whose `when` fails, a choice that is not offered or has
 * no options) is marked seen and skipped: the moment it was queued for has passed. Null when nothing waits.
 */
export function nextQueued(story: Story, state: StoryState): Queued | null {
  const marks = shownMarks(state);
  while (marks.cutscenes < state.cutscenes.length) {
    const id = state.cutscenes[marks.cutscenes++];
    const scene = playableScene(story, state, id);
    if (scene) return { kind: 'cutscene', id, scene };
  }
  while (marks.offers < state.offers.length) {
    const id = state.offers[marks.offers++];
    const choice = showableChoice(story, state, id);
    if (choice) return { kind: 'offer', id, scene: offerScene(choice) };
  }
  return null;
}

/** The queued entries the player has not seen yet, in the order nextQueued takes them. Does not change the state. */
export function waitingQueued(state: StoryState): { cutscenes: string[]; offers: string[] } {
  const marks = state.shown ?? { cutscenes: 0, offers: 0 };
  return { cutscenes: state.cutscenes.slice(marks.cutscenes), offers: state.offers.slice(marks.offers) };
}

/**
 * Marks for a save made before the marks existed: every entry already queued counts as seen. In those builds a
 * dialogue box played its own cutscenes and nothing showed an offer, so replaying old entries would be wrong.
 */
export function marksForOldSave(state: Pick<StoryState, 'cutscenes' | 'offers'>): { cutscenes: number; offers: number } {
  return { cutscenes: state.cutscenes.length, offers: state.offers.length };
}
