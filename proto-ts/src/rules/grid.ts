import { LEGEND, TERRAIN, Terrain, TerrainId } from './terrain';

export interface Pos {
  x: number;
  y: number;
}

export const key = (p: Pos): string => `${p.x},${p.y}`;
export const fromKey = (k: string): Pos => {
  const [x, y] = k.split(',').map(Number);
  return { x, y };
};
export const samePos = (a: Pos, b: Pos): boolean => a.x === b.x && a.y === b.y;

/** A square grid of terrain. Battles copy it, so fire and broken walls never change the source map. */
export class GridMap {
  readonly width: number;
  readonly height: number;
  private readonly cells: TerrainId[];

  constructor(readonly name: string, readonly rows: string[]) {
    this.height = rows.length;
    this.width = rows[0]?.length ?? 0;
    this.cells = [];
    rows.forEach((row, y) => {
      if (row.length !== this.width) throw new Error(`${name}: row ${y} has ${row.length} squares, expected ${this.width}`);
      for (let x = 0; x < row.length; x++) {
        const id = LEGEND[row[x]];
        if (!id) throw new Error(`${name}: square ${x},${y} has unknown terrain "${row[x]}"`);
        this.cells.push(id);
      }
    });
  }

  clone(): GridMap {
    return new GridMap(this.name, this.rows);
  }

  inBounds(p: Pos): boolean {
    return p.x >= 0 && p.y >= 0 && p.x < this.width && p.y < this.height;
  }

  terrainId(p: Pos): TerrainId {
    if (!this.inBounds(p)) throw new Error(`square ${key(p)} is off the map`);
    return this.cells[p.y * this.width + p.x];
  }

  setTerrain(p: Pos, id: TerrainId): void {
    if (!this.inBounds(p)) throw new Error(`square ${key(p)} is off the map`);
    this.cells[p.y * this.width + p.x] = id;
  }

  terrain(p: Pos): Terrain {
    return TERRAIN[this.terrainId(p)];
  }

  passable(p: Pos): boolean {
    return this.inBounds(p) && this.terrain(p).passable;
  }

  blocksSight(p: Pos): boolean {
    return this.inBounds(p) && this.terrain(p).blocksSight;
  }

  /** Every square, row by row. */
  *squares(): Generator<Pos> {
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) yield { x, y };
  }
}

/** SRD distance on a grid: every second diagonal counts as 2 squares. */
export function distanceSquares(a: Pos, b: Pos): number {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2);
}

export const distanceFeet = (a: Pos, b: Pos): number => distanceSquares(a, b) * 5;

export const adjacent = (a: Pos, b: Pos): boolean =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) === 1;

/**
 * The squares a creature of `size` squares a side fills when its top-left square is p (SRD space: 1 for Small and
 * Medium, 2 for Large, 3 for Huge).
 */
export function footprint(p: Pos, size = 1): Pos[] {
  if (size <= 1) return [p];
  const out: Pos[] = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) out.push({ x: p.x + x, y: p.y + y });
  return out;
}

/** Is q inside the space of size `size` whose top-left square is p? */
export const inSpace = (p: Pos, size: number, q: Pos): boolean => q.x >= p.x && q.y >= p.y && q.x < p.x + size && q.y < p.y + size;

/** Squares of gap between two spaces on each axis (0: they share a row or column span). */
function gap(a: Pos, an: number, b: Pos, bn: number): { dx: number; dy: number } {
  return {
    dx: Math.max(0, b.x - (a.x + an - 1), a.x - (b.x + bn - 1)),
    dy: Math.max(0, b.y - (a.y + an - 1), a.y - (b.y + bn - 1)),
  };
}

/** SRD distance in squares between the nearest squares of two spaces (every second diagonal counts 2). */
export function spaceDistance(a: Pos, an: number, b: Pos, bn: number): number {
  const { dx, dy } = gap(a, an, b, bn);
  return Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2);
}

/** Do two spaces touch (side or corner) without overlapping? For two 1-square spaces this is `adjacent`. */
export function spacesTouch(a: Pos, an: number, b: Pos, bn: number): boolean {
  const { dx, dy } = gap(a, an, b, bn);
  return Math.max(dx, dy) === 1;
}

/** Do two spaces overlap? */
export function spacesOverlap(a: Pos, an: number, b: Pos, bn: number): boolean {
  const { dx, dy } = gap(a, an, b, bn);
  return a.x < b.x + bn && b.x < a.x + an && a.y < b.y + bn && b.y < a.y + an && dx === 0 && dy === 0;
}

/**
 * Is square q within natural reach of a space (SRD reach in feet)? Reach counts from the nearest square of the space.
 * SRD exception for 10-foot reach: it reaches 2 squares diagonally too (the reach diagram), though that counts as
 * 15 feet. A creature with natural reach still threatens the squares next to it.
 */
export function withinReach(a: Pos, an: number, reachFt: number, q: Pos): boolean {
  const { dx, dy } = gap(a, an, q, 1);
  if (!dx && !dy) return false;
  const r = Math.floor(reachFt / 5);
  if (Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2) <= r) return true;
  return r === 2 && Math.max(dx, dy) <= 2;
}

/**
 * SRD flanking: the attacker and the ally are on opposite sides of the target. For three 1-square creatures the ally
 * stands in the square opposite the attacker. For bigger creatures: a line between the attacker's and the ally's
 * centers passes through opposite borders of the target's space (corners count for both borders they touch).
 */
export function flanks(a: Pos, an: number, ally: Pos, alln: number, t: Pos, tn: number): boolean {
  if (an === 1 && alln === 1 && tn === 1) return ally.x - t.x === -(a.x - t.x) && ally.y - t.y === -(a.y - t.y);
  const x0 = a.x + an / 2, y0 = a.y + an / 2, x1 = ally.x + alln / 2, y1 = ally.y + alln / 2;
  const minX = t.x, maxX = t.x + tn, minY = t.y, maxY = t.y + tn;
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dy = y1 - y0;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  if (!(clip(-dx, x0 - minX) && clip(dx, maxX - x0) && clip(-dy, y0 - minY) && clip(dy, maxY - y0)) || t1 - t0 < 1e-9) return false;
  const e = 1e-6;
  const sides = (x: number, y: number) => ({ l: Math.abs(x - minX) < e, r: Math.abs(x - maxX) < e, t: Math.abs(y - minY) < e, b: Math.abs(y - maxY) < e });
  const p = sides(x0 + dx * t0, y0 + dy * t0);
  const q = sides(x0 + dx * t1, y0 + dy * t1);
  return (p.l && q.r) || (p.r && q.l) || (p.t && q.b) || (p.b && q.t);
}

export const DIRS: Array<[number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
];

export const neighbors = (p: Pos): Pos[] => DIRS.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy }));
export const orthogonal = (p: Pos): Pos[] => DIRS.slice(0, 4).map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy }));

export interface Reach {
  /** Squares of movement spent. */
  cost: number;
  path: Pos[];
  /** Foes that get an attack of opportunity on this path, in path order. */
  provokers: string[];
  /** Hazard squares (fire) entered on the path. */
  hazards: number;
}

export interface MoveRules {
  /** Who stands on a square. Allies can be passed, enemies block. */
  blocked: (p: Pos) => 'enemy' | 'ally' | null;
  /** Squares of movement to enter p orthogonally (terrain and spell effects). Infinity: cannot enter. */
  enterCost?: (p: Pos) => number;
  /** Foes whose attack of opportunity a creature provokes by leaving p. */
  provokers?: (p: Pos) => string[];
  /** 1 for a square that hurts on entry (fire). */
  hazard?: (p: Pos) => number;
  /** Withdraw: leaving the start square provokes no attack of opportunity. */
  exemptStart?: boolean;
  /**
   * Which route to keep for each square. 'safe' (default): fewest attacks of opportunity, then
   * fewest hazards, then cheapest. 'short': cheapest, then fewest attacks of opportunity, then
   * fewest hazards. Both reach the same squares; only the route differs.
   */
  prefer?: 'safe' | 'short';
  /**
   * Squares a side of the mover's space (SRD: 2 for Large, 3 for Huge). Positions are the space's top-left square;
   * every square of the space must be on the map and passable. The callbacks get the top-left square too.
   */
  size?: number;
}

/** Can a space of `size` squares a side stand with its top-left square on p (on the map, every square passable)? */
export function spaceFits(map: GridMap, p: Pos, size = 1): boolean {
  if (size <= 1) return map.passable(p);
  return footprint(p, size).every((q) => map.passable(q));
}

/**
 * Squares a creature can reach with one move.
 * SRD rules used: diagonals cost 1, 2, 1, 2...; difficult terrain costs 2 (3 on a diagonal);
 * no diagonal past the corner of an impassable square; allies can be moved through but not
 * ended on; enemies block.
 * Among paths that fit the budget, it keeps the one that provokes the fewest attacks of
 * opportunity, then enters the fewest hazards, then costs least. A foe counts once per path
 * (SRD: leaving several squares threatened by the same foe is one opportunity).
 */
export function reachable(map: GridMap, start: Pos, budgetSquares: number, rules: MoveRules | ((p: Pos) => 'enemy' | 'ally' | null)): Map<string, Reach> {
  const r: MoveRules = typeof rules === 'function' ? { blocked: rules } : rules;
  const enterCost = r.enterCost ?? ((p: Pos) => map.terrain(p).cost);
  const provokers = r.provokers ?? (() => []);
  const hazard = r.hazard ?? (() => 0);
  const size = r.size ?? 1;
  const fits = (p: Pos) => spaceFits(map, p, size);
  interface Label { pos: Pos; parity: 0 | 1; cost: number; prov: string[]; hazards: number; path: Pos[] }
  const labels = new Map<string, Label[]>();
  const out = new Map<string, Reach>();
  const rank = (l: { prov?: string[]; provokers?: string[]; hazards: number; cost: number }) => {
    const p = (l.prov ?? l.provokers)!.length;
    return p * 10000 + l.hazards * 100 + l.cost;
  };
  const keep = r.prefer === 'short'
    ? (l: { provokers: string[]; hazards: number; cost: number }) => l.cost * 10000 + l.provokers.length * 100 + l.hazards
    : rank;
  const dominated = (l: Label, others: Label[]) =>
    others.some((o) => o.cost <= l.cost && o.hazards <= l.hazards && o.prov.every((id) => l.prov.includes(id)));
  const queue: Label[] = [{ pos: start, parity: 0, cost: 0, prov: [], hazards: 0, path: [start] }];
  labels.set(`${key(start)}|0`, [queue[0]]);
  while (queue.length) {
    queue.sort((a, b) => rank(a) - rank(b) || a.pos.y - b.pos.y || a.pos.x - b.pos.x);
    const node = queue.shift()!;
    const k = key(node.pos);
    const atStart = samePos(node.pos, start);
    if (atStart || r.blocked(node.pos) === null) {
      const prev = out.get(k);
      const cand: Reach = { cost: node.cost, path: node.path, provokers: node.prov, hazards: node.hazards };
      if (!prev || keep(cand) < keep(prev)) out.set(k, cand);
    }
    const leaving = atStart && r.exemptStart ? [] : provokers(node.pos);
    const prov = [...node.prov, ...leaving.filter((id) => !node.prov.includes(id))];
    for (const [dx, dy] of DIRS) {
      const next = { x: node.pos.x + dx, y: node.pos.y + dy };
      if (!map.inBounds(next) || !fits(next) || r.blocked(next) === 'enemy') continue;
      const m = enterCost(next);
      if (!Number.isFinite(m)) continue;
      const diagonal = dx !== 0 && dy !== 0;
      if (diagonal && (!fits({ x: node.pos.x + dx, y: node.pos.y }) || !fits({ x: node.pos.x, y: node.pos.y + dy }))) continue;
      let step: number;
      let parity = node.parity;
      if (diagonal) {
        step = m > 1 ? Math.ceil(m * 1.5) : node.parity ? 2 : 1;
        parity = node.parity ? 0 : 1;
      } else {
        step = m;
      }
      const cost = node.cost + step;
      if (cost > budgetSquares) continue;
      const lab: Label = { pos: next, parity, cost, prov, hazards: node.hazards + hazard(next), path: [...node.path, next] };
      const bk = `${key(next)}|${parity}`;
      const list = labels.get(bk) ?? [];
      if (dominated(lab, list)) continue;
      labels.set(bk, [...list.filter((o) => !(lab.cost <= o.cost && lab.hazards <= o.hazards && lab.prov.every((id) => o.prov.includes(id)))), lab]);
      queue.push(lab);
    }
  }
  return out;
}

/**
 * The cost of one route the player picked, square by square (D-261), or null when it is not a legal move.
 * Same SRD rules as reachable: diagonals cost 1, 2, 1, 2...; difficult terrain costs 2 (3 on a diagonal);
 * no diagonal past the corner of an impassable square; allies can be passed but not ended on; enemies block;
 * a square may not be entered twice. A foe counts once however many of its squares the route leaves.
 */
export function walkPath(map: GridMap, path: Pos[], budgetSquares: number, rules: MoveRules): Reach | null {
  if (path.length < 2) return null;
  const enterCost = rules.enterCost ?? ((p: Pos) => map.terrain(p).cost);
  const size = rules.size ?? 1;
  const fits = (p: Pos) => spaceFits(map, p, size);
  const seen = new Set<string>([key(path[0])]);
  let cost = 0;
  let parity = 0;
  let hazards = 0;
  const prov: string[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (!dx && !dy)) return null;
    if (seen.has(key(b)) || !map.inBounds(b) || !fits(b) || rules.blocked(b) === 'enemy') return null;
    seen.add(key(b));
    const m = enterCost(b);
    if (!Number.isFinite(m)) return null;
    const diagonal = dx !== 0 && dy !== 0;
    if (diagonal && (!fits({ x: a.x + dx, y: a.y }) || !fits({ x: a.x, y: a.y + dy }))) return null;
    if (diagonal) {
      cost += m > 1 ? Math.ceil(m * 1.5) : parity ? 2 : 1;
      parity = parity ? 0 : 1;
    } else {
      cost += m;
    }
    if (cost > budgetSquares) return null;
    const leaving = i === 1 && rules.exemptStart ? [] : (rules.provokers ?? (() => []))(a);
    for (const id of leaving) if (!prov.includes(id)) prov.push(id);
    hazards += (rules.hazard ?? (() => 0))(b);
  }
  if (rules.blocked(path[path.length - 1]) !== null) return null;
  return { cost, path: path.map((p) => ({ x: p.x, y: p.y })), provokers: prov, hazards };
}

/**
 * Does the segment p0-p1 pass through the unit square at (sx, sy)?
 * Open: through its inside only. Closed: through its inside or along its border (SRD cover counts
 * borders), but not when it only touches one corner point.
 */
function segmentHitsSquare(x0: number, y0: number, x1: number, y1: number, sx: number, sy: number, closed = false): boolean {
  const e = closed ? 0 : 1e-6;
  const minX = sx + e, maxX = sx + 1 - e, minY = sy + e, maxY = sy + 1 - e;
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dy = y1 - y0;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  const hit = clip(-dx, x0 - minX) && clip(dx, maxX - x0) && clip(-dy, y0 - minY) && clip(dy, maxY - y0);
  return hit && (t1 - t0) * Math.hypot(dx, dy) > 1e-6;
}

/** Squares other than a and b that the segment between two points passes through. */
function squaresOnLine(map: GridMap, x0: number, y0: number, x1: number, y1: number, a: Pos, b: Pos, closed = false): Pos[] {
  const out: Pos[] = [];
  const lx = Math.floor(Math.min(x0, x1)), hx = Math.ceil(Math.max(x0, x1));
  const ly = Math.floor(Math.min(y0, y1)), hy = Math.ceil(Math.max(y0, y1));
  for (let y = ly; y <= hy; y++) {
    for (let x = lx; x <= hx; x++) {
      const p = { x, y };
      if (!map.inBounds(p) || samePos(p, a) || samePos(p, b)) continue;
      if (segmentHitsSquare(x0, y0, x1, y1, x, y, closed)) out.push(p);
    }
  }
  return out;
}

/** Line of sight and line of effect between square centers. Walls and closed doors block; creatures and undergrowth do not. */
export function lineOfSight(map: GridMap, a: Pos, b: Pos, blocks: (p: Pos) => boolean = (p) => map.blocksSight(p)): boolean {
  return !squaresOnLine(map, a.x + 0.5, a.y + 0.5, b.x + 0.5, b.y + 0.5, a, b).some(blocks);
}

const CORNERS: Array<[number, number]> = [[0, 0], [1, 0], [0, 1], [1, 1]];

/**
 * SRD cover from a ranged attack: the attacker picks a corner of its square. If any line from that
 * corner to any corner of the target's square passes through or along the border of a blocking square, the target has cover.
 * The attacker uses its best corner, so the target has cover only when every corner sees a blocked line.
 * For adjacent melee: cover only when a wall lies between the squares (the corner of a diagonal).
 */
export function hasCover(map: GridMap, a: Pos, b: Pos, blocks: (p: Pos) => boolean, melee = false): boolean {
  if (melee && adjacent(a, b)) {
    const dx = b.x - a.x, dy = b.y - a.y;
    if (dx === 0 || dy === 0) return false;
    return blocks({ x: a.x + dx, y: a.y }) || blocks({ x: a.x, y: a.y + dy });
  }
  return CORNERS.every(([ax, ay]) =>
    CORNERS.some(([bx, by]) => squaresOnLine(map, a.x + ax, a.y + ay, b.x + bx, b.y + by, a, b, true).some(blocks)));
}

/**
 * Squares inside a radius spread from the grid intersection at the top-left corner of `origin`.
 * Counts SRD distance from the intersection to the far edge of each square.
 */
export function spreadSquares(map: GridMap, origin: Pos, radiusFeet: number): Pos[] {
  const r = radiusFeet / 5;
  const out: Pos[] = [];
  for (const p of map.squares()) {
    const dx = p.x >= origin.x ? p.x - origin.x + 1 : origin.x - p.x;
    const dy = p.y >= origin.y ? p.y - origin.y + 1 : origin.y - p.y;
    if (Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2) <= r) out.push(p);
  }
  return out;
}
