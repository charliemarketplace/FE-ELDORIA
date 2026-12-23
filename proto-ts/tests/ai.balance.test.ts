/**
 * Enemy AI over many seeded fights (docs/acceptance.md, question 26): the AI never leaves a creature on a wall, on
 * water or on another creature, never throws, and no single turn takes more than 2 s.
 * A balance file, so it runs with `npm run test:balance`, not in the default run.
 */
import { describe, expect, it } from 'vitest';
import { FIELD_BATTLES, startFieldBattle } from '../src/rpg/battles';
import { startingBag, suggestedParty } from '../src/rpg/character';
import type { Party } from '../src/rpg/types';
import { autoBattle } from '../src/rules/ai';
import type { Battle } from '../src/rules/battle';
import { key } from '../src/rules/grid';
import { squaresOf } from '../src/rules/units';
import { FightId, FIGHTS, newBattle } from '../src/scenario';

const SEEDS = 40;
const TURN_LIMIT_MS = 2000;

const party = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};

/** Plays the fight to its end and returns every problem found at the start of a turn, plus the slowest turn in ms. */
function play(b: Battle): { problems: string[]; slowest: number } {
  const problems: string[] = [];
  let last = performance.now();
  let slowest = 0;
  b.onEvent = (e) => {
    if (e.kind !== 'turn') return; // a creature may pass through an ally's square mid-move
    const now = performance.now();
    slowest = Math.max(slowest, now - last);
    last = now;
    const seen = new Set<string>();
    // Every square of a big creature's space too (D-332).
    for (const u of b.living()) for (const p of squaresOf(u)) {
      if (!b.map.passable(p)) problems.push(`round ${b.round}: ${u.id} on ${b.map.terrainId(p)} at ${key(p)}`);
      if (seen.has(key(p))) problems.push(`round ${b.round}: two creatures on ${key(p)}`);
      seen.add(key(p));
    }
  };
  autoBattle(b);
  return { problems, slowest };
}

describe('enemy AI over many seeded fights', () => {
  const fights: Array<[string, (seed: number) => Battle]> = [
    ...(Object.keys(FIGHTS) as FightId[]).map((id): [string, (seed: number) => Battle] => [id, (seed) => newBattle(seed, id)]),
    ...Object.keys(FIELD_BATTLES).map((id): [string, (seed: number) => Battle] => [id, (seed) => startFieldBattle(id, party(), 'normal', seed)]),
  ];
  for (const [id, start] of fights) {
    it(`${id}: ${SEEDS} seeds play to the end with legal squares and no turn over ${TURN_LIMIT_MS} ms`, async () => {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const { problems, slowest } = play(start(seed));
        expect(problems, `${id} seed ${seed}`).toEqual([]);
        expect(slowest, `${id} seed ${seed}: slowest turn`).toBeLessThan(TURN_LIMIT_MS);
        // Let the test worker answer the runner between fights: the fortress yard's 40 fights run about 15 to 20 s,
        // and a worker that never yields failed CI once with "Timeout calling onTaskUpdate" (2026-12-23).
        await new Promise((r) => setTimeout(r, 0));
      }
    }, 60_000); // 40 whole fights take more than the default 5 s; the 2000 ms turn limit above is the real check.
  }
});
