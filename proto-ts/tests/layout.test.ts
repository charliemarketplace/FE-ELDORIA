import { describe, expect, it } from 'vitest';
import { layoutFor, PHONE_MIN_ZOOM, squareOnScreen } from '../src/game/layout';

const fits = (r: { x: number; y: number; w: number; h: number }, w: number, h: number) => r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;

describe('screen layouts', () => {
  it.each([
    ['desktop', 1280, 900, 'desktop'],
    ['portrait phone', 390, 844, 'portrait'],
    ['small portrait phone', 360, 640, 'portrait'],
    ['landscape phone', 844, 390, 'landscape'],
    ['small landscape phone', 667, 375, 'landscape'],
    ['tablet', 1024, 768, 'desktop'],
  ] as const)('given a %s window, then it uses the %s layout with map and HUD inside the game', (_n, w, h, kind) => {
    const L = layoutFor(w, h);
    expect(L.kind).toBe(kind);
    expect(fits(L.map, L.w, L.h) && fits(L.hud, L.w, L.h)).toBe(true);
  });

  it.each([
    [390, 844],
    [360, 640],
    [844, 390],
    [667, 375],
  ])('given a %ix%i phone, when a turn starts, then a square is at least 44 px on screen', (w, h) => {
    expect(squareOnScreen(layoutFor(w, h), w, h, PHONE_MIN_ZOOM)).toBeGreaterThanOrEqual(44);
  });

  it('given a landscape phone, then the game is drawn near full size so 12 px text stays readable', () => {
    const L = layoutFor(844, 390);
    expect(Math.min(844 / L.w, 390 / L.h)).toBeGreaterThan(0.9);
    expect(L.hud.x).toBe(L.map.w);
  });
});
