import { LEGEND, TERRAIN, Terrain, TerrainId } from './terrain';

export interface Pos {
  x: number;
  y: number;
}

export const key = (p: Pos): string => `${p.x},${p.y}`;

export class GridMap {
  readonly width: number;
  readonly height: number;
  private readonly cells: TerrainId[];

  constructor(readonly name: string, rows: string[]) {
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

  inBounds(p: Pos): boolean {
    return p.x >= 0 && p.y >= 0 && p.x < this.width && p.y < this.height;
  }

  terrainId(p: Pos): TerrainId {
    if (!this.inBounds(p)) throw new Error(`square ${key(p)} is off the map`);
    return this.cells[p.y * this.width + p.x];
  }

  terrain(p: Pos): Terrain {
    return TERRAIN[this.terrainId(p)];
  }

  passable(p: Pos): boolean {
    return this.inBounds(p) && this.terrain(p).passable;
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

const DIRS: Array<[number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
];

export interface Reach {
  cost: number;
  path: Pos[];
}

/**
 * Squares a creature can reach with one move action.
 * SRD rules used: diagonals cost 1, 2, 1, 2...; difficult terrain costs 2 (3 on a diagonal);
 * no diagonal past the corner of an impassable square; allies can be moved through but not
 * ended on; enemies block.
 */
export function reachable(
  map: GridMap,
  start: Pos,
  budgetSquares: number,
  blocked: (p: Pos) => 'enemy' | 'ally' | null,
): Map<string, Reach> {
  interface Node { pos: Pos; parity: 0 | 1; cost: number; path: Pos[] }
  const best = new Map<string, number>(); // key|parity -> cost
  const out = new Map<string, Reach>();
  const queue: Node[] = [{ pos: start, parity: 0, cost: 0, path: [start] }];
  best.set(`${key(start)}|0`, 0);
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost || a.pos.y - b.pos.y || a.pos.x - b.pos.x);
    const node = queue.shift()!;
    const k = key(node.pos);
    const occ = blocked(node.pos);
    if (occ === null || k === key(start)) {
      const prev = out.get(k);
      if (!prev || node.cost < prev.cost) out.set(k, { cost: node.cost, path: node.path });
    }
    for (const [dx, dy] of DIRS) {
      const next = { x: node.pos.x + dx, y: node.pos.y + dy };
      if (!map.passable(next) || blocked(next) === 'enemy') continue;
      const diagonal = dx !== 0 && dy !== 0;
      if (diagonal && (!map.passable({ x: node.pos.x + dx, y: node.pos.y }) || !map.passable({ x: node.pos.x, y: node.pos.y + dy }))) continue;
      const t = map.terrain(next);
      let step: number;
      let parity = node.parity;
      if (diagonal) {
        step = t.cost > 1 ? 3 : node.parity ? 2 : 1;
        parity = node.parity ? 0 : 1;
      } else {
        step = t.cost;
      }
      const cost = node.cost + step;
      if (cost > budgetSquares) continue;
      const bk = `${key(next)}|${parity}`;
      if ((best.get(bk) ?? Infinity) <= cost) continue;
      best.set(bk, cost);
      queue.push({ pos: next, parity, cost, path: [...node.path, next] });
    }
  }
  return out;
}

/** Line of sight between square centers. Walls block; creatures and undergrowth do not. */
export function lineOfSight(map: GridMap, a: Pos, b: Pos): boolean {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 8;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const p = { x: Math.round(a.x + (b.x - a.x) * t), y: Math.round(a.y + (b.y - a.y) * t) };
    if ((p.x === a.x && p.y === a.y) || (p.x === b.x && p.y === b.y)) continue;
    if (map.terrain(p).blocksSight) return false;
  }
  return true;
}
