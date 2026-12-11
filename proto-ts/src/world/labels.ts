/**
 * Where name labels go on the field, as plain numbers. Each label sits above its NPC or object; when
 * that space is taken (another label, a token, the map edge) it moves below, then a little sideways. Labels are
 * clamped inside the map, so a name at the edge is never cut off.
 */
import { overlaps, type Box } from './camera';

export interface LabelItem {
  id: string;
  /** Anchor: the centre of the NPC or object, world px. */
  ax: number;
  ay: number;
  /** Label size, world px. */
  w: number;
  h: number;
}

export interface PlacedLabel {
  id: string;
  /** Label centre, world px. */
  x: number;
  y: number;
  w: number;
  h: number;
  above: boolean;
}

/** Distance from the anchor to the label centre. */
export const LABEL_GAP = 36;

const box = (x: number, y: number, w: number, h: number): Box => ({ x: x - w / 2, y: y - h / 2, w, h });

/**
 * Greedy placement in reading order (top to bottom, left to right). Deterministic.
 * obstacles: tokens to keep clear of (boxes in world px). area: the map size.
 */
export function placeLabels(items: LabelItem[], area: { w: number; h: number }, obstacles: Box[] = [], gap = LABEL_GAP): PlacedLabel[] {
  const order = [...items].sort((a, b) => a.ay - b.ay || a.ax - b.ax || a.id.localeCompare(b.id));
  const taken: Box[] = [];
  const out = new Map<string, PlacedLabel>();
  const clampX = (x: number, w: number) => Math.min(area.w - w / 2 - 1, Math.max(w / 2 + 1, x));
  for (const it of order) {
    const candidates: Array<{ x: number; y: number; above: boolean }> = [];
    for (const shift of [0, -0.5, 0.5, -1, 1]) {
      for (const above of [true, false]) candidates.push({ x: clampX(it.ax + shift * it.w, it.w), y: it.ay + (above ? -gap : gap), above });
    }
    const inside = (c: { y: number }) => c.y - it.h / 2 >= 0 && c.y + it.h / 2 <= area.h;
    const freeOfLabels = (c: { x: number; y: number }) => !taken.some((t) => overlaps(t, box(c.x, c.y, it.w, it.h)));
    const freeOfTokens = (c: { x: number; y: number }) => !obstacles.some((t) => overlaps(t, box(c.x, c.y, it.w, it.h)));
    const pick =
      candidates.find((c) => inside(c) && freeOfLabels(c) && freeOfTokens(c)) ??
      candidates.find((c) => inside(c) && freeOfLabels(c)) ??
      candidates.find(inside) ??
      candidates[0];
    taken.push(box(pick.x, pick.y, it.w, it.h));
    out.set(it.id, { id: it.id, x: pick.x, y: pick.y, w: it.w, h: it.h, above: pick.above });
  }
  return items.map((i) => out.get(i.id)!);
}
