/** Spatial d-pad navigation for windows (D-260). No DOM here, so the rule can be tested. */

export interface Box { x: number; y: number; w: number; h: number }
export type Dir = 'up' | 'down' | 'left' | 'right';

/** How much two ranges [a0,a1] and [b0,b1] overlap, as a length (0 when they do not). */
const overlap = (a0: number, a1: number, b0: number, b1: number): number => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/**
 * The index of the box the cursor goes to from box `from` when the player presses `dir`, or -1 when no box lies
 * that way. A box straight in line (its column or row overlaps) beats one off to the side; then the nearest wins.
 */
export function spatialNext(boxes: Box[], from: number, dir: Dir): number {
  const a = boxes[from];
  if (!a) return -1;
  const vertical = dir === 'up' || dir === 'down';
  let best = -1;
  let bestScore = Infinity;
  boxes.forEach((b, i) => {
    if (i === from) return;
    // How far b lies in the pressed direction, edge to edge (a little slack for boxes that touch).
    const gap = dir === 'down' ? b.y - (a.y + a.h) : dir === 'up' ? a.y - (b.y + b.h) : dir === 'right' ? b.x - (a.x + a.w) : a.x - (b.x + b.w);
    if (gap < -4) return;
    const inLine = vertical ? overlap(a.x, a.x + a.w, b.x, b.x + b.w) > 0 : overlap(a.y, a.y + a.h, b.y, b.y + b.h) > 0;
    const side = vertical ? Math.abs(b.x + b.w / 2 - (a.x + a.w / 2)) : Math.abs(b.y + b.h / 2 - (a.y + a.h / 2));
    const score = Math.max(0, gap) + (inLine ? 0 : 10000) + side * (inLine ? 0.25 : 1);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}
