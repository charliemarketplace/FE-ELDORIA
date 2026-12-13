/** Screen layouts for the battle. No Phaser here, so the tests can check them. */

export const TILE = 48;

export const MAP_W = 16 * TILE;
export const MAP_H = 12 * TILE;

export type LayoutKind = 'desktop' | 'portrait' | 'landscape';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Layout {
  kind: LayoutKind;
  /** Game size in game pixels; Phaser scales it to fit the window. */
  w: number;
  h: number;
  /** The map view, always at the top left. */
  map: Rect;
  /** The HUD panel: under the map, or to its right on a landscape phone. */
  hud: Rect;
  /** Touch screen layout: zoom to the move range at the start of each turn. */
  phone: boolean;
  /**
   * Portrait phone with the game pad deck (D-275): game px at the bottom that the HTML pad covers. The canvas draws
   * nothing there; the HUD above it is a compact info panel without buttons. 0 or missing: no deck.
   */
  deck?: number;
}

/** Portrait phone HUD height: the full HUD with two log lines, and the shortest that still fits every control (battleUx.phoneHud). */
const PORTRAIT_HUD_FULL = 380;
const PORTRAIT_HUD_MIN = 362;
/** Portrait phone with the pad deck (D-275): the info panel between map and deck (battleUx.phoneHud compact). D-279: 90, 2/5 of the old 222, so the map gets the room. */
export const PORTRAIT_INFO_H = 90;

/**
 * Desktop: game pixels are css pixels (grown up to 1.6x on big screens), so HUD text keeps its real size;
 * the HUD sits to the right of the map on wide windows and under it on squarish ones (deskLayout).
 * Portrait phone: the game is as wide as the screen in css px (at most 480), so text and buttons keep their
 * real size (13 px text, 44 px buttons in the phone HUD); the map gets what the HUD leaves, with zoom and pan.
 * Landscape phone (short and wide): about 400 high, so the game is drawn near 1:1; map on the left,
 * HUD panel on the right.
 */
export function layoutFor(winW: number, winH: number, deckCss = 0): Layout {
  const ar = winW / winH;
  if (ar > 1.3 && winH < 600) {
    const h = 400;
    const w = Math.round(Math.max(700, Math.min(1000, h * ar)));
    const hw = 360;
    return { kind: 'landscape', w, h, map: { x: 0, y: 0, w: w - hw, h }, hud: { x: w - hw, y: 0, w: hw, h }, phone: true };
  }
  if (ar >= 0.8) return deskLayout(winW, winH);
  // As wide as the screen in css px (320-480), so one game pixel is one css pixel and text sizes are real sizes.
  const w = Math.max(320, Math.min(480, Math.round(winW)));
  const h = Math.round((w * winH) / winW);
  if (deckCss > 0) {
    // The pad deck has the bottom of the screen; the info panel sits on it and the map gets the rest (D-275).
    const deck = Math.round((deckCss * w) / winW);
    const mapH = h - deck - PORTRAIT_INFO_H;
    return { kind: 'portrait', w, h, map: { x: 0, y: 0, w, h: mapH }, hud: { x: 0, y: mapH, w, h: PORTRAIT_INFO_H }, phone: true, deck };
  }
  const hudH = Math.max(PORTRAIT_HUD_MIN, Math.min(PORTRAIT_HUD_FULL, h - 240));
  const mapH = h - hudH;
  return { kind: 'portrait', w, h, map: { x: 0, y: 0, w, h: mapH }, hud: { x: 0, y: mapH, w, h: hudH }, phone: true };
}

/** Desktop window size at which the game is drawn 1:1; bigger windows scale the whole game up (at most 1.6x). */
const DESK_REF = { w: 1440, h: 900 };
const DESK_MAX_SCALE = 1.6;
/** Right-hand HUD panel width: about 30% of the game, 380-460 game px (battleUx.deskHud fits one column in it). */
export const DESK_SIDE_HUD = { min: 380, max: 460, share: 0.3 };
/** Shortest right-hand panel that still fits every control and five forecast lines (battleUx.deskHud). */
const DESK_SIDE_MIN_H = 630;
/** HUD height when it sits under the map: two columns over two rows of command buttons and a three-line log. */
export const DESK_BOTTOM_HUD_H = 410;
/** The bottom HUD needs 760 game px for its two columns; the map over it at least 300. */
const DESK_BOTTOM_MIN = { w: 760, h: DESK_BOTTOM_HUD_H + 300 };

/** Game px per css px for a desktop window: 1 up to the reference size, more on big screens, less only when the window is too small for the HUD. */
function deskScale(winW: number, winH: number, minW: number, minH: number): number {
  const grow = Math.min(DESK_MAX_SCALE, Math.max(1, Math.min(winW / DESK_REF.w, winH / DESK_REF.h)));
  return Math.min(grow, winW / minW, winH / minH);
}

/**
 * Desktop and tablet windows. The game is the window size divided by deskScale, so Phaser's FIT scale is that
 * scale and the HUD's sizes in game px are css px (times the scale). Two shapes are tried: HUD panel right of the
 * map, or under it; the one that shows the whole map at the bigger size on screen wins.
 */
function deskLayout(winW: number, winH: number): Layout {
  const side = (): Layout => {
    const s = deskScale(winW, winH, DESK_SIDE_HUD.min + 500, DESK_SIDE_MIN_H);
    const w = Math.round(winW / s), h = Math.round(winH / s);
    const hw = Math.round(Math.max(DESK_SIDE_HUD.min, Math.min(DESK_SIDE_HUD.max, w * DESK_SIDE_HUD.share)));
    return { kind: 'desktop', w, h, map: { x: 0, y: 0, w: w - hw, h }, hud: { x: w - hw, y: 0, w: hw, h }, phone: false };
  };
  const under = (): Layout => {
    const s = deskScale(winW, winH, DESK_BOTTOM_MIN.w, DESK_BOTTOM_MIN.h);
    const w = Math.round(winW / s), h = Math.round(winH / s);
    const mh = h - DESK_BOTTOM_HUD_H;
    return { kind: 'desktop', w, h, map: { x: 0, y: 0, w, h: mh }, hud: { x: 0, y: mh, w, h: DESK_BOTTOM_HUD_H }, phone: false };
  };
  // A square's size on screen with the whole map in view.
  const onScreen = (L: Layout) => Math.min(L.map.w / MAP_W, L.map.h / MAP_H) * Math.min(winW / L.w, winH / L.h);
  const a = side(), b = under();
  return onScreen(a) >= onScreen(b) ? a : b;
}

/** How big a square looks on the screen, in CSS pixels, at a given zoom. Phaser scales the game to fit the window. */
export function squareOnScreen(L: Layout, winW: number, winH: number, zoom: number): number {
  return TILE * zoom * Math.min(winW / L.w, winH / L.h);
}

/** Zoom at the start of a turn on a phone: at least this much, so squares are big enough to tap. */
export const PHONE_MIN_ZOOM = 1.3;
