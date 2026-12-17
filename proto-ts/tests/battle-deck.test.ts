import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MORE, phoneHud, PHONE_MIN_TEXT } from '../src/game/battleUx';
import { layoutFor, PORTRAIT_INFO_H } from '../src/game/layout';

// D-275: on a portrait phone the pad deck takes the bottom of the screen. The canvas keeps the map and a short info
// panel; the pad does the work the ACTION and COMMANDS rows did, so those buttons are gone.
/** The deck's height in css px from pad.css (D-278): hint 30, strip 50, gap 8, the cross (3 arms), 10 below. */
const deckFor = (w: number): number => 30 + 50 + 8 + 3 * (w > 380 ? 68 : w >= 360 ? 62 : w > 335 ? 56 : 52) + 10;

describe('pad deck layout', () => {
  for (const [w, h] of [[390, 844], [360, 740], [430, 932], [375, 667]]) {
    it(`${w}x${h}: map, info panel and deck fill the screen with no overlap`, () => {
      const deck = deckFor(w);
      const L = layoutFor(w, h, deck);
      expect(L.kind).toBe('portrait');
      expect(L.deck).toBeGreaterThan(0);
      const scale = w / L.w;
      expect(L.hud.y).toBe(L.map.h);
      expect(L.hud.h).toBe(PORTRAIT_INFO_H);
      expect(L.map.h + L.hud.h + (L.deck ?? 0)).toBeLessThanOrEqual(L.h + 1);
      expect((L.deck ?? 0) * scale).toBeCloseTo(deck, 0);
      expect(L.map.h * scale).toBeGreaterThanOrEqual(150);
    });
  }

  it('the deck HUD keeps only the More sheet: no Action row and no Confirm, Undo or End turn buttons', () => {
    const L = layoutFor(390, 844, deckFor(390));
    const g = phoneHud(L);
    expect(g.buttons.map((b) => b.name)).toEqual(MORE.map(([n]) => n));
    for (const name of ['act', 'view', 'confirm', 'undo', 'end']) expect(g.buttons.some((b) => b.name === name), name).toBe(false);
  });

  it('the deck HUD keeps every text at 13 css px or more, inside the compact panel, with no two texts on top of each other', () => {
    for (const [w, h] of [[390, 844], [360, 740], [320, 568]]) {
      const L = layoutFor(w, h, deckFor(w));
      const g = phoneHud(L);
      const scale = w / L.w;
      expect(g.compact).toBe(true);
      for (const [name, size] of Object.entries(g.text)) expect(size * scale, name).toBeGreaterThanOrEqual(PHONE_MIN_TEXT);
      const right = new Set(g.rightAlign ?? []);
      // fc and warn are not used in the compact panel (one hint line, or a warning in its place).
      const spots = Object.entries(g.at).filter(([k]) => k !== 'fc' && k !== 'warn')
        .map(([k, at]) => ({ k, x0: right.has(k) ? at.x - at.w : at.x, x1: right.has(k) ? at.x : at.x + at.w, y0: at.y, y1: at.y + g.text[k] + 4 }));
      for (const s of spots) {
        expect(s.x0, s.k).toBeGreaterThanOrEqual(0);
        expect(s.x1, s.k).toBeLessThanOrEqual(L.w);
        expect(s.y1, s.k).toBeLessThanOrEqual(L.hud.h);
      }
      // status and terrain are one text in the compact panel (conditions, then the square).
      const solo = spots.filter((s) => s.k !== 'status');
      for (const a of solo) for (const b of solo) {
        if (a === b) continue;
        const apart = a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;
        expect(apart, `${a.k} and ${b.k}`).toBe(true);
      }
      expect(g.portrait.y + g.portrait.size).toBeLessThanOrEqual(g.hpBar.y + 8);
      expect(g.hpBar.y + 8).toBeLessThanOrEqual(g.at.budget.y);
      for (const b of g.overlay) expect(b.y + b.h / 2, b.name).toBeLessThanOrEqual(L.map.h);
      // The Expanded sheet: one row of 44 px buttons inside the panel.
      for (const b of g.buttons) {
        expect(b.h).toBeGreaterThanOrEqual(44);
        expect(b.y + b.h / 2, b.name).toBeLessThanOrEqual(L.hud.h);
      }
    }
  });

  it('the compact panel is 2/5 of the old 222 px panel, and the map gets the rest (D-279)', () => {
    expect(PORTRAIT_INFO_H).toBe(90);
    const L = layoutFor(390, 844, deckFor(390));
    expect(L.map.h).toBe(844 - deckFor(390) - 90);
  });

  it('with no deck the portrait layout is as before', () => {
    expect(layoutFor(390, 844, 0)).toEqual(layoutFor(390, 844));
    expect(layoutFor(390, 844).deck).toBeUndefined();
  });
});

// D-321: the canvas box must be the box the pad deck is placed in (#ui: position fixed, inset 0). With 100vh, a phone
// with a browser address bar made the box taller than the screen, the canvas sat lower, and the deck covered the
// bottom of the info panel ("Left this turn" cut in half, the hint line gone).
describe('canvas box', () => {
  it('#game fills the same fixed box as #ui, not 100vh', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const rule = html.match(/#game\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/position:\s*fixed/);
    expect(rule).toMatch(/inset:\s*0/);
    expect(rule).not.toMatch(/vh/);
  });
});
