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
}

/** Portrait phone HUD height: the full HUD with two log lines, and the shortest that still fits every control (battleUx.phoneHud). */
const PORTRAIT_HUD_FULL = 476;
const PORTRAIT_HUD_MIN = 460;

/**
 * Desktop: the whole map over a wide HUD.
 * Portrait phone: the game is as wide as the screen in css px (at most 480), so text and buttons keep their
 * real size (13 px text, 44 px buttons in the phone HUD); the map gets what the HUD leaves, with zoom and pan.
 * Landscape phone (short and wide): about 400 high, so the game is drawn near 1:1; map on the left,
 * HUD panel on the right.
 */
export function layoutFor(winW: number, winH: number): Layout {
  const ar = winW / winH;
  if (ar > 1.3 && winH < 600) {
    const h = 400;
    const w = Math.round(Math.max(700, Math.min(1000, h * ar)));
    const hw = 360;
    return { kind: 'landscape', w, h, map: { x: 0, y: 0, w: w - hw, h }, hud: { x: w - hw, y: 0, w: hw, h }, phone: true };
  }
  if (ar >= 0.8) {
    return { kind: 'desktop', w: MAP_W, h: MAP_H + 350, map: { x: 0, y: 0, w: MAP_W, h: MAP_H }, hud: { x: 0, y: MAP_H, w: MAP_W, h: 350 }, phone: false };
  }
  // As wide as the screen in css px (320-480), so one game pixel is one css pixel and text sizes are real sizes.
  const w = Math.max(320, Math.min(480, Math.round(winW)));
  const h = Math.round((w * winH) / winW);
  const hudH = Math.max(PORTRAIT_HUD_MIN, Math.min(PORTRAIT_HUD_FULL, h - 240));
  const mapH = h - hudH;
  return { kind: 'portrait', w, h, map: { x: 0, y: 0, w, h: mapH }, hud: { x: 0, y: mapH, w, h: hudH }, phone: true };
}


/** How big a square looks on the screen, in CSS pixels, at a given zoom. Phaser scales the game to fit the window. */
export function squareOnScreen(L: Layout, winW: number, winH: number, zoom: number): number {
  return TILE * zoom * Math.min(winW / L.w, winH / L.h);
}

/** Zoom at the start of a turn on a phone: at least this much, so squares are big enough to tap. */
export const PHONE_MIN_ZOOM = 1.3;
