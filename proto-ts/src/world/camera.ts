/**
 * Field camera and on-screen controls, as plain numbers (no Phaser), so the layout can be tested.
 *
 * - fieldGameSize: the canvas size for the field, matching the window's shape (no black bars).
 * - controlsLayout: where the buttons go. Portrait touch screens get a control deck at the bottom;
 *   landscape touch screens get the pad and buttons in the bottom corners; desktop gets one Menu button
 *   in the top right corner (tutorial hints sit at the top centre, 560 px wide).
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

export interface ButtonSpec {
  id: 'pad-up' | 'pad-down' | 'pad-left' | 'pad-right' | 'btn-a' | 'btn-menu';
  label: string;
  /** Centre. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Largest font size in game pixels. */
  font: number;
  round?: boolean;
}

export interface ControlsLayout {
  kind: 'deck' | 'side' | 'desk';
  /** Game pixels at the top that hints may cover. */
  top: number;
  /** Game pixels at the bottom the controls own (the deck); 0 when they float over the map. */
  bottom: number;
  buttons: ButtonSpec[];
}

/** Font size (game px) so `label` fits in a button `w` wide: about 0.62 em a letter, 8 px padding a side. */
export function fitFont(label: string, w: number, max: number): number {
  const fit = (w - 16) / (0.62 * Math.max(1, label.length));
  return Math.max(12, Math.floor(Math.min(max, fit)));
}

export const BTN = 68; // pad button size (about 56 css px on a 390 px wide phone)

export function controlsLayout(W: number, H: number, touch: boolean): ControlsLayout {
  const pad = 14;
  if (!touch) {
    const w = 112;
    const h = 52;
    return { kind: 'desk', top: Math.min(110, Math.round(H * 0.14)), bottom: 0, buttons: [{ id: 'btn-menu', label: 'Menu', x: W - pad - w / 2, y: pad + h / 2, w, h, font: 20 }] };
  }
  const portrait = W / H < 1;
  const cx = pad + BTN * 1.5;
  const cy = H - pad - BTN * 1.5;
  const padButtons: ButtonSpec[] = (
    [['pad-up', 0, -1, '▲'], ['pad-down', 0, 1, '▼'], ['pad-left', -1, 0, '◀'], ['pad-right', 1, 0, '▶']] as const
  ).map(([id, dx, dy, label]) => ({ id, label, x: cx + dx * BTN, y: cy + dy * BTN, w: BTN, h: BTN, font: 26 }));
  const aSize = 88;
  const menuW = 108;
  const menuH = 52;
  const a: ButtonSpec = { id: 'btn-a', label: 'A', x: W - pad - aSize / 2, y: cy - 22, w: aSize, h: aSize, font: 30, round: true };
  const menu: ButtonSpec = { id: 'btn-menu', label: 'Menu', x: W - pad - menuW / 2, y: H - pad - menuH / 2, w: menuW, h: menuH, font: 20 };
  if (!portrait) {
    // Landscape touch: pad bottom left, A above Menu bottom right, all over the map.
    return { kind: 'side', top: Math.min(110, Math.round(H * 0.16)), bottom: 0, buttons: [...padButtons, a, menu] };
  }
  const deck = BTN * 3 + pad * 2;
  return { kind: 'deck', top: 130, bottom: deck, buttons: [...padButtons, a, menu] };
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
  const sq = (px: number) => Math.max(0, Math.ceil(px / tile)) + 1;
  return {
    zoom,
    bounds,
    followY,
    margin: { left: sq(-bounds.x), right: sq(bounds.x + bounds.w - v.mapW), top: sq(-bounds.y), bottom: sq(bounds.y + bounds.h - v.mapH) },
  };
}
