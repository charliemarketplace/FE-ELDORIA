import { describe, expect, it } from 'vitest';
import { layoutFor, MAP_H, MAP_W, PHONE_MIN_ZOOM, squareOnScreen, TILE } from '../src/game/layout';
import { COMMANDS, deskHud, DESK_MIN_BUTTON, DESK_MIN_TEXT, MORE } from '../src/game/battleUx';

const COMMAND_NAMES = COMMANDS.map(([n]) => n);
const SHEET = new Set(MORE.map(([n]) => n));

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

// ------------------------------------------------------------ desktop HUD size (D-130)


/** Phaser FIT: the game is scaled by the smaller of the two window / game ratios. */
const cssScale = (L: { w: number; h: number }, w: number, h: number) => Math.min(w / L.w, h / L.h);
/** How big a square was on screen before the desktop change: a 768 x 926 game with the whole map at zoom 1. */
const oldSquare = (w: number, h: number) => TILE * Math.min(w / 768, h / 926);
const fitZoom = (L: { map: { w: number; h: number } }) => Math.min(L.map.w / MAP_W, L.map.h / MAP_H);
const lineH = (size: number) => Math.ceil(size * 1.3);

describe('desktop HUD size', () => {
  const desks = [[1280, 800], [1920, 1080], [1440, 900], [1366, 768], [1024, 768], [2560, 1440], [1000, 1000], [1280, 1024]] as const;

  it.each(desks)('given a %ix%i window, then HUD text is at least 14 css px, headings bigger, buttons at least 40 css px', (w, h) => {
    const L = layoutFor(w, h);
    expect(L.kind).toBe('desktop');
    const s = cssScale(L, w, h);
    const g = deskHud(L);
    for (const [name, size] of Object.entries(g.text)) expect(size * s, name).toBeGreaterThanOrEqual(DESK_MIN_TEXT);
    expect(g.buttonMin * s).toBeGreaterThanOrEqual(DESK_MIN_TEXT);
    for (const k of ['banner', 'name', 'fcTitle']) expect(g.text[k], k).toBeGreaterThan(Math.max(g.text.label, g.text.fc, g.text.log));
    for (const b of g.buttons) expect(b.h * s, b.name).toBeGreaterThanOrEqual(DESK_MIN_BUTTON);
    expect(g.overlay).toEqual([]);
    expect(g.buttons.map((b) => b.name).sort()).toEqual(['zoomFit', 'zoomIn', 'zoomOut', ...COMMAND_NAMES, ...SHEET].sort());
  });

  it.each(desks)('given a %ix%i window, then nothing in the HUD overlaps or runs out of the panel', (w, h) => {
    const L = layoutFor(w, h);
    expect(fits(L.map, L.w, L.h) && fits(L.hud, L.w, L.h)).toBe(true);
    // Map and HUD side by side or stacked, never overlapping.
    const apart = L.hud.x >= L.map.x + L.map.w || L.hud.y >= L.map.y + L.map.h;
    expect(apart).toBe(true);
    const g = deskHud(L);
    const W = L.hud.w, H = L.hud.h;
    for (const b of g.buttons) {
      expect(b.x - b.w / 2, b.name).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w / 2, b.name).toBeLessThanOrEqual(W);
      expect(b.y - b.h / 2, b.name).toBeGreaterThanOrEqual(0);
      expect(b.y + b.h / 2, b.name).toBeLessThanOrEqual(H);
      for (const c of g.buttons) {
        // The More sheet opens over the forecast and the zoom row, so it only has to keep clear of the command row and itself.
        if (b === c || (SHEET.has(b.name) !== SHEET.has(c.name) && (SHEET.has(b.name) ? !COMMAND_NAMES.includes(c.name) : !COMMAND_NAMES.includes(b.name)))) continue;
        const sep = Math.abs(b.x - c.x) >= (b.w + c.w) / 2 || Math.abs(b.y - c.y) >= (b.h + c.h) / 2;
        expect(sep, `${b.name} / ${c.name}`).toBe(true);
      }
    }
    // Every one-line text spot: inside the panel, clear of every button and of the other text lines.
    // (fc and warn share a spot by design: the scene stacks them under the title at run time.)
    const spots = Object.entries(g.at).filter(([k]) => k !== 'warn');
    for (const [k, a] of spots) {
      expect(a.x, k).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w, k).toBeLessThanOrEqual(W);
      const box = { x0: a.x, x1: a.x + a.w, y0: a.y, y1: a.y + lineH(g.text[k]) };
      for (const b of g.buttons.filter((x) => !SHEET.has(x.name))) {
        const sep = box.x1 <= b.x - b.w / 2 || box.x0 >= b.x + b.w / 2 || box.y1 <= b.y - b.h / 2 || box.y0 >= b.y + b.h / 2;
        expect(sep, `${k} / ${b.name}`).toBe(true);
      }
      for (const [j, c] of spots) {
        if (j === k) continue;
        const cb = { x0: c.x, x1: c.x + c.w, y0: c.y, y1: c.y + lineH(g.text[j]) };
        const sep = box.x1 <= cb.x0 || box.x0 >= cb.x1 || box.y1 <= cb.y0 || box.y0 >= cb.y1;
        expect(sep, `${k} / ${j}`).toBe(true);
      }
    }
    // The portrait sits left of the name lines and above the next row.
    expect(g.portrait.x + g.portrait.size).toBeLessThanOrEqual(g.at.name.x);
    expect(g.portrait.y + g.portrait.size).toBeLessThanOrEqual(g.at.status.y);
    // The forecast has room for at least five lines above the command buttons; the log for at least two below them.
    const cmdTop = Math.min(...g.buttons.filter((b) => COMMAND_NAMES.includes(b.name)).map((b) => b.y - b.h / 2));
    expect(cmdTop - g.at.fc.y).toBeGreaterThanOrEqual(5 * lineH(g.text.fc));
    expect(g.logY).toBeGreaterThanOrEqual(Math.max(...g.buttons.map((b) => b.y + b.h / 2)));
    expect(g.logLines).toBeGreaterThanOrEqual(2);
    expect(g.logY + g.logLines * g.logLineH).toBeLessThanOrEqual(H);
  });

  it.each([[1280, 800], [1920, 1080], [1440, 900], [1366, 768], [1024, 768], [2560, 1440]])(
    'given a %ix%i window, then the whole map shows with squares no smaller than before',
    (w, h) => {
      const L = layoutFor(w, h);
      const sq = TILE * fitZoom(L) * cssScale(L, w, h);
      expect(sq).toBeGreaterThanOrEqual(oldSquare(w, h) - 0.5);
    },
  );

  it.each([[1000, 1000], [1280, 1024], [900, 1000]])('given a squarish %ix%i window, then squares stay at least 40 css px', (w, h) => {
    const L = layoutFor(w, h);
    expect(TILE * fitZoom(L) * cssScale(L, w, h)).toBeGreaterThanOrEqual(40);
  });

  it('given a wide window, then the HUD is a panel to the right of the map', () => {
    for (const [w, h] of [[1280, 800], [1920, 1080], [1366, 768]]) {
      const L = layoutFor(w, h);
      expect(L.hud.x).toBe(L.map.w);
      expect(L.hud.h).toBe(L.h);
    }
  });

  it('given the same window twice, then the layout is the same (no restart loop on resize)', () => {
    expect(layoutFor(1280, 800)).toEqual(layoutFor(1280, 800));
  });
});

// Portrait HUDs got shorter when the command grid became one row (More holds the rest), so the map got taller.
describe('phone layouts stay as they were', () => {
  it.each([
    [390, 844, { kind: 'portrait', w: 390, h: 844, map: { x: 0, y: 0, w: 390, h: 464 }, hud: { x: 0, y: 464, w: 390, h: 380 }, phone: true }],
    [360, 640, { kind: 'portrait', w: 360, h: 640, map: { x: 0, y: 0, w: 360, h: 260 }, hud: { x: 0, y: 260, w: 360, h: 380 }, phone: true }],
    [844, 390, { kind: 'landscape', w: 866, h: 400, map: { x: 0, y: 0, w: 506, h: 400 }, hud: { x: 506, y: 0, w: 360, h: 400 }, phone: true }],
    [667, 375, { kind: 'landscape', w: 711, h: 400, map: { x: 0, y: 0, w: 351, h: 400 }, hud: { x: 351, y: 0, w: 360, h: 400 }, phone: true }],
  ] as const)('given a %ix%i phone, then its layout is unchanged', (w, h, want) => {
    expect(layoutFor(w, h)).toEqual(want);
  });
});
