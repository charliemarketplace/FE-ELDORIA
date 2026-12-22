/**
 * Guild ranks (story flag guild_rank, story/flags.yaml). What a rank opens: rune work (src/rpg/runes.ts, D-346).
 * Pure: no DOM, no Phaser.
 */
import type { Value } from '../story/types';

export type Rank = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
/** Guild ranks, lowest first. */
export const RANKS: Rank[] = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];

/** The party's guild rank from the story flags; F when unset or unknown. */
export function guildRankOf(flags: Record<string, Value>): Rank {
  const r = String(flags.guild_rank ?? 'F') as Rank;
  return RANKS.includes(r) ? r : 'F';
}
