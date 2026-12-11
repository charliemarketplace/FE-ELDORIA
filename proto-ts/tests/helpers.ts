import { FIRE_BEETLE, GHOUL, HATERADES, monster } from '../src/data/roster';
import { Battle } from '../src/rules/battle';
import { GridMap, Pos } from '../src/rules/grid';
import { UnitDef } from '../src/rules/units';

export const hero = (id: string): UnitDef => {
  const h = HATERADES.find((x) => x.id === id);
  if (!h) throw new Error(`no hero ${id}`);
  return h;
};
export const brannoc = hero('brannoc');
export const gorza = hero('gorza');
export const pell = hero('pell');
export const wren = hero('wren');
export const tamsin = hero('tamsin');
export const ilsabet = hero('ilsabet');
export const ghoul = monster(GHOUL, 'g', 'Ghoul', 'G');
export const beetle = monster(FIRE_BEETLE, 'b', 'Giant Fire Beetle', 'B');
export const beetle2 = monster(FIRE_BEETLE, 'b2', 'Giant Fire Beetle', 'B2');

export const OPEN = ['.....', '.....', '.....', '.....', '.....'];

/**
 * Given a map and creatures, a battle where it is the first creature's turn, nobody is flat-footed,
 * and the d20 (and d100) results come out in the order given. Rolls past the list come out 10 (and 100).
 */
export function rigged(rows: string[], setup: Array<{ def: UnitDef; pos: Pos }>, d20s: number[] = [], d100s: number[] = []): Battle {
  const b = new Battle(new GridMap('test', rows), setup, 1);
  b.turnIndex = b.order.indexOf(setup[0].def.id);
  for (const u of b.units) u.flatFooted = false;
  b.rng.d20 = () => d20s.shift() ?? 10;
  b.rng.d100 = () => d100s.shift() ?? 100;
  return b;
}

/** End turns until it is this creature's turn. */
export function turnOf(b: Battle, id: string): void {
  for (let i = 0; i < 100 && b.current().id !== id; i++) b.exec({ t: 'end' });
}

export const at = (x: number, y: number): Pos => ({ x, y });
export const aooLines = (b: Battle): string[] => b.log.map((l) => l.text).filter((t) => t.startsWith('Attack of opportunity'));
