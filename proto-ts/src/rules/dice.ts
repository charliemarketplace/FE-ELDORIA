import { Rng } from './rng';

export interface DiceExpr {
  count: number;
  sides: number;
  mod: number;
}

/** Parse "1d8", "2d4+1", "1d6-1". */
export function parseDice(text: string): DiceExpr {
  const m = /^\s*(\d+)d(\d+)\s*([+-]\s*\d+)?\s*$/.exec(text);
  if (!m) throw new Error(`bad dice expression: ${text}`);
  return { count: Number(m[1]), sides: Number(m[2]), mod: m[3] ? Number(m[3].replace(/\s/g, '')) : 0 };
}

export interface DiceRoll {
  rolls: number[];
  total: number;
}

/** Roll dice. The modifier is added once. */
export function rollDice(rng: Rng, expr: DiceExpr, extraMod = 0): DiceRoll {
  const rolls: number[] = [];
  for (let i = 0; i < expr.count; i++) rolls.push(rng.die(expr.sides));
  const total = rolls.reduce((a, b) => a + b, 0) + expr.mod + extraMod;
  return { rolls, total };
}

export interface CritSpec {
  /** Lowest natural d20 that threatens a critical (20 for "x2", 19 for "19-20/x2"). */
  threat: number;
  mult: number;
}

/** Parse SRD crit text: "x3", "19-20/x2", "18-20/x2". */
export function parseCrit(text: string): CritSpec {
  const m = /^(?:(\d+)-20\/)?[x×](\d+)$/.exec(text.trim());
  if (!m) throw new Error(`bad crit text: ${text}`);
  return { threat: m[1] ? Number(m[1]) : 20, mult: Number(m[2]) };
}
