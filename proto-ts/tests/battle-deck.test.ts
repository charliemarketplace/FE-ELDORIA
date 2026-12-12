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

  it('the deck HUD keeps every text at 13 css px or more, inside the panel', () => {
    for (const [w, h] of [[390, 844], [360, 740]]) {
      const L = layoutFor(w, h, deckFor(w));
      const g = phoneHud(L);
      const scale = w / L.w;
      for (const [name, size] of Object.entries(g.text)) expect(size * scale, name).toBeGreaterThanOrEqual(PHONE_MIN_TEXT);
      for (const [name, at] of Object.entries(g.at)) {
        expect(at.x + at.w, name).toBeLessThanOrEqual(L.w);
        expect(at.y, name).toBeLessThan(g.logY);
      }
      expect(g.logY + g.logLines * g.logLineH).toBeLessThanOrEqual(L.hud.h);
      for (const b of g.overlay) expect(b.y + b.h / 2, b.name).toBeLessThanOrEqual(L.map.h);
    }
  });

  it('with no deck the portrait layout is as before', () => {
    expect(layoutFor(390, 844, 0)).toEqual(layoutFor(390, 844));
    expect(layoutFor(390, 844).deck).toBeUndefined();
  });
});
