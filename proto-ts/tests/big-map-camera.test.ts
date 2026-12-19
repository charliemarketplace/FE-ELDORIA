/**
 * The battle camera keeps the player's zoom from turn to turn (D-329), and the Map button opens an overview of the
 * whole field that moves the camera with one tap (D-330). Phone sizes from docs/ui-and-controls.md: 360x640,
 * 390x844, 430x932 portrait and 667x375, 844x390 landscape.
 */
import { describe, expect, it } from 'vitest';
import { clampScroll, deskHud, frameUnits, mapButtons, phoneHud, turnZoom } from '../src/game/battleUx';
import { layoutFor, TILE } from '../src/game/layout';
import { MINI_COLOR, MINI_MIN_CELL, miniFrame, miniLayout, miniRoom, miniSquare } from '../src/game/minimap';
import { mapFor, trialRules } from '../src/rpg/battles';
import { TERRAIN } from '../src/rules/terrain';

const TRIALS = ['storm_cavern', 'fungal_mire', 'frozen_hall', 'ember_rift', 'sandstorm_crypt'] as const;
const PORTRAIT = [[360, 640], [390, 844], [430, 932]] as const;
const LANDSCAPE = [[667, 375], [844, 390]] as const;
/** The pad deck's height in css px, as tests/battle-deck.test.ts works it out from pad.css. */
const deckFor = (w: number): number => 30 + 50 + 8 + 3 * (w > 380 ? 68 : w >= 360 ? 62 : w > 335 ? 56 : 52) + 10;

describe('turn camera keeps the player zoom (D-329)', () => {
  const base = { phone: true, turnStart: true, current: 1.9, tap: 1.2, fit: 0.6 };

  it('before the player zooms, a phone turn starts at the tap zoom and may zoom out to show foes', () => {
    expect(turnZoom({ ...base, userZoomed: false })).toEqual({ prefZoom: 1.2, minZoom: 0.6, maxZoom: 2.5 });
  });

  it('after the player zooms in or out, every limit is their zoom: the next turn only pans', () => {
    expect(turnZoom({ ...base, userZoomed: true })).toEqual({ prefZoom: 1.9, minZoom: 1.9, maxZoom: 1.9 });
    expect(turnZoom({ ...base, current: 0.6, userZoomed: true })).toEqual({ prefZoom: 0.6, minZoom: 0.6, maxZoom: 0.6 });
  });

  it('on the water trial, a zoomed-in phone view keeps its zoom at the next turn and still shows the hero', () => {
    const map = mapFor('storm_cavern');
    const L = layoutFor(390, 844, deckFor(390));
    const view = { w: L.map.w, h: L.map.h };
    const fit = Math.min(2.5, view.w / (map.width * TILE), view.h / (map.height * TILE));
    for (const [hero, foes] of [[{ x: 1, y: 7 }, [{ x: 17, y: 3 }, { x: 18, y: 10 }]], [{ x: 12, y: 2 }, [{ x: 13, y: 3 }]], [{ x: 18, y: 12 }, []]] as const) {
      const z = turnZoom({ phone: true, turnStart: true, userZoomed: true, current: 2.1, tap: 1, fit });
      const f = frameUnits(hero, [...foes], view, { tile: TILE, map: { w: map.width, h: map.height }, ...z });
      expect(f.zoom).toBe(2.1);
      const sx = clampScroll(f.cx - view.w / 2, f.zoom, view.w, map.width * TILE);
      const sy = clampScroll(f.cy - view.h / 2, f.zoom, view.h, map.height * TILE);
      // The visible world rectangle (Phaser zooms about the view's center).
      const vx = sx + view.w / 2 - view.w / f.zoom / 2, vy = sy + view.h / 2 - view.h / f.zoom / 2;
      const hx = hero.x * TILE + TILE / 2, hy = hero.y * TILE + TILE / 2;
      expect(hx).toBeGreaterThan(vx);
      expect(hx).toBeLessThan(vx + view.w / f.zoom);
      expect(hy).toBeGreaterThan(vy);
      expect(hy).toBeLessThan(vy + view.h / f.zoom);
    }
  });
});

describe('Map button (D-330)', () => {
  const apart = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2;

  it('sits with the zoom buttons over the map on every portrait phone, with and without the pad deck, 44 css px or more', () => {
    for (const [w, h] of PORTRAIT) {
      for (const deck of [0, deckFor(w)]) {
        const L = layoutFor(w, h, deck);
        const scale = w / L.w;
        for (const left of [false, true]) {
          const g = phoneHud(L, left);
          expect(g.overlay.map((b) => b.name).sort(), `${w}x${h}`).toEqual(['mapView', 'zoomFit', 'zoomIn', 'zoomOut']);
          for (const b of g.overlay) {
            expect(b.w * scale, b.name).toBeGreaterThanOrEqual(44);
            expect(b.x - b.w / 2, b.name).toBeGreaterThanOrEqual(0);
            expect(b.x + b.w / 2, b.name).toBeLessThanOrEqual(L.map.w);
            expect(b.y - b.h / 2, b.name).toBeGreaterThanOrEqual(0);
            expect(b.y + b.h / 2, b.name).toBeLessThanOrEqual(L.map.h);
          }
          for (const a of g.overlay) for (const b of g.overlay) if (a !== b) expect(apart(a, b), `${a.name}/${b.name}`).toBe(true);
        }
      }
    }
  });

  it('goes above the zoom buttons on a very narrow map view, so the row does not reach the left edge', () => {
    const narrow = mapButtons(300, 200, 44, 6, 8);
    const map = narrow.find((b) => b.name === 'mapView')!;
    const fit = narrow.find((b) => b.name === 'zoomFit')!;
    expect(map.y).toBeLessThan(fit.y);
    expect(Math.min(...narrow.map((b) => b.x - b.w / 2))).toBeGreaterThan(100);
  });

  it('is in the desktop control row', () => {
    const g = deskHud(layoutFor(1280, 800));
    const row = g.buttons.filter((b) => ['mapView', 'zoomFit', 'zoomIn', 'zoomOut'].includes(b.name));
    expect(row.map((b) => b.name).sort()).toEqual(['mapView', 'zoomFit', 'zoomIn', 'zoomOut']);
    for (const b of row) expect(b.x - b.w / 2).toBeGreaterThanOrEqual(0);
  });
});

describe('map overview on a phone (D-330)', () => {
  it('has a colour for every terrain', () => {
    for (const id of Object.keys(TERRAIN)) expect(MINI_COLOR[id as keyof typeof MINI_COLOR], id).toMatch(/^#[0-9a-f]{6}$/);
  });

  for (const [w, h] of [...PORTRAIT, ...LANDSCAPE]) {
    it(`${w}x${h}: every trial floor fits the map view whole, with squares of ${MINI_MIN_CELL} css px or more`, () => {
      const L = layoutFor(w, h, h > w ? deckFor(w) : 0);
      const scale = Math.min(w / L.w, h / L.h);
      const area = { w: L.map.w * scale, h: L.map.h * scale };
      const room = miniRoom(area);
      for (const id of TRIALS) {
        const map = mapFor(id);
        const lay = miniLayout(map.width, map.height, room);
        expect(lay.cell, id).toBeGreaterThanOrEqual(MINI_MIN_CELL);
        // Panel: the picture plus 8 px padding a side and about 64 px for the title row and the key.
        expect(lay.w + 20, `${id} width`).toBeLessThanOrEqual(area.w);
        expect(lay.h + 70, `${id} height`).toBeLessThanOrEqual(area.h + 1);
      }
    });
  }

  it('turns a tap into the square under it, and the exit of the water trial into its own square', () => {
    const map = mapFor('storm_cavern');
    const lay = miniLayout(map.width, map.height, miniRoom({ w: 390, h: 454 }));
    for (const p of [{ x: 0, y: 0 }, { x: map.width - 1, y: map.height - 1 }, ...trialRules('storm_cavern').exits]) {
      expect(miniSquare(p.x * lay.cell + lay.cell / 2, p.y * lay.cell + lay.cell / 2, lay, map.width, map.height)).toEqual(p);
    }
    expect(miniSquare(-1, 4, lay, map.width, map.height)).toBeNull();
    expect(miniSquare(lay.w + 1, 4, lay, map.width, map.height)).toBeNull();
  });

  it('frames what the camera shows, cut to the edge of the picture', () => {
    const lay = { cell: 10, w: 200, h: 140 };
    expect(miniFrame({ x: 2, y: 3, w: 6, h: 4 }, lay)).toEqual({ x: 20, y: 30, w: 60, h: 40 });
    expect(miniFrame({ x: -1, y: -2, w: 30, h: 30 }, lay)).toEqual({ x: 0, y: 0, w: 200, h: 140 });
  });
});
