import { samePos, type Pos } from '../rules/grid';

/**
 * The route the player draws (D-261): the d-pad cursor or a drag from the hero leaves a trail of squares.
 * Going back onto a square of the trail cuts the loop off. A jump of more than one square is filled in
 * with king steps (straight, then diagonal), so a fast drag still makes a connected trail.
 */
export function extendTrail(trail: readonly Pos[], to: Pos): Pos[] {
  const out = trail.map((p) => ({ x: p.x, y: p.y }));
  if (!out.length) return [{ x: to.x, y: to.y }];
  let at = out[out.length - 1];
  while (!samePos(at, to)) {
    const next = { x: at.x + Math.sign(to.x - at.x), y: at.y + Math.sign(to.y - at.y) };
    const back = out.findIndex((p) => samePos(p, next));
    if (back >= 0) out.length = back + 1;
    else out.push(next);
    at = next;
  }
  return out;
}

/** The trail when it is a route to t from the hero's square: it starts on the hero, ends on t and has a step. */
export function trailTo(trail: readonly Pos[] | null, from: Pos, t: Pos): Pos[] | null {
  if (!trail || trail.length < 2 || !samePos(trail[0], from) || !samePos(trail[trail.length - 1], t)) return null;
  return [...trail];
}
