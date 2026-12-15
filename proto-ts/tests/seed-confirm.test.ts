import { describe, expect, it } from 'vitest';
import { HATERADES_PLAYED, hateradesForSeed } from '../src/rpg/character';
import { skipsPreview, type Plan } from '../src/game/tapPlan';
import { DEFAULT_SETTINGS } from '../src/rpg/types';

const ids = (seed: number): string[] => hateradesForSeed(seed).map((c) => c.id);

describe('the Haterades pick follows the run seed (D-318)', () => {
  it('gives four heroes', () => {
    expect(hateradesForSeed(1)).toHaveLength(HATERADES_PLAYED);
  });

  it('gives the same four heroes for the same seed', () => {
    for (const seed of [0, 1, 42, 123456789, 0xffffffff]) expect(ids(seed)).toEqual(ids(seed));
  });

  it('gives different picks for different seeds', () => {
    const picks = new Set<string>();
    for (let seed = 0; seed < 40; seed++) picks.add(ids(seed).join(','));
    expect(picks.size).toBeGreaterThan(5);
  });

  it('can pick each of the seven Haterades', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 200; seed++) for (const id of ids(seed)) seen.add(id);
    expect(seen.size).toBe(7);
  });
});

describe('Confirm moves (D-319)', () => {
  const move = (provokers: string[] = []): Plan => ({ kind: 'move', to: { x: 3, y: 2 }, path: [{ x: 2, y: 2 }, { x: 3, y: 2 }], provokers, feet: 10 });
  const step = (provokers: string[] = []): Plan => ({ kind: 'step', to: { x: 3, y: 2 }, path: [{ x: 3, y: 2 }], provokers, feet: 5 });

  it('is on by default', () => {
    expect(DEFAULT_SETTINGS.confirmMoves).toBe(true);
  });

  it('on: every tap previews first', () => {
    expect(skipsPreview(move(), true)).toBe(false);
    expect(skipsPreview(step(), true)).toBe(false);
  });

  it('off: a move or a 5-foot step that provokes nothing goes on the first tap', () => {
    expect(skipsPreview(move(), false)).toBe(true);
    expect(skipsPreview(step(), false)).toBe(true);
  });

  it('off: a move that provokes still previews first', () => {
    expect(skipsPreview(move(['ghoul1']), false)).toBe(false);
    expect(skipsPreview(step(['ghoul1']), false)).toBe(false);
  });

  it('off: a withdraw, an attack, a spell and a door still preview first', () => {
    const others: Plan[] = [
      { kind: 'withdraw', to: { x: 3, y: 2 }, path: [{ x: 3, y: 2 }], provokers: [], feet: 10 },
      { kind: 'attack', target: 'ghoul1', weapon: 0 },
      { kind: 'cast', spell: 'magicMissile', at: { x: 4, y: 4 }, area: [] },
      { kind: 'door', at: { x: 1, y: 1 } },
      { kind: 'standUp' },
    ];
    for (const pl of others) expect(skipsPreview(pl, false)).toBe(false);
  });
});
