import { describe, expect, it } from 'vitest';
import { nextTarget } from '../src/game/actionBar';

describe('R picks the next target, nearest first (D-270)', () => {
  const hero = { x: 2, y: 2 };
  const near = { x: 3, y: 2 };
  const mid = { x: 4, y: 4 };
  const far = { x: 7, y: 1 };
  const targets = [far, mid, near];

  it('starts at the nearest target', () => {
    expect(nextTarget(hero, targets, hero)).toEqual(near);
    expect(nextTarget(hero, targets, null)).toEqual(near);
  });

  it('steps outward and wraps round', () => {
    expect(nextTarget(hero, targets, near)).toEqual(mid);
    expect(nextTarget(hero, targets, mid)).toEqual(far);
    expect(nextTarget(hero, targets, far)).toEqual(near);
  });

  it('goes back with step -1', () => {
    expect(nextTarget(hero, targets, near, -1)).toEqual(far);
    expect(nextTarget(hero, targets, hero, -1)).toEqual(far);
  });

  it('breaks a tie top to bottom', () => {
    const a = { x: 1, y: 3 }, b = { x: 3, y: 1 };
    expect(nextTarget(hero, [a, b], null)).toEqual(b);
  });

  it('gives nothing with no targets', () => {
    expect(nextTarget(hero, [], hero)).toBeNull();
  });
});
