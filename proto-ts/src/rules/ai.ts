import { Battle } from './battle';
import { adjacent, distanceSquares, Pos } from './grid';
import { Attack, Unit } from './units';

/** Simple deterministic tactics for one creature's turn. Same state and seed, same choices. */
export function takeAiTurn(b: Battle): void {
  const u = b.current();
  if (u.paralyzedRounds > 0 || u.down || b.outcome()) {
    b.endTurn();
    return;
  }
  const foes = b.living(u.side === 'haterades' ? 'monsters' : 'haterades');
  const melee = u.attacks.find((a) => a.mode === 'melee');
  const ranged = u.attacks.filter((a) => a.mode !== 'melee');
  const engaged = foes.some((f) => adjacent(f.pos, u.pos));

  // 1. Already next to a foe: stay and make a full attack.
  if (melee && engaged) {
    const t = pickTarget(b, u, foes.filter((f) => adjacent(f.pos, u.pos)), melee);
    b.attack(u, t, melee);
    b.endTurn();
    return;
  }

  // 2. An archer with a clear shot stands and shoots (full attack).
  if (u.prefersRanged && ranged.length && !engaged) {
    const shot = bestShot(b, u, foes, ranged);
    if (shot) {
      b.attack(u, shot.t, shot.a);
      b.endTurn();
      return;
    }
  }

  // 3. Move to the best square next to a foe, then attack.
  const options = [...b.moveOptions(u).values()];
  if (melee) {
    let best: { pos: Pos; t: Unit; score: number } | null = null;
    for (const o of options) {
      const p = o.path[o.path.length - 1];
      for (const f of foes) {
        if (!adjacent(p, f.pos)) continue;
        const score = squareScore(b, u, p, f) - o.cost * 0.1;
        if (!best || score > best.score) best = { pos: p, t: f, score };
      }
    }
    if (best) {
      b.move(u, best.pos);
      b.attack(u, best.t, melee);
      b.endTurn();
      return;
    }
  }

  // 4. Close in on the nearest foe; throw or shoot if that is all it can do.
  let dest: Pos = u.pos;
  let bestD = Infinity;
  for (const o of options) {
    const p = o.path[o.path.length - 1];
    const d = Math.min(...foes.map((f) => distanceSquares(p, f.pos)));
    if (d < bestD) {
      bestD = d;
      dest = p;
    }
  }
  if (dest !== u.pos) b.move(u, dest);
  const shot = ranged.length ? bestShot(b, u, foes, ranged) : null;
  if (shot) b.attack(u, shot.t, shot.a);
  b.endTurn();
}

function squareScore(b: Battle, u: Unit, p: Pos, f: Unit): number {
  let s = 0;
  const dx = p.x - f.pos.x;
  const dy = p.y - f.pos.y;
  const flank = b.living(u.side).some((a) => a.id !== u.id && a.pos.x - f.pos.x === -dx && a.pos.y - f.pos.y === -dy);
  if (flank) s += u.sneakAttack ? 20 : 10;
  if (b.map.terrain(p).high) s += 3;
  if (b.map.terrain(p).concealment) s += 2;
  s -= f.hp * 0.2; // finish off the weakest
  return s;
}

function pickTarget(b: Battle, u: Unit, foes: Unit[], a: Attack): Unit {
  return [...foes].sort((x, y) => x.hp - y.hp || b.targetAc(x) - b.targetAc(y) || x.id.localeCompare(y.id))
    .find((f) => b.canAttack(u, f, a))!;
}

function bestShot(b: Battle, u: Unit, foes: Unit[], ranged: Attack[]): { t: Unit; a: Attack } | null {
  for (const a of ranged) {
    const ts = foes.filter((f) => b.canAttack(u, f, a));
    if (ts.length) return { t: pickTarget(b, u, ts, a), a };
  }
  return null;
}

/** Play the fight to the end with both sides on the AI. Returns the outcome. */
export function autoBattle(b: Battle, maxRounds = 30): string {
  let guard = 0;
  while (!b.outcome() && b.round <= maxRounds && guard++ < 2000) takeAiTurn(b);
  return b.outcome() ?? 'draw';
}
