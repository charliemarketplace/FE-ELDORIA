import { Battle } from './battle';
import { adjacent, DIRS, distanceSquares, key, Pos, Reach, samePos } from './grid';
import { Attack, SpellId, Unit } from './units';

/**
 * Simple deterministic tactics for one creature's turn, issued as commands.
 * Same state and seed, same choices.
 */
export function takeAiTurn(b: Battle): void {
  const u = b.current();
  if (u.down || u.paralyzedRounds > 0 || b.outcome()) {
    b.exec({ t: 'end' });
    return;
  }
  if (u.stuck) {
    // Stuck in a web: attack a foe in reach, else try to break loose.
    const melee = u.attacks.findIndex((a) => a.mode === 'melee');
    const t = melee >= 0 ? pickTarget(b, u, foesOf(b, u).filter((f) => b.canAttack(u, f, u.attacks[melee])), u.attacks[melee]) : undefined;
    if (t) attack(b, u, t, melee, b.fullAttackHelps(u, u.attacks[melee]));
    else if (b.canFullAttack(u)) b.exec({ t: 'breakFree' });
    b.exec({ t: 'end' });
    return;
  }
  if (u.prone) {
    b.exec({ t: 'standUp' });
    if (u.down || u.paralyzedRounds > 0 || b.outcome()) {
      b.exec({ t: 'end' });
      return;
    }
  }
  if (holdsGround(b, u)) {
    attackInReach(b, u);
  } else if (!castSpell(b, u) && !throwFire(b, u)) fight(b, u);
  b.exec({ t: 'end' });
}

const foesOf = (b: Battle, u: Unit): Unit[] => b.foesOf(u);

/** Every AI attack: Power Attack for the points that give the most damage on average (SRD feat, D-228). */
function attack(b: Battle, u: Unit, t: Unit, weapon: number, full: boolean): void {
  const power = b.bestPower(u, t, u.attacks[weapon], full);
  b.exec({ t: 'attack', target: t.id, weapon, full, ...(power > 0 ? { power } : {}) });
}

/** Cast defensively when a foe threatens the caster and the Concentration check keeps the spell at least half the time (D-229). */
const castsDefensively = (b: Battle, u: Unit, id: SpellId): boolean => b.provokersHere(u).length > 0 && b.defensiveCast(u, id).pct >= 50;

/** A guard (the mummy) stays put until a foe comes close or something hurts it. */
const holdsGround = (b: Battle, u: Unit): boolean =>
  u.guardsWithin !== undefined && u.hp === u.maxHp && !foesOf(b, u).some((f) => distanceSquares(f.pos, u.pos) <= u.guardsWithin!);

/** Attack a foe already in reach, with a full attack when it helps. */
function attackInReach(b: Battle, u: Unit): void {
  const melee = u.attacks.findIndex((a) => a.mode === 'melee');
  if (melee < 0) return;
  const a = u.attacks[melee];
  const t = pickTarget(b, u, foesOf(b, u).filter((f) => b.canAttack(u, f, a)), a);
  if (t) attack(b, u, t, melee, b.canFullAttack(u) && b.fullAttackHelps(u, a));
}
const engagedAt = (b: Battle, u: Unit, p: Pos): boolean => foesOf(b, u).some((f) => adjacent(f.pos, p));

/** Ilsabet and Tamsin: Web or Grease on a cluster of foes with no allies in it, else Magic Missile. */
function castSpell(b: Battle, u: Unit): boolean {
  if (!b.canStandard(u) || !u.spells?.length) return false;
  const foes = foesOf(b, u);
  for (const id of ['web', 'grease'] as const) {
    if (!b.spell(u, id)) continue;
    let best: { at: Pos; hits: number } | null = null;
    for (const p of b.map.squares()) {
      const area = b.spellArea(u, id, p);
      if (!area) continue;
      const hits = foes.filter((f) => area.some((q) => samePos(q, f.pos))).length;
      const allies = b.living(u.side).some((a) => area.some((q) => samePos(q, a.pos)));
      if (allies || hits < (id === 'web' ? 3 : 2)) continue;
      if (!best || hits > best.hits) best = { at: p, hits };
    }
    if (best) {
      stepOutOfReach(b, u);
      if (!b.spellArea(u, id, best.at)) return false;
      b.exec({ t: 'cast', spell: id, at: best.at, defensive: castsDefensively(b, u, id) });
      return true;
    }
  }
  if (b.spell(u, 'magicMissile')) {
    stepOutOfReach(b, u);
    const t = [...foes].sort((x, y) => x.hp - y.hp || x.id.localeCompare(y.id)).find((f) => b.spellArea(u, 'magicMissile', f.pos));
    if (t) {
      b.exec({ t: 'cast', spell: 'magicMissile', at: t.pos, defensive: castsDefensively(b, u, 'magicMissile') });
      return true;
    }
  }
  return false;
}

/**
 * Alchemist's fire at a foe that fire hurts most (vulnerable to fire) or that shrugs off weapons (damage reduction),
 * when at most one ally stands next to it to take the splash.
 */
function throwFire(b: Battle, u: Unit): boolean {
  if (!(u.alchemistsFire ?? 0) || !b.canStandard(u)) return false;
  const pick = () =>
    foesOf(b, u)
      .filter((f) => (f.vulnerableToFire || (f.damageReduction ?? 0) > 0) && b.canThrow(u, f.pos))
      .filter((f) => b.living(u.side).filter((a) => a.id !== u.id && adjacent(a.pos, f.pos)).length <= 1)
      .sort((x, y) => x.hp - y.hp || x.id.localeCompare(y.id))[0];
  if (!pick()) return false;
  stepOutOfReach(b, u);
  const t = pick();
  if (!t) return false;
  b.exec({ t: 'throw', at: t.pos });
  return true;
}

/** A 5-foot step to a square no foe threatens, before shooting or casting. */
function stepOutOfReach(b: Battle, u: Unit): void {
  if (!b.provokersHere(u).length) return;
  const safe = b.stepOptions(u).find((p) => !engagedAt(b, u, p));
  if (safe) b.exec({ t: 'step', to: safe });
}

function fight(b: Battle, u: Unit): void {
  const melee = u.attacks.findIndex((a) => a.mode === 'melee');
  const ranged = u.attacks.map((a, i) => ({ a, i })).filter((x) => x.a.mode !== 'melee');
  const foes = foesOf(b, u);

  // Archers step out of reach, then shoot.
  if (u.prefersRanged && ranged.length) {
    stepOutOfReach(b, u);
    if (!engagedAt(b, u, u.pos) && shoot(b, u, ranged)) return;
  }

  // Next to a foe: full attack when it gives more attacks, else one attack.
  if (melee >= 0 && engagedAt(b, u, u.pos)) {
    const a = u.attacks[melee];
    const t = pickTarget(b, u, foes.filter((f) => b.canAttack(u, f, a)), a);
    if (t) {
      attack(b, u, t, melee, b.canFullAttack(u) && b.fullAttackHelps(u, a));
      return;
    }
  }

  // Move next to a foe and attack, provoking as few attacks of opportunity as it can.
  const options = [...b.moveOptions(u, true).values()].filter((o) => o.cost > 0);
  if (melee >= 0 && !u.prefersRanged) {
    let best: { pos: Pos; score: number } | null = null;
    for (const o of options) {
      const p = o.path[o.path.length - 1];
      for (const f of foes) {
        if (!adjacent(p, f.pos)) continue;
        const score = squareScore(b, u, p, f) - pathPenalty(b, u, o);
        if (!best || score > best.score) best = { pos: p, score };
      }
    }
    if (best && best.score > -20) {
      b.exec({ t: 'move', to: best.pos, avoid: true });
      if (u.down || u.paralyzedRounds > 0) return;
      const a = u.attacks[melee];
      const t = pickTarget(b, u, foesOf(b, u).filter((f) => b.canAttack(u, f, a)), a);
      if (t && b.canStandard(u)) attack(b, u, t, melee, false);
      return;
    }
  }

  // Archers and throwers: move to a square with a shot, then shoot.
  if (ranged.length && (u.prefersRanged || melee < 0)) {
    const spots = options.filter((o) => {
      const p = o.path[o.path.length - 1];
      return !engagedAt(b, u, p) && !o.provokers.length && foes.some((f) => ranged.some(({ a }) => b.canAttack(u, f, a, p)));
    });
    spots.sort((x, y) => pathPenalty(b, u, x) - pathPenalty(b, u, y) || x.cost - y.cost);
    if (spots.length) {
      b.exec({ t: 'move', to: spots[0].path[spots[0].path.length - 1], avoid: true });
      if (u.down || u.paralyzedRounds > 0) return;
      shoot(b, u, ranged);
      return;
    }
  }

  // Close in: up to two move actions toward the nearest foe.
  for (let i = 0; i < 2 && b.canMove(u) && !u.down && u.paralyzedRounds === 0; i++) {
    const dest = closer(b, u);
    if (!dest) {
      openDoor(b, u);
      break;
    }
    b.exec({ t: 'move', to: dest, avoid: true });
    if (engagedAt(b, u, u.pos)) {
      if (melee >= 0 && b.canStandard(u)) {
        const a = u.attacks[melee];
        const t = pickTarget(b, u, foesOf(b, u).filter((f) => b.canAttack(u, f, a)), a);
        if (t) attack(b, u, t, melee, false);
      }
      return;
    }
  }
  if (b.canStandard(u) && ranged.length && !u.down) shoot(b, u, ranged);
}

/**
 * Movement cost from every square to the nearest square next to a foe, around walls, water and webs.
 * Creatures are ignored, so a crowd does not hide a route.
 */
function approachField(b: Battle, u: Unit): Map<string, number> {
  const dist = new Map<string, number>();
  const queue: Array<{ p: Pos; d: number }> = [];
  for (const f of foesOf(b, u)) {
    for (const [dx, dy] of DIRS) {
      const p = { x: f.pos.x + dx, y: f.pos.y + dy };
      if (!b.map.passable(p) || dist.has(key(p))) continue;
      dist.set(key(p), 0);
      queue.push({ p, d: 0 });
    }
  }
  while (queue.length) {
    queue.sort((a, c) => a.d - c.d);
    const { p, d } = queue.shift()!;
    if (d > (dist.get(key(p)) ?? Infinity)) continue;
    for (const [dx, dy] of DIRS) {
      const n = { x: p.x + dx, y: p.y + dy };
      if (!b.map.passable(n)) continue;
      const step = b.enterCost(p) * (dx && dy ? 1.5 : 1);
      const nd = d + step;
      if (nd < (dist.get(key(n)) ?? Infinity)) {
        dist.set(key(n), nd);
        queue.push({ p: n, d: nd });
      }
    }
  }
  return dist;
}

/** Squares of the best move toward the nearest foe, or null when no move gets closer. */
function closer(b: Battle, u: Unit): Pos | null {
  const field = approachField(b, u);
  const far = (p: Pos) => field.get(key(p)) ?? Infinity;
  const now = far(u.pos);
  let best: { pos: Pos; score: number } | null = null;
  for (const o of b.moveOptions(u, true).values()) {
    if (o.cost === 0) continue;
    const p = o.path[o.path.length - 1];
    if (!(far(p) < now)) continue;
    const sticky = b.field(p).web || b.field(p).grease ? 3 : 0;
    const score = far(p) + pathPenalty(b, u, o) * 0.25 + sticky;
    if (!best || score < best.score || (score === best.score && key(p) < key(best.pos))) best = { pos: p, score };
  }
  return best?.pos ?? null;
}

/** No move gets closer: open a closed door next to the creature. */
function openDoor(b: Battle, u: Unit): void {
  if (b.budget.fullRound || (!b.budget.move && !b.budget.standard)) return;
  const door = [...b.map.squares()].find((p) => b.map.terrain(p).door === 'closed' && b.doorAt(u, p));
  if (door) b.exec({ t: 'door', at: door });
}

/**
 * Cost of a route: each attack of opportunity on it counts 8, plus up to 30 more for a foe whose one hit
 * would take most of the mover's hit points. Then hazards and distance.
 */
function pathPenalty(b: Battle, u: Unit, o: Reach): number {
  let aoo = 0;
  for (const id of o.provokers) {
    const f = b.unit(id);
    const a = f.attacks.find((x) => x.mode === 'melee');
    const avg = a ? (a.dice.count * (a.dice.sides + 1)) / 2 + a.dmgMod : 0;
    aoo += 8 + 30 * Math.min(1, avg / Math.max(1, u.hp));
  }
  return aoo + o.hazards * 5 + o.cost * 0.1;
}

function shoot(b: Battle, u: Unit, ranged: Array<{ a: Attack; i: number }>): boolean {
  if (!b.canStandard(u)) return false;
  for (const { a, i } of ranged) {
    const t = pickTarget(b, u, foesOf(b, u).filter((f) => b.canAttack(u, f, a)), a);
    if (!t) continue;
    attack(b, u, t, i, b.canFullAttack(u) && b.fullAttackHelps(u, a));
    return true;
  }
  return false;
}

function squareScore(b: Battle, u: Unit, p: Pos, f: Unit): number {
  let s = 0;
  const dx = p.x - f.pos.x;
  const dy = p.y - f.pos.y;
  const flank = b.living(u.side).some((a) => a.id !== u.id && a.pos.x - f.pos.x === -dx && a.pos.y - f.pos.y === -dy);
  if (flank) s += u.sneakAttack ? 20 : 10;
  if (b.map.terrain(p).high) s += 3;
  if (b.map.terrain(p).concealment) s += 2;
  if (b.field(p).grease || b.field(p).web) s -= 15;
  s -= f.hp * 0.2; // finish off the weakest
  return s;
}

/** Best expected damage first, then lowest hit points. */
function pickTarget(b: Battle, u: Unit, foes: Unit[], a: Attack): Unit | undefined {
  const value = (f: Unit) => {
    const fc = b.forecast(u, f, a, false);
    return (fc.hitPct * (fc.min + fc.max)) / 2;
  };
  const helpless = (f: Unit) => (f.paralyzedRounds > 0 ? 1 : 0);
  return [...foes].sort((x, y) => helpless(y) - helpless(x) || x.hp - y.hp || value(y) - value(x) || x.id.localeCompare(y.id))[0];
}

/** Play the fight to the end with both sides on the AI. Returns the outcome. */
export function autoBattle(b: Battle, maxRounds = 30): string {
  let guard = 0;
  while (!b.outcome() && b.round <= maxRounds && guard++ < 3000) takeAiTurn(b);
  return b.outcome() ?? 'draw';
}
