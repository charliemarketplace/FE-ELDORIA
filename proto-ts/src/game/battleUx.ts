/**
 * Pure helpers for the battle screen (no Phaser, no DOM), so they can be unit tested:
 * the portrait phone HUD geometry (the canvas layouts are in layout.ts), camera framing and which squares get an
 * attack-of-opportunity flag. src/game/BattleScene.ts draws with them.
 */
import type { Pos } from '../rules/grid';
import type { Layout } from './layout';

/** Smallest HUD text on a phone, in css px. */
export const PHONE_MIN_TEXT = 13;

/** A button, by its center, in HUD coordinates (or map-view coordinates for the overlay). */
export interface Box {
  name: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextSpot {
  x: number;
  y: number;
  /** Word-wrap width. */
  w: number;
}

export interface PhoneHud {
  /** Font size in px of each HUD text. */
  text: Record<string, number>;
  at: Record<string, TextSpot>;
  portrait: { x: number; y: number; size: number };
  hpBar: { x: number; y: number; w: number };
  /**
   * The action bar (ACTION), the main row (COMMANDS), the Expanded sheet (MORE) and, on a desktop, the zoom buttons,
   * in HUD coordinates. The sheet shows in Expanded view in place of the unit card (sheetCovers), so the forecast keeps its room.
   */
  buttons: Box[];
  /** Expanded view: the sheet sits over these text spots, the portrait and the HP bar, which hide while it shows. Empty: it sits over the forecast. */
  sheetCovers: string[];
  /** Zoom buttons, drawn over the bottom-right corner of the map view, in map-view coordinates. */
  overlay: Box[];
  logY: number;
  logLines: number;
  /** Height of one log line in px. */
  logLineH: number;
  /** Smallest font a button label may shrink to before it wraps. */
  buttonMin: number;
  /**
   * The compact panel over the pad deck (D-279): text spots whose x is their right edge (the text is right-aligned
   * there), and one line for the panel's hint (a warning in its place when there is one). No log.
   */
  rightAlign?: string[];
  compact?: boolean;
}

/**
 * The buttons always on screen. A turn needs only these: tap the map to move (one square is a 5-foot step)
 * or tap a foe to use the action on the bar (the hero walks up first when it must), then Confirm or tap again.
 * View switches between the Simple and the Expanded fight menu (D-257). BattleScene binds each name to its action.
 */
export const COMMANDS: Array<[string, string]> = [
  ['view', 'Expanded'], ['undo', 'Undo'], ['confirm', 'Confirm'], ['end', 'End turn'],
];

/** The action bar over the main row: the weapon, spell or flask the next tap uses, with its reach and damage. A tap picks the next one. */
export const ACTION: Array<[string, string]> = [['act', 'Action']];

/** The rare choices, in Expanded view only, with the forecast's full numbers. */
export const MORE: Array<[string, string]> = [
  ['full', 'Full attack'], ['withdraw', 'Withdraw'], ['rise', 'Stand up'],
  ['avoid', 'Avoid AoO'], ['auto', 'Auto turn'],
];

/** The unit card a sheet over the top of the HUD covers in Expanded view. */
const UNIT_CARD = ['name', 'label', 'hp'];

/** Boxes for names laid out in a grid of cols columns from (x0, y0). */
function grid(names: Array<[string, string]>, x0: number, y0: number, w: number, cols: number, bh: number, gap: number): Box[] {
  const bw = (w - gap * (cols - 1)) / cols;
  return names.map(([name, label], i): Box => ({
    name, label, w: bw, h: bh,
    x: x0 + bw / 2 + (i % cols) * (bw + gap),
    y: y0 + bh / 2 + Math.floor(i / cols) * (bh + gap),
  }));
}

/** Grid height of n buttons in cols columns. */
function gridHeight(n: number, cols: number, bh: number, gap: number): number {
  const rows = Math.ceil(n / cols);
  return rows * bh + (rows - 1) * gap;
}

/**
 * Where everything sits in the portrait phone HUD (the HUD panel is under the map and as wide as the game).
 * Every tap target is at least 44 px; every text at least 13 px.
 */
export function phoneHud(L: Layout, leftHand = false): PhoneHud {
  const g = rightHandPhoneHud(L);
  if (!leftHand) return g;
  // Left-hand layout (D-227): every button and zoom button mirrored left to right, so More sits under the left thumb.
  return {
    ...g,
    buttons: g.buttons.map((b) => ({ ...b, x: L.hud.w - b.x })),
    overlay: g.overlay.map((b) => ({ ...b, x: L.map.w - b.x })),
  };
}

/**
 * The phone's buttons over the map's bottom-right corner: Map (the whole-field overview, D-331), zoom out, zoom in
 * and Fit, in one row. On a narrow map view the Map button goes on top of the zoom buttons, so the row keeps clear of
 * the left edge.
 */
export function mapButtons(mapW: number, mapH: number, zs: number, zg: number, edge: number): Box[] {
  const zoom: Array<[string, string]> = [['zoomOut', '−'], ['zoomIn', '+'], ['zoomFit', 'Fit']];
  const row = (items: Array<[string, string]>, y: number): Box[] => items.map(([name, label], i) => ({
    name, label, w: zs, h: zs, x: mapW - edge - zs / 2 - (items.length - 1 - i) * (zs + zg), y,
  }));
  const y = mapH - edge - zs / 2;
  const wide = 4 * zs + 3 * zg + 2 * edge + 100 <= mapW;
  if (wide) return row([['mapView', 'Map'], ...zoom], y);
  return [...row(zoom, y), ...row([['mapView', 'Map']], y - zs - zg)];
}

function rightHandPhoneHud(L: Layout): PhoneHud {
  if (L.deck) return deckPhoneHud(L);
  const W = L.hud.w;
  const mapH = L.map.h;
  const hudH = L.hud.h;
  const pad = 12;
  const p = { x: pad, y: 54, size: 56 };
  const nx = p.x + p.size + 10;
  const cols = 4, gap = 6, bh = 44;
  const by0 = 290;
  // Expanded view: the sheet takes the unit card's place under the banner (portrait, name, HP and the budget line).
  const sheetTop = 40;
  const buttons: Box[] = [
    ...grid(ACTION, pad, by0 - gap - bh, W - pad * 2, 1, bh, gap),
    ...grid(COMMANDS, pad, by0, W - pad * 2, cols, bh, gap),
    ...grid(MORE, pad, sheetTop, W - pad * 2, 3, bh, gap),
  ];
  const zs = 44, zg = 6, edge = 8;
  const overlay = mapButtons(L.map.w, mapH, zs, zg, edge);
  const logY = by0 + gridHeight(COMMANDS.length, cols, bh, gap) + 8;
  return {
    text: { banner: 17, name: 16, label: 13, hp: 13, budget: 13, status: 13, terrain: 13, fcTitle: 14, fc: 13, warn: 13, log: 13, button: 15 },
    at: {
      banner: { x: pad, y: 14, w: W - pad * 2 },
      name: { x: nx, y: 52, w: W - nx - pad },
      label: { x: nx, y: 73, w: W - nx - pad },
      hp: { x: nx, y: 91, w: W - nx - pad },
      budget: { x: pad, y: 118, w: W - pad * 2 },
      status: { x: pad, y: 137, w: W - pad * 2 },
      terrain: { x: pad, y: 137, w: W - pad * 2 },
      fcTitle: { x: pad, y: 158, w: W - pad * 2 },
      fc: { x: pad, y: 178, w: W - pad * 2 },
      warn: { x: pad, y: 178, w: W - pad * 2 },
    },
    portrait: p,
    hpBar: { x: nx, y: 110, w: Math.min(200, W - nx - pad) },
    buttons,
    sheetCovers: [...UNIT_CARD, 'budget'],
    overlay,
    logY,
    logLines: Math.max(1, Math.floor((hudH - logY - 2) / 16)),
    logLineH: 16,
    buttonMin: PHONE_MIN_TEXT,
  };
}

/**
 * Portrait phone with the pad deck under the HUD (D-275, D-279): a compact panel about 2/5 the height of the old one,
 * so the map gets the room. Five short rows:
 *   name (left) and round / whose turn (right) | class and level (left) and HP, AC, speed (right) | the HP bar |
 *   actions left this turn (left) and conditions or terrain (right) | one hint line (a warning in its place).
 * No command buttons: the pad does their work. The Expanded sheet's rare choices sit in one row over the unit card.
 */
function deckPhoneHud(L: Layout): PhoneHud {
  const W = L.hud.w;
  const hudH = L.hud.h;
  const pad = 12;
  const p = { x: pad, y: 6, size: 40 };
  const nx = p.x + p.size + 10;
  const bh = 44;
  const zs = 44, zg = 6, edge = 8;
  const overlay = mapButtons(L.map.w, L.map.h, zs, zg, edge);
  const right = W - pad;
  const hpW = Math.min(200, Math.round((W - nx - pad) * 0.6));
  const bannerW = Math.min(150, Math.round((W - nx - pad) * 0.45));
  const leftW = Math.round((W - pad * 2) * 0.6);
  return {
    text: { banner: 13, name: 15, label: 13, hp: 13, budget: 13, status: 13, terrain: 13, fcTitle: 13, fc: 13, warn: 13, log: 13, button: 15 },
    at: {
      banner: { x: right, y: 5, w: bannerW },
      name: { x: nx, y: 4, w: W - nx - pad - bannerW - 8 },
      label: { x: nx, y: 24, w: W - nx - pad - hpW - 8 },
      hp: { x: right, y: 24, w: hpW },
      budget: { x: pad, y: 55, w: leftW },
      status: { x: right, y: 55, w: W - pad * 2 - leftW - 8 },
      terrain: { x: right, y: 55, w: W - pad * 2 - leftW - 8 },
      fcTitle: { x: pad, y: 72, w: W - pad * 2 },
      fc: { x: pad, y: hudH, w: W - pad * 2 },
      warn: { x: pad, y: hudH, w: W - pad * 2 },
    },
    portrait: p,
    hpBar: { x: nx, y: 42, w: W - nx - pad },
    buttons: grid(MORE, pad, 2, W - pad * 2, MORE.length, bh, 4),
    sheetCovers: [...UNIT_CARD, 'banner'],
    overlay,
    logY: hudH,
    logLines: 1,
    logLineH: 16,
    buttonMin: PHONE_MIN_TEXT,
    rightAlign: ['banner', 'hp', 'status', 'terrain'],
    compact: true,
  };
}

/** Smallest HUD text on a desktop, in css px (body text; headings are bigger). */
export const DESK_MIN_TEXT = 14;
/** Shortest desktop button, in css px. */
export const DESK_MIN_BUTTON = 40;

/**
 * Where everything sits in the desktop HUD (layout.ts draws desktop games at 1 game px per css px or more,
 * so these sizes are at least their css sizes). Body text 14-15 px, headings 17-20 px, buttons 40-44 px.
 * HUD right of the map (wide window): one column, command buttons 3 across, log at the bottom.
 * HUD under the map (squarish window): unit and controls on the left, forecast on the right, commands 6 across.
 * The zoom buttons sit in the HUD next to Avoid AoO, so the overlay is empty.
 */
export function deskHud(L: Layout): PhoneHud {
  const W = L.hud.w, H = L.hud.h;
  const side = L.hud.x > 0;
  const pad = 14;
  const colW = side ? W : Math.floor(W / 2);
  const cw = colW - pad * 2;
  const text = { banner: 20, name: 18, label: 14, hp: 15, budget: 14, status: 14, terrain: 14, fcTitle: 17, fc: 15, warn: 15, log: 14, button: 16 };
  const portrait = { x: pad, y: 46, size: 72 };
  const nx = portrait.x + portrait.size + 12;
  // Controls row under the unit block: zoom out / in / fit on the right of the column.
  const ctlTop = 192, ctlH = 40;
  const zoom: Array<[string, string, number]> = [['zoomFit', 'Fit', 56], ['zoomIn', '+', 48], ['zoomOut', '−', 48], ['mapView', 'Map', 56]];
  let zr = colW - pad;
  const zoomBoxes = zoom.map(([name, label, w]): Box => {
    const b = { name, label, w, h: ctlH, x: zr - w / 2, y: ctlTop + ctlH / 2 };
    zr -= w + 6;
    return b;
  }).reverse();
  // Forecast: under the controls (side panel) or in the right-hand column (bottom panel).
  const fx = side ? pad : colW + 8;
  const fw = side ? cw : W - fx - pad;
  const fTitleY = side ? ctlTop + ctlH + 12 : 12;
  const fcY = fTitleY + 24;
  // Command row and log. The More sheet sits right above the command row, over the forecast, while it is open.
  const cols = side ? 2 : 4, gap = 8, bh = 44;
  // Side panel: the action bar sits right above the command rows, so it counts with them.
  const gridH = gridHeight(COMMANDS.length, cols, bh, gap) + (side ? bh + gap : 0);
  const logLineH = 18;
  const fcMin = 5 * 20; // five forecast lines
  const logLines = side
    ? Math.max(2, Math.min(5, Math.floor((H - 8 - 6 - gridH - fcY - fcMin) / logLineH)))
    : Math.max(2, Math.floor((H - 4 - (ctlTop + ctlH + 12 + gridH + 6)) / logLineH));
  const btnTop = side ? H - 8 - logLines * logLineH - 6 - gridH : ctlTop + ctlH + 12;
  // Side panel: the bar spans the panel over the command rows. Bottom panel: it closes the forecast column.
  const action = side ? grid(ACTION, pad, btnTop, cw, 1, bh, gap) : grid(ACTION, fx, btnTop - gap - bh, fw, 1, bh, gap);
  const commands = grid(COMMANDS, pad, side ? btnTop + bh + gap : btnTop, W - pad * 2, cols, bh, gap);
  // Expanded view: the sheet covers the unit card (name, class, HP) at the top of the first column, in one row.
  const sheet = grid(MORE, pad, 40, cw, MORE.length, bh, 6);
  return {
    text,
    at: {
      banner: { x: pad, y: 12, w: cw },
      name: { x: nx, y: 46, w: colW - nx - pad },
      label: { x: nx, y: 70, w: colW - nx - pad },
      hp: { x: nx, y: 90, w: colW - nx - pad },
      status: { x: pad, y: 128, w: cw },
      terrain: { x: pad, y: 148, w: cw },
      budget: { x: pad, y: 168, w: cw },
      fcTitle: { x: fx, y: fTitleY, w: fw },
      fc: { x: fx, y: fcY, w: fw },
      warn: { x: fx, y: fcY, w: fw },
    },
    portrait,
    hpBar: { x: nx, y: 113, w: Math.min(220, colW - nx - pad) },
    buttons: [...zoomBoxes, ...action, ...commands, ...sheet],
    sheetCovers: UNIT_CARD,
    overlay: [],
    logY: (side ? btnTop + gridH : btnTop + gridHeight(COMMANDS.length, cols, bh, gap)) + 6,
    logLines,
    logLineH,
    buttonMin: DESK_MIN_TEXT,
  };
}

// ------------------------------------------------------------------ camera

export interface Frame {
  zoom: number;
  /** World point at the center of the view. */
  cx: number;
  cy: number;
}

export interface FrameOpts {
  tile: number;
  map: { w: number; h: number };
  minZoom: number;
  maxZoom: number;
  /** The zoom to use when everything fits: big enough squares to tap. */
  prefZoom: number;
  /** How many of the nearest foes to try to show. Default 2. */
  foes?: number;
  /** Margin around the framed units, in squares. Default 0.5. */
  pad?: number;
}

/**
 * Zoom limits for framing a turn (D-330). Until the player zooms, a phone turn starts at the tap-sized zoom and the
 * frame may zoom out to show the nearest foes. Once the player has zoomed (pinch, wheel, the zoom buttons or Fit),
 * their zoom is kept: the frame only pans, so the active unit is in view and the view leans toward its nearest foe.
 */
export function turnZoom(o: { phone: boolean; turnStart: boolean; userZoomed: boolean; current: number; tap: number; fit: number; max?: number }): { prefZoom: number; minZoom: number; maxZoom: number } {
  const max = o.max ?? 2.5;
  if (o.userZoomed) return { prefZoom: o.current, minZoom: o.current, maxZoom: o.current };
  return { prefZoom: o.phone && o.turnStart ? o.tap : o.current, minZoom: Math.min(o.fit, max), maxZoom: max };
}

/**
 * Pick a camera for a turn: the active unit and its nearest foes in view, at the preferred zoom,
 * or zoomed out (never past minZoom) until they fit. When even the nearest foe cannot fit,
 * the active unit stays in view and the view leans toward that foe.
 */
export function frameUnits(active: Pos, foes: Pos[], view: { w: number; h: number }, o: FrameOpts): Frame {
  const T = o.tile;
  const pad = o.pad ?? 0.5;
  const clampZ = (z: number) => Math.min(o.maxZoom, Math.max(o.minZoom, z));
  const ax = active.x * T + T / 2, ay = active.y * T + T / 2;
  const d2 = (p: Pos) => (p.x - active.x) ** 2 + (p.y - active.y) ** 2;
  const near = [...foes].sort((a, b) => d2(a) - d2(b) || a.y - b.y || a.x - b.x).slice(0, o.foes ?? 2);
  if (!near.length) return { zoom: clampZ(o.prefZoom), cx: ax, cy: ay };
  let n = near.length;
  let zoom = 1, x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (;;) {
    const pts = [active, ...near.slice(0, n)];
    x0 = (Math.min(...pts.map((q) => q.x)) - pad) * T;
    x1 = (Math.max(...pts.map((q) => q.x)) + 1 + pad) * T;
    y0 = (Math.min(...pts.map((q) => q.y)) - pad) * T;
    y1 = (Math.max(...pts.map((q) => q.y)) + 1 + pad) * T;
    const need = Math.min(view.w / (x1 - x0), view.h / (y1 - y0));
    zoom = clampZ(Math.min(o.prefZoom, need));
    if (need >= o.minZoom || n === 1) break;
    n -= 1;
  }
  const hw = view.w / zoom / 2, hh = view.h / zoom / 2;
  const mx = Math.min(T, hw), my = Math.min(T, hh);
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  return { zoom, cx: clamp((x0 + x1) / 2, ax - hw + mx, ax + hw - mx), cy: clamp((y0 + y1) / 2, ay - hh + my, ay + hh - my) };
}

/**
 * Scroll that keeps the map in view along one axis (Phaser zooms about the view center, so the view
 * center is scroll + size / 2). A map smaller than the view stays centered.
 */
export function clampScroll(scroll: number, zoom: number, size: number, world: number): number {
  const view = size / zoom;
  const lo = view / 2 - size / 2; // scroll that puts the visible edge at 0
  return view >= world ? world / 2 - size / 2 : Math.max(lo, Math.min(lo + world - view, scroll));
}

// ------------------------------------------------- attack of opportunity flags

/**
 * Squares that get a red flag. With a previewed path: the squares along it where leaving provokes
 * (a 5-foot step never does; a withdraw's first square does not). With no plan ('overview', path = [hero square]):
 * one flag on the hero's own square if leaving it provokes.
 */
export function flagSquares(kind: 'overview' | 'move' | 'step' | 'withdraw', path: Pos[], provokes: (p: Pos) => boolean): Pos[] {
  if (kind === 'step') return [];
  if (kind === 'overview') return path.slice(0, 1).filter(provokes);
  return path.slice(0, -1).filter((p, i) => !(kind === 'withdraw' && i === 0) && provokes(p));
}

/**
 * The number that floats over the target of an attack (D-253): the damage dealt, or 0 when no damage got through
 * (a miss, a hit lost to concealment, or a hit that damage reduction stopped). The d20 roll stays in the forecast and the log.
 */
export function damagePopup(r: { hit: boolean; damage: number; critConfirmed: boolean }): { text: string; tone: 'none' | 'hit' | 'crit' } {
  if (!r.hit || r.damage <= 0) return { text: '0', tone: 'none' };
  return { text: `-${r.damage}`, tone: r.critConfirmed ? 'crit' : 'hit' };
}
