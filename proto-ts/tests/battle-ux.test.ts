import { describe, expect, it } from 'vitest';
import { clampScroll, flagSquares, frameUnits, phoneHud, PHONE_MIN_TEXT } from '../src/game/battleUx';
import { layoutFor } from '../src/game/layout';
import type { Pos } from '../src/rules/grid';

const TILE = 48;
const MAP = { w: 16, h: 12 };

/** The world rectangle a camera shows for a frame (Phaser zooms about the view center). */
const shown = (f: { zoom: number; cx: number; cy: number }, view: { w: number; h: number }) => ({
  x0: f.cx - view.w / f.zoom / 2, x1: f.cx + view.w / f.zoom / 2, y0: f.cy - view.h / f.zoom / 2, y1: f.cy + view.h / f.zoom / 2,
});
const inside = (r: ReturnType<typeof shown>, p: Pos) => {
  const x = p.x * TILE + TILE / 2, y = p.y * TILE + TILE / 2;
  return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
};

describe('layoutFor', () => {
  it('uses the real css width on a phone, so one game pixel is one css pixel', () => {
    const L = layoutFor(390, 844);
    expect(L.phone).toBe(true);
    expect(L.w).toBe(390);
    expect(L.h).toBe(844);
    expect(L.map.h + L.hud.h).toBe(L.h);
    expect(L.map.h).toBeGreaterThan(300);
  });

  it('keeps the canvas aspect equal to the window on other phones', () => {
    for (const [w, h] of [[360, 740], [430, 932], [375, 667], [412, 915]]) {
      const L = layoutFor(w, h);
      expect(L.phone).toBe(true);
      expect(Math.abs(L.w / L.h - w / h)).toBeLessThan(0.01);
      expect(L.w / w).toBeLessThanOrEqual(1); // never scaled down: text keeps its size or grows
      expect(L.map.h).toBeGreaterThanOrEqual(200);
    }
  });

  it('draws a 1280x800 desktop at full size: one game pixel is one css pixel, HUD to the right of the whole map', () => {
    const L = layoutFor(1280, 800);
    expect(L.phone).toBe(false);
    expect(L.kind).toBe('desktop');
    expect([L.w, L.h]).toEqual([1280, 800]);
    expect(L.hud.x).toBe(L.map.w);
    expect(Math.min(L.map.w / (16 * TILE), L.map.h / (12 * TILE))).toBeGreaterThanOrEqual(1);
  });

  it('phone HUD: text at least 13 css px and every button at least 44 css px tall', () => {
    for (const [w, h] of [[390, 844], [360, 740], [430, 932]]) {
      const L = layoutFor(w, h);
      const scale = Math.min(w / L.w, h / L.h);
      const g = phoneHud(L);
      for (const [name, size] of Object.entries(g.text)) expect(size * scale, name).toBeGreaterThanOrEqual(PHONE_MIN_TEXT);
      for (const b of g.buttons) {
        expect(b.h * scale, b.name).toBeGreaterThanOrEqual(44);
        expect(b.w * scale, b.name).toBeGreaterThanOrEqual(44);
        expect(b.x - b.w / 2, b.name).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w / 2, b.name).toBeLessThanOrEqual(L.w);
        expect(b.y + b.h / 2, b.name).toBeLessThanOrEqual(L.hud.h);
      }
      for (const b of g.overlay) {
        expect(Math.min(b.w, b.h) * scale, b.name).toBeGreaterThanOrEqual(44);
        expect(b.x - b.w / 2, b.name).toBeGreaterThanOrEqual(0);
        expect(b.y + b.h / 2, b.name).toBeLessThanOrEqual(L.map.h);
      }
      expect(g.overlay.map((b) => b.name)).toEqual(['zoomOut', 'zoomIn', 'zoomFit']);
      // Text spots stay inside the HUD, and the log starts below the last button row.
      for (const [name, at] of Object.entries(g.at)) expect(at.x + at.w, name).toBeLessThanOrEqual(L.w);
      expect(g.logY).toBeGreaterThan(Math.max(...g.buttons.map((b) => b.y + b.h / 2)));
      expect(g.logY + g.logLines * 16).toBeLessThanOrEqual(L.hud.h);
      // No two buttons overlap.
      for (const a of g.buttons) {
        for (const b of g.buttons) {
          if (a === b) continue;
          const apart = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2;
          expect(apart, `${a.name} / ${b.name}`).toBe(true);
        }
      }
    }
  });
});

describe('frameUnits', () => {
  const view = { w: 390, h: 372 };
  const limits = { tile: TILE, map: MAP, minZoom: Math.min(390 / 768, 372 / 576), maxZoom: 2.5 };

  it('shows the hero and the nearest foe when they start far apart', () => {
    const hero = { x: 4, y: 5 };
    const foes = [{ x: 14, y: 4 }, { x: 15, y: 8 }];
    const f = frameUnits(hero, foes, view, { ...limits, prefZoom: 1 });
    const r = shown(f, view);
    expect(inside(r, hero)).toBe(true);
    expect(inside(r, foes[0])).toBe(true);
    expect(f.zoom).toBeLessThan(1);
    expect(f.zoom).toBeGreaterThanOrEqual(limits.minZoom);
  });

  it('stays at the preferred zoom when the foes are close', () => {
    const hero = { x: 7, y: 5 };
    const foes = [{ x: 9, y: 5 }, { x: 8, y: 7 }, { x: 15, y: 0 }];
    const f = frameUnits(hero, foes, view, { ...limits, prefZoom: 1 });
    expect(f.zoom).toBe(1);
    const r = shown(f, view);
    expect(inside(r, hero)).toBe(true);
    expect(inside(r, foes[0])).toBe(true);
    expect(inside(r, foes[1])).toBe(true);
  });

  it('never goes past the zoom limits', () => {
    const f = frameUnits({ x: 0, y: 0 }, [{ x: 15, y: 11 }], view, { ...limits, prefZoom: 1, minZoom: 0.8 });
    expect(f.zoom).toBe(0.8);
    const g = frameUnits({ x: 5, y: 5 }, [{ x: 6, y: 5 }], view, { ...limits, prefZoom: 9 });
    expect(g.zoom).toBe(2.5);
  });

  it('keeps the hero in view when the foe cannot fit', () => {
    const hero = { x: 0, y: 0 };
    const f = frameUnits(hero, [{ x: 15, y: 11 }], view, { ...limits, prefZoom: 1, minZoom: 0.8 });
    expect(inside(shown(f, view), hero)).toBe(true);
  });

  it('with no foes, centers the hero', () => {
    const f = frameUnits({ x: 3, y: 4 }, [], view, { ...limits, prefZoom: 1 });
    expect(f).toEqual({ zoom: 1, cx: 3 * TILE + TILE / 2, cy: 4 * TILE + TILE / 2 });
  });

  it('is deterministic when foes are the same distance away', () => {
    const a = frameUnits({ x: 8, y: 6 }, [{ x: 12, y: 6 }, { x: 4, y: 6 }], view, { ...limits, prefZoom: 1, foes: 1 });
    const b = frameUnits({ x: 8, y: 6 }, [{ x: 4, y: 6 }, { x: 12, y: 6 }], view, { ...limits, prefZoom: 1, foes: 1 });
    expect(a).toEqual(b);
  });
});

describe('clampScroll', () => {
  it('centers a map smaller than the view', () => {
    // Phaser: the view center is scroll + size / 2 at any zoom.
    expect(clampScroll(123, 0.5, 400, 768)).toBe(768 / 2 - 400 / 2);
  });
  it('keeps the visible edge inside the map', () => {
    const size = 390, zoom = 1, world = 768;
    const lo = clampScroll(-500, zoom, size, world);
    const hi = clampScroll(5000, zoom, size, world);
    expect(lo + size / 2 - size / zoom / 2).toBe(0);
    expect(hi + size / 2 + size / zoom / 2).toBe(world);
    expect(clampScroll(100, zoom, size, world)).toBe(100);
  });
});

describe('flagSquares (attack of opportunity preview)', () => {
  const threatened = new Set(['3,3', '4,3', '5,3']);
  const provokes = (p: Pos) => threatened.has(`${p.x},${p.y}`);
  const path: Pos[] = [{ x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 3 }, { x: 6, y: 3 }, { x: 7, y: 3 }];

  it('flags only the squares along the path that provoke when left', () => {
    expect(flagSquares('move', path, provokes)).toEqual([{ x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 3 }]);
  });
  it('never flags the destination', () => {
    expect(flagSquares('move', [{ x: 2, y: 3 }, { x: 3, y: 3 }], provokes)).toEqual([]);
  });
  it('a 5-foot step never provokes', () => {
    expect(flagSquares('step', path.slice(0, 2), provokes)).toEqual([]);
  });
  it('withdraw: leaving the start square is safe', () => {
    expect(flagSquares('withdraw', path, provokes)).toEqual([{ x: 4, y: 3 }, { x: 5, y: 3 }]);
  });
  it('with no plan, one marker on the hero square if leaving it provokes', () => {
    expect(flagSquares('overview', [{ x: 4, y: 3 }], provokes)).toEqual([{ x: 4, y: 3 }]);
    expect(flagSquares('overview', [{ x: 9, y: 9 }], provokes)).toEqual([]);
  });
});

describe('left-hand phone layout (D-227)', () => {
  const sizes = [[390, 844], [360, 740], [430, 932]];

  it('changes nothing when it is off', () => {
    for (const [w, h] of sizes) {
      const L = layoutFor(w, h);
      expect(phoneHud(L, false)).toEqual(phoneHud(L));
    }
  });

  it('mirrors every button and zoom button left to right, at the same height', () => {
    for (const [w, h] of sizes) {
      const L = layoutFor(w, h);
      const right = phoneHud(L), left = phoneHud(L, true);
      expect(left.buttons.map((b) => b.name)).toEqual(right.buttons.map((b) => b.name));
      right.buttons.forEach((b, i) => {
        expect(left.buttons[i].x, b.name).toBeCloseTo(L.hud.w - b.x, 6);
        expect(left.buttons[i].y, b.name).toBe(b.y);
      });
      right.overlay.forEach((b, i) => {
        expect(left.overlay[i].x, b.name).toBeCloseTo(L.map.w - b.x, 6);
        expect(left.overlay[i].y, b.name).toBe(b.y);
      });
    }
  });

  it('puts the zoom buttons and Avoid AoO under the left thumb', () => {
    const L = layoutFor(390, 844);
    const g = phoneHud(L, true);
    const avoid = g.buttons.find((b) => b.name === 'avoid')!;
    expect(avoid.x).toBeLessThan(L.hud.w / 2);
    for (const b of g.overlay) expect(b.x, b.name).toBeLessThan(L.map.w / 2);
  });

  it('keeps the turn banner clear of the Avoid AoO button', () => {
    for (const [w, h] of sizes) {
      const L = layoutFor(w, h);
      const g = phoneHud(L, true);
      const avoid = g.buttons.find((b) => b.name === 'avoid')!;
      expect(g.at.banner.x).toBeGreaterThanOrEqual(avoid.x + avoid.w / 2);
      expect(g.at.banner.x + g.at.banner.w).toBeLessThanOrEqual(L.hud.w);
    }
  });
});
