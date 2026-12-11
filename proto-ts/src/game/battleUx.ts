/**
 * Pure helpers for the battle screen (no Phaser, no DOM), so they can be unit tested:
 * the canvas layout, the phone HUD geometry, camera framing and which squares get an
 * attack-of-opportunity flag. src/game/BattleScene.ts draws with them.
 */
import type { Pos } from '../rules/grid';

const TILE = 48;
const MAP_W = 16 * TILE;
const MAP_H = 12 * TILE;

export interface Layout {
  w: number;
  h: number;
  mapH: number;
  hudH: number;
  phone: boolean;
}

/** Smallest HUD text on a phone, in css px. */
export const PHONE_MIN_TEXT = 13;
/** Phone HUD height: the full HUD with two log lines, and the shortest that still fits every control. */
const HUD_FULL = 476;
const HUD_MIN = 460;

/**
 * Desktop: the whole map over a wide HUD. Phone (portrait): the canvas is as wide as the screen in css px,
 * so one game pixel is one css pixel and text sizes are real sizes; the map gets what the HUD leaves.
 */
export function layoutFor(winW: number, winH: number): Layout {
  if (winW / winH >= 0.8) return { w: MAP_W, h: MAP_H + 350, mapH: MAP_H, hudH: 350, phone: false };
  const w = Math.max(320, Math.min(480, Math.round(winW)));
  const h = Math.round((w * winH) / winW);
  const hudH = Math.max(HUD_MIN, Math.min(HUD_FULL, h - 240));
  return { w, h, mapH: h - hudH, hudH, phone: true };
}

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
  /** Command buttons and the Avoid toggle, in HUD coordinates. */
  buttons: Box[];
  /** Zoom buttons, drawn over the bottom-right corner of the map view, in map-view coordinates. */
  overlay: Box[];
  logY: number;
  logLines: number;
}

/** The command buttons, in grid order. BattleScene binds each name to its action. */
export const COMMANDS: Array<[string, string]> = [
  ['move', 'Move'], ['step', '5-ft step'], ['withdraw', 'Withdraw'], ['weapon', 'Weapon'],
  ['full', 'Full attack'], ['spell', 'Spell'], ['flask', 'Fire flask'], ['rise', 'Stand up'],
  ['undo', 'Undo'], ['confirm', 'Confirm'], ['end', 'End turn'], ['auto', 'Auto turn'],
];

/** Where everything sits in the phone HUD. Every tap target is at least 44 px; every text at least 13 px. */
export function phoneHud(L: Layout): PhoneHud {
  const W = L.w;
  const pad = 12;
  const avoidW = 156;
  const p = { x: pad, y: 54, size: 56 };
  const nx = p.x + p.size + 10;
  const cols = 4, gap = 6, bh = 44;
  const bw = (W - pad * 2 - gap * (cols - 1)) / cols;
  const by0 = 290;
  const buttons: Box[] = [
    { name: 'avoid', label: 'Avoid AoO: off', x: W - pad - avoidW / 2, y: 4 + bh / 2, w: avoidW, h: bh },
    ...COMMANDS.map(([name, label], i): Box => ({
      name, label, w: bw, h: bh,
      x: pad + bw / 2 + (i % cols) * (bw + gap),
      y: by0 + bh / 2 + Math.floor(i / cols) * (bh + gap),
    })),
  ];
  const zs = 44, zg = 6, edge = 8;
  const overlay: Box[] = [['zoomOut', '−'], ['zoomIn', '+'], ['zoomFit', 'Fit']].map(([name, label], i) => ({
    name, label, w: zs, h: zs,
    x: W - edge - zs / 2 - (2 - i) * (zs + zg),
    y: L.mapH - edge - zs / 2,
  }));
  const rows = Math.ceil(COMMANDS.length / cols);
  const logY = by0 + rows * (bh + gap) + 2;
  return {
    text: { banner: 17, name: 16, label: 13, hp: 13, budget: 13, status: 13, terrain: 13, fcTitle: 14, fc: 13, warn: 13, log: 13, button: 15 },
    at: {
      banner: { x: pad, y: 14, w: W - pad * 2 - avoidW - 8 },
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
    overlay,
    logY,
    logLines: Math.max(1, Math.floor((L.hudH - logY - 2) / 16)),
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
 * Squares that get an orange flag. With a previewed path: the squares along it where leaving provokes
 * (a 5-foot step never does; a withdraw's first square does not). With no plan ('overview', path = [hero square]):
 * one flag on the hero's own square if leaving it provokes.
 */
export function flagSquares(kind: 'overview' | 'move' | 'step' | 'withdraw', path: Pos[], provokes: (p: Pos) => boolean): Pos[] {
  if (kind === 'step') return [];
  if (kind === 'overview') return path.slice(0, 1).filter(provokes);
  return path.slice(0, -1).filter((p, i) => !(kind === 'withdraw' && i === 0) && provokes(p));
}
