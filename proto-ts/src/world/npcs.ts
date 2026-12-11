/**
 * NPC memory helpers. Memory lives in GameState.npcs, keyed by the NPC registry id,
 * so an NPC met in the market remembers the party at the ford.
 */
import type { GameState, NpcMemory } from '../rpg/types';

export const STANDING_MIN = -3;
export const STANDING_MAX = 3;

export const clampStanding = (n: number): number => Math.max(STANDING_MIN, Math.min(STANDING_MAX, Math.round(n)));

/** What the NPC remembers, without creating an entry. */
export function memoryOf(state: GameState, npcId: string): NpcMemory {
  return state.npcs[npcId] ?? { met: 0, standing: 0, seen: [] };
}

/** The NPC's memory entry, created on first use. */
export function ensureMemory(state: GameState, npcId: string): NpcMemory {
  state.npcs[npcId] ??= { met: 0, standing: 0, seen: [] };
  return state.npcs[npcId];
}

/** Count one more talk and note where it happened. Returns what the NPC remembered before. */
export function recordMeeting(state: GameState, npcId: string, place: string): { met: number; lastPlace?: string } {
  const m = ensureMemory(state, npcId);
  const before = { met: m.met, lastPlace: m.lastPlace };
  m.met += 1;
  m.lastPlace = place;
  return before;
}

/** Change standing by delta, clamped to -3..3. Returns the new standing. */
export function changeStanding(state: GameState, npcId: string, delta: number): number {
  const m = ensureMemory(state, npcId);
  m.standing = clampStanding(m.standing + delta);
  return m.standing;
}

export function hasSeen(state: GameState, npcId: string, key: string): boolean {
  return memoryOf(state, npcId).seen.includes(key);
}

export function markSeen(state: GameState, npcId: string, key: string): void {
  const m = ensureMemory(state, npcId);
  if (!m.seen.includes(key)) m.seen.push(key);
}
