/**
 * Field camera and on-screen controls, as plain numbers (no Phaser), so the layout can be tested.
 *
 * - fieldGameSize: the canvas size for the field, matching the window's shape (no black bars).
 * - controlsLayout: which game pad layout (src/ui/gbaPad.ts) and the room it takes: split screen (pad below the
 *   map, or a column each side on a phone held sideways), the pad over the map, or keyboard play with one Menu
 *   button. Tutorial hints sit at the top centre, 560 px wide.
 * - fieldView: the zoom that fills the band between the top reserve (hints) and the deck with map,
 *   the camera bounds, the follow offset that puts the leader in the middle of that band, and how much
 *   border to draw around the map so the view is never empty.
 */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Phone portrait: 480 game px wide (about 1.2 game px per css px on a 390 px phone, sharper than 1:1 on
 * a 2x screen). Otherwise: the window's shape, 600 to 1100 game px tall (1:1 on a 1280 x 800 window).
 */
export function fieldGameSize(winW: number, winH: number): { w: number; h: number } {
  if (winW / winH < 0.8) {
    const w = 480;
    return { w, h: Math.round(Math.min(1400, Math.max(640, (w * winH) / winW))) };
  }
  const h = Math.round(Math.min(1100, Math.max(600, winH)));
  return { w: Math.round(Math.min(2600, (h * winW) / winH)), h };
}

/** The game pad's areas in CSS pixels (src/ui/gbaPad.ts and pad.css draw it at these sizes). */
export const DECK_CSS = 236;
export const WING_CSS = 164;

/** The player's choice in Settings: split screen (DS style), buttons over the map, or the default for the screen. */
export type ControlsPref = 'auto' | 'split' | 'over';

export interface ControlsLayout {
  /**
   * deck: split screen, the pad below the map. wings: split screen sideways, a pad column each side of the map.
   * side: the pad over the map. desk: keyboard play, only a Menu button.
   */
  kind: 'deck' | 'wings' | 'side' | 'desk';
  /** Game pixels at the top that hints may cover. */
  top: number;
  /** Game pixels at the bottom the pad owns (the deck); 0 when it floats over the map. */
  bottom: number;
  /** Game pixels at each side the pad owns (wings); 0 otherwise. */
  side: number;
}

/** Font size (game px) so `label` fits in a button `w` wide: about 0.62 em a letter, 8 px padding a side. */
export function fitFont(label: string, w: number, max: number): number {
  const fit = (w - 16) / (0.62 * Math.max(1, label.length));
  return Math.max(12, Math.floor(Math.min(max, fit)));
}

/**
 * Which pad layout, and the room it takes in game pixels. `cssPerGame` is how many CSS pixels one game pixel is
 * on screen; `deckCss` the deck's measured height (it grows by the phone's bottom safe area).
 * Auto: phones held upright get the split screen, phones on their side the pad over the map, desktops the keyboard.
 */
export function controlsLayout(W: number, H: number, touch: boolean, pref: ControlsPref = 'auto', cssPerGame = 1, deckCss = DECK_CSS): ControlsLayout {
  const portrait = W / H < 1;
  const sideTop = Math.min(110, Math.round(H * 0.16));
  const split = pref === 'split' || (pref === 'auto' && touch && portrait);
  const over = pref === 'over' || (pref === 'auto' && touch && !portrait);
  if (split && portrait) return { kind: 'deck', top: 130, bottom: Math.round(deckCss / cssPerGame), side: 0 };
  if (split && touch) return { kind: 'wings', top: sideTop, bottom: 0, side: Math.round(WING_CSS / cssPerGame) };
  if (split) return { kind: 'deck', top: Math.min(110, Math.round(H * 0.14)), bottom: Math.round(deckCss / cssPerGame), side: 0 };
  if (over) return { kind: 'side', top: sideTop, bottom: 0, side: 0 };
  return { kind: 'desk', top: Math.min(110, Math.round(H * 0.14)), bottom: 0, side: 0 };
}

export interface ViewIn {
  canvasW: number;
  canvasH: number;
  mapW: number;
  mapH: number;
  /** Reserves from controlsLayout. */
  top: number;
  bottom: number;
  minZoom?: number;
  maxZoom?: number;
  tile?: number;
  /**
   * Keep the leader in the middle of the band on every square, also next to a map edge (D-269): the bounds grow
   * past the edges and the dimmed border fills the rest. On for the touch layouts; off on a desktop, where the
   * whole map often fits.
   */
  center?: boolean;
}

export interface FieldView {
  zoom: number;
  /** Camera bounds in world pixels (what the view may show). */
  bounds: Box;
  /** Camera follow offset (y, world px): Phaser centres the camera on leader.y - followY. */
  followY: number;
  /** Border squares to draw around the map so the bounds are always covered. */
  margin: { left: number; right: number; top: number; bottom: number };
}

export function fieldView(v: ViewIn): FieldView {
  const tile = v.tile ?? 48;
  const minZ = v.minZoom ?? 1;
  const maxZ = v.maxZoom ?? 1.5;
  const bandTop = v.top;
  const bandBottom = v.canvasH - v.bottom;
  // Fill the width, and the height above the deck (the top reserve is only covered by hints sometimes).
  const cover = Math.max(v.canvasW / v.mapW, (v.canvasH - v.bottom) / v.mapH);
  const zoom = Math.min(maxZ, Math.max(minZ, cover));
  const vw = v.canvasW / zoom;
  const vh = v.canvasH / zoom;
  const bounds: Box = { x: 0, y: 0, w: v.mapW, h: v.mapH };
  if (v.mapW < vw) {
    bounds.x = (v.mapW - vw) / 2;
    bounds.w = vw;
  }
  // Vertically the map may slide under the top reserve and above the deck.
  const tall = v.mapH + (v.top + v.bottom) / zoom;
  const bandMid = (bandTop + bandBottom) / 2;
  if (tall < vh) {
    bounds.y = v.mapH / 2 - bandMid / zoom;
    bounds.h = vh;
  } else {
    bounds.y = -v.top / zoom;
    bounds.h = tall;
  }
  const followY = (bandMid - v.canvasH / 2) / zoom;
  if (v.center) {
    // Camera centre = leader - followY; scroll = centre - half the view. Room for that on the edge squares.
    const half = tile / 2;
    const left = Math.min(bounds.x, half - vw / 2);
    const right = Math.max(bounds.x + bounds.w, v.mapW - half + vw / 2);
    const top = Math.min(bounds.y, half - followY - vh / 2);
    const bottom = Math.max(bounds.y + bounds.h, v.mapH - half - followY + vh / 2);
    bounds.x = left;
    bounds.w = right - left;
    bounds.y = top;
    bounds.h = bottom - top;
  }
  const sq = (px: number) => Math.max(0, Math.ceil(px / tile)) + 1;
  return {
    zoom,
    bounds,
    followY,
    margin: { left: sq(-bounds.x), right: sq(bounds.x + bounds.w - v.mapW), top: sq(-bounds.y), bottom: sq(bounds.y + bounds.h - v.mapH) },
  };
}
