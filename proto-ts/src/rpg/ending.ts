/**
 * The end of this build: when the field should play the crypt scene or show the end screen, and the summary it shows.
 * Pure TypeScript (no DOM); the view is src/ui/endView.ts, and main.ts asks fieldBeat() each time the field takes input again.
 *
 * The story after Gravewatch Ford: the crypt door opens (cutscene crypt_door). The party faces the mummy now, or leaves
 * it for later. The end screen comes after the last fight the player chooses to take: once when the crypt is left for
 * later, and once more if the party wins the crypt after all.
 */
import { apply } from '../story/engine';
import type { Story, Value } from '../story/types';
import type { GameState } from './types';

/** Which end the screen marks: the ford cleared (crypt left for later), or the crypt cleared too. */
export type EndKey = 'ford' | 'crypt';

/** The cutscene the field plays right after the ford is won. */
export const CRYPT_CUTSCENE = 'crypt_door';

/** Cutscenes that code (not a story effect) plays. The quest dead-end check counts them as reachable. */
export const CODE_CUTSCENES: readonly string[] = [CRYPT_CUTSCENE];

/** The end screen that is due now, or null. Reads ford_cleared, crypt_door, crypt_cleared and end_shown. */
export function endScreenDue(flags: Record<string, Value>): EndKey | null {
  const shown = flags.end_shown ?? 'none';
  if (flags.crypt_cleared === true) return shown === 'crypt' ? null : 'crypt';
  if (flags.ford_cleared === true && flags.crypt_door === 'later') return shown === 'none' ? 'ford' : null;
  return null;
}

/**
 * The end screen for `key` is showing: remember it in end_shown, so it shows once, and mark the main story done,
 * so the Journal reads Done. The main quest stays done when the crypt's end screen comes later.
 * Changes the state it is given: call it inside Session.update().
 */
export function endReached(story: Story, state: GameState, key: EndKey, d20: () => number = noDice): void {
  state.story.flags.end_shown = key;
  const done = Object.fromEntries(story.quests.filter((q) => q.main).map((q) => [q.id, 'done' as const]));
  // A quest effect also runs the quest's on_done effects, if the story gives it any.
  apply(story, state.story, [{ quest: done }], d20);
}

const noDice = (): number => {
  throw new Error('the main quest ending rolled a die: pass the session d20 to endReached');
};

export type Beat = { kind: 'cutscene'; id: string } | { kind: 'end'; key: EndKey };

/** The field map where the crypt scene plays (the ford is there). */
export const CRYPT_MAP = 'gravewatch_approach';

/**
 * What the field does next when no window is open: the crypt scene once after the ford (only at Gravewatch Approach,
 * where the door is), then the end screen.
 */
export function fieldBeat(state: GameState): Beat | null {
  if (state.pendingBattle) return null;
  const f = state.story.flags;
  if (f.ford_cleared === true && f.crypt_cleared !== true && (f.crypt_door ?? 'none') === 'none') {
    return state.world.map === CRYPT_MAP ? { kind: 'cutscene', id: CRYPT_CUTSCENE } : null;
  }
  const key = endScreenDue(f);
  return key ? { kind: 'end', key } : null;
}

export interface EndSummary {
  title: string;
  /** What happened, in plain words, in story order. */
  lines: string[];
  heroes: Array<{ name: string; level: number; xp: number }>;
  gold: number;
}

/** The end screen's text, from the story flags and the party. */
export function endSummary(state: GameState): EndSummary {
  const f = state.story.flags;
  const lines: string[] = [];
  const evidence = f.theodogre_evidence === true;
  switch (f.theodogre_case) {
    case 'witnessed':
      lines.push(evidence
        ? "You found the devil-pact contract in Theodogre's forge, and the Zone of Truth confirmed it."
        : "You stood as the second witness, and the Zone of Truth exposed Theodogre's devil-pact forge.");
      break;
    case 'walked_free':
      lines.push('You walked away from the market dispute. Theodogre went free, and his forge still burns.');
      break;
    default:
      lines.push('The case against Theodogre is still open.');
  }
  const wager = Number(f.duel_wager ?? 0);
  if (f.duel_result === 'won') lines.push(`You won the honor duel${f.duel_lethal === true ? ' to the death' : ''}${wager ? ` and the ${wager} gp bet` : ''}.`);
  else if (f.duel_result === 'lost') lines.push(`You lost the honor duel${wager ? ` and the ${wager} gp bet` : ''}, but the truth about the forge is out.`);
  else lines.push('No honor duel was fought.');
  const axe: Record<string, string> = {
    held: "You still carry Theodogre's axe, unsold.",
    sold: "You sold Theodogre's axe to Veras.",
    kept: "You kept Theodogre's axe as a weapon.",
    given: "You gave Theodogre's axe to Saldana for study.",
  };
  if (axe[String(f.theodogre_axe)]) lines.push(axe[String(f.theodogre_axe)]);
  if (f.saldana_job === 'agreed') lines.push(f.alliance === 'ironfist_vanguard' ? "You took Saldana's job and joined the Ironfist Vanguard." : "You took Saldana's job, but joined no alliance.");
  else if (f.saldana_job === 'refused') lines.push("You turned down Saldana's job.");
  else lines.push('Saldana still waits for your answer to her job offer.');
  const boy: Record<string, string> = {
    helped: "You helped the lost boy. His mother went to the old fortress: a story for a later build.",
    ignored: 'You did not help the lost boy.',
    rushed: 'You promised the lost boy to go to the fortress at once. That story is not in this build yet.',
    not_met: 'You never spoke with the lost boy in the market.',
  };
  if (boy[String(f.lost_boy)]) lines.push(boy[String(f.lost_boy)]);
  if (f.ford_cleared === true) lines.push('You cleared the ghouls from Gravewatch Ford.');
  if (f.crypt_cleared === true) lines.push('You put the mummy in the Gravewatch crypt to rest.');
  else if (f.crypt_door === 'later') lines.push('You left the crypt across the ford for later. It is still open.');
  return {
    title: f.crypt_cleared === true ? 'The dead of Gravewatch rest' : 'Gravewatch Ford is clear',
    lines,
    heroes: state.party.members.map((m) => ({ name: m.name, level: m.level, xp: m.xp })),
    gold: Number(f.gold ?? 0),
  };
}
