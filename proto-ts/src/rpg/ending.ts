/**
 * The end of this build: when the field should play the crypt scene or show the end screen, and the summary it shows.
 * Pure TypeScript (no DOM); the view is src/ui/endView.ts, and main.ts asks fieldBeat() each time the field takes input again.
 *
 * The story after Gravewatch Ford: the crypt door opens (cutscene crypt_door). The party faces the mummy now, or leaves
 * it for later. A "story so far" screen comes once when the crypt is left for later, and once more if the party wins
 * the crypt after all. Then the guild trials (floors 1 to 5 of the Sanctioned Depths, src/rpg/trials.ts) go on.
 * Rank D, from floor 5, ends Act 1: that end screen marks the main story done (D-325). Act 2, the old fortress
 * (src/rpg/fortress.ts), ends in the Mamama clan hall with rank C: that end screen is the end of this build (D-340).
 */
import { apply } from '../story/engine';
import type { Story, Value } from '../story/types';
import { canLevelUp } from './character';
import { campOf, pairKey, rankFor, shortName, type SupportRank } from './camp';
import type { GameState } from './types';

/**
 * Which end the screen marks: the ford cleared (crypt left for later), the crypt cleared too, rank D from the trials
 * (the end of Act 1), or the old fortress taken back (the end of Act 2, mamama_counsel).
 */
export type EndKey = 'ford' | 'crypt' | 'trials' | 'fortress';

/** True once the party holds rank D or higher (floor 5 of the trials sets it). */
export const reachedRankD = (flags: Record<string, Value>): boolean => ['D', 'C', 'B', 'A', 'S'].includes(String(flags.guild_rank ?? 'F'));

/** The cutscene the field plays right after the ford is won. */
export const CRYPT_CUTSCENE = 'crypt_door';

/** Cutscenes that code (not a story effect) plays. The quest dead-end check counts them as reachable. */
export const CODE_CUTSCENES: readonly string[] = [CRYPT_CUTSCENE];

/** The end screen that is due now, or null. Reads guild_rank, ford_cleared, crypt_door, crypt_cleared and end_shown. */
export function endScreenDue(flags: Record<string, Value>): EndKey | null {
  const shown = flags.end_shown ?? 'none';
  if (flags.mamama_counsel === true) return shown === 'fortress' ? null : 'fortress';
  if (reachedRankD(flags)) return shown === 'trials' || shown === 'fortress' ? null : 'trials';
  if (flags.crypt_cleared === true) return shown === 'crypt' ? null : 'crypt';
  if (flags.ford_cleared === true && flags.crypt_door === 'later') return shown === 'none' ? 'ford' : null;
  return null;
}

/**
 * The end screen for `key` is showing: remember it in end_shown, so it shows once. The rank D screen (key trials)
 * also marks the main story done, so the Journal reads Done. The ford and crypt screens leave it active, because
 * the trials go on after them (D-325).
 * Changes the state it is given: call it inside Session.update().
 */
export function endReached(story: Story, state: GameState, key: EndKey, d20: () => number = noDice): void {
  state.story.flags.end_shown = key;
  if (key !== 'trials') return;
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
  if (reachedRankD(f)) {
    const key = endScreenDue(f);
    return key ? { kind: 'end', key } : null;
  }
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
  /** levelUp: the hero has the XP for the next level and has not taken it yet (D-237). */
  heroes: Array<{ name: string; level: number; xp: number; levelUp: boolean }>;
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
  if (f.duel_result === 'won') lines.push(`You won the honor duel${wager ? ` and the ${wager} gp bet` : ''}.`);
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
    helped: "You helped the lost boy. His mother went to the old fortress. Nobody has gone after her yet.",
    ignored: 'You did not help the lost boy.',
    rushed: 'You promised the lost boy to go to the fortress at once. The guild has not let you go yet.',
    not_met: 'You never spoke with the lost boy in the market.',
  };
  if (f.whoseya !== 'freed' && boy[String(f.lost_boy)]) lines.push(boy[String(f.lost_boy)]);
  if (f.ford_cleared === true) lines.push('You cleared the ghouls from Gravewatch Ford.');
  if (f.crypt_cleared === true) lines.push('You put the mummy in the Gravewatch crypt to rest.');
  else if (f.crypt_door === 'later') lines.push('You left the crypt across the ford for later. It is still open.');
  const owl = owlLine(state);
  if (owl) lines.push(owl);
  const floors = Number(f.trials_done ?? 0);
  if (reachedRankD(f)) lines.push('You cleared all five floors of the Sanctioned Depths and reached rank D.');
  else if (floors > 0) lines.push(`You cleared ${floors} of the 5 trial floors of the Sanctioned Depths.`);
  lines.push(...fortressLines(f));
  const pair = closestPair(state);
  if (pair) lines.push(`${pair.a} and ${pair.b} grew closest at camp: support ${pair.rank}.`);
  return {
    title: f.mamama_counsel === true ? 'Rank C' : reachedRankD(f) ? 'Rank D' : f.crypt_cleared === true ? 'The dead of Gravewatch rest' : 'Gravewatch Ford is clear',
    lines,
    heroes: state.party.members.map((m) => ({ name: m.name, level: m.level, xp: m.xp, levelUp: canLevelUp(m) })),
    gold: Number(f.gold ?? 0),
  };
}

/** Act 2, the old fortress, in a few lines: empty until the party took the yard. */
export function fortressLines(f: Record<string, Value>): string[] {
  if (f.fortress_yard !== true) return [];
  const out: string[] = [];
  out.push(f.fortress_entry === 'supply' ? 'You went into the old fortress by the supply door the dying goblin told you about, and took the yard.' : 'You broke in through the front gate of the old fortress and took the yard.');
  if (Number(f.scry_tags ?? 0) > 0) out.push('You threw the guild\'s scry tag into the cracked monster gate in the yard.');
  if (f.whereza === 'joined') out.push('Whereza Mamama fought beside you.');
  if (f.goblin_chief === 'slain') out.push('You killed the goblin chief and took his money.');
  else if (f.goblin_chief === 'taken') out.push('You took the goblin chief to Saldana alive. He said the monster gate came from a port across the Equestrian border.');
  if (f.whoseya === 'freed') out.push(f.mamama_counsel === true ? 'You brought Whoseya Mamama home to the clan hall, and the party holds rank C.' : 'You freed Whoseya Mamama.');
  return out;
}

/**
 * The Giant Owl Egg (story/quests.yaml giant_owl_egg) in one line: never taken, still open, or how the egg was won
 * and what Hesper paid. Null while the job is not posted yet. The sums match world/dialogue/hesper.yaml.
 */
export function owlLine(state: GameState): string | null {
  const f = state.story.flags;
  const status = state.story.quests.giant_owl_egg ?? 'hidden';
  if (status === 'available') return "You have not taken Hesper's owl egg job yet.";
  if (status === 'active') {
    return f.owl_egg === 'carried' ? 'You carry the owl egg, but Hesper does not have it yet.' : "You took Hesper's owl egg job, but the egg is still on the cliff.";
  }
  if (status !== 'done') return null;
  const race = f.owl_tamsin === 'party_first' ? ' You beat Tamsin up the cliff.' : '';
  if (f.owl_hen === 'slain') {
    const split = f.owl_tamsin === 'split' ? ', for you or for Tamsin' : '';
    return `You killed the owl hen for her egg. Hesper paid the 120 gp fee, but no bonus${split}.${race}`;
  }
  const how =
    f.owl_hen === 'lured' ? 'You lured the owl hen off her nest with bait and brought her egg to Hesper.'
    : f.owl_hen === 'asleep' ? 'You took an egg from under the sleeping owl hen and brought it to Hesper.'
    : 'You brought Hesper the giant owl egg, and the hen still lives.';
  const pay = f.owl_tamsin === 'split' ? ' She paid the 120 gp fee, and you split the bonus with Tamsin.' : ' She paid the 120 gp fee and the full bonus.';
  return how + pay + race;
}

/**
 * The pair of heroes with the highest bond at camp, if any pair reached a support rank (src/rpg/camp.ts).
 * A tie goes to the pair that comes first in party order.
 */
export function closestPair(state: GameState): { a: string; b: string; rank: SupportRank; bond: number } | null {
  const bonds = campOf(state).bonds;
  const m = state.party.members;
  let best: { a: string; b: string; rank: SupportRank; bond: number } | null = null;
  for (let i = 0; i < m.length; i++) {
    for (let j = i + 1; j < m.length; j++) {
      const bond = bonds[pairKey(m[i].id, m[j].id)] ?? 0;
      const rank = rankFor(bond);
      if (rank && (!best || bond > best.bond)) best = { a: shortName(m[i]), b: shortName(m[j]), rank, bond };
    }
  }
  return best;
}
