import { describe, expect, it } from 'vitest';
import { cursorKey, cursorStep, facingFor, outline, pointVerb, roundBanner, rushSpeed, shakeFor } from '../src/game/juice';

describe('battle feel helpers (D-254)', () => {
  it('faces the way of the bigger step, and keeps its facing for no step', () => {
    expect(facingFor({ x: 2, y: 2 }, { x: 3, y: 2 })).toBe('right');
    expect(facingFor({ x: 2, y: 2 }, { x: 2, y: 0 })).toBe('up');
    expect(facingFor({ x: 2, y: 2 }, { x: 1, y: 3 })).toBe('left');
    expect(facingFor({ x: 2, y: 2 }, { x: 2, y: 2 }, 'up')).toBe('up');
  });

  it('moves the cursor one square and keeps it on the map; reads arrows, WASD, act and cancel keys', () => {
    expect(cursorStep({ x: 0, y: 0 }, 'left', 16, 12)).toEqual({ x: 0, y: 0 });
    expect(cursorStep({ x: 15, y: 11 }, 'down', 16, 12)).toEqual({ x: 15, y: 11 });
    expect(cursorStep({ x: 4, y: 4 }, 'up', 16, 12)).toEqual({ x: 4, y: 3 });
    expect(['ArrowUp', 'd', 'Enter', ' ', 'Escape', 'Backspace', 'q'].map(cursorKey)).toEqual(['up', 'right', 'act', 'act', 'cancel', 'cancel', null]);
  });

  it('outlines an area once: a 2x1 block has 6 outer sides and none between its squares', () => {
    const e = outline(['3,3', '4,3']);
    expect(e).toHaveLength(6);
    expect(e.some((s) => s.x1 === 4 && s.x2 === 4)).toBe(false);
    expect(outline(['0,0'])).toHaveLength(4);
  });

  it('shows a round band once per new round and never at Instant speed; shakes only for crits and downs', () => {
    expect(roundBanner(2, 1, 'normal')).toBe(true);
    expect(roundBanner(2, 2, 'fast')).toBe(false);
    expect(roundBanner(3, 1, 'instant')).toBe(false);
    expect(shakeFor({ hit: false, critConfirmed: false })).toBe(0);
    expect(shakeFor({ hit: true, critConfirmed: false })).toBe(0);
    expect(shakeFor({ hit: true, critConfirmed: false, downed: true })).toBeGreaterThan(0);
    expect(shakeFor({ hit: true, critConfirmed: true, downed: true })).toBeGreaterThan(shakeFor({ hit: true, critConfirmed: true }));
    expect([pointVerb(true), pointVerb(false)]).toEqual(['Click', 'Tap']);
  });

  it('hurrying the foes plays them one speed faster (D-256)', () => {
    expect(rushSpeed('normal')).toBe('fast');
    expect(rushSpeed('fast')).toBe('instant');
    expect(rushSpeed('instant')).toBe('instant');
  });
});
