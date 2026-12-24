import { Battle, CURES, turningStep } from './battle';
import { DIRS, flanks, footprint, inSpace, key, Pos, Reach, spaceDistance, spaceFits, spacesTouch, withinReach } from './grid';
import { Attack, casterLevelOf, isEvil, reachOf, spaceOf, SpellId, Unit } from './units';

/** SRD distance in squares between the nearest squares of two creatures; u stands on `at` (D-332). */
const gapTo = (u: Unit, at: Pos, f: Unit): number => spaceDistance(at, spaceOf(u), f.pos, spaceOf(f));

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
  if (b.sweeping()) {
    // The free sweep (D-348): no foes left, so walk to the nearest chest or loot bag and take it.
    sweep(b, u);
    if (!b.outcome()) b.exec({ t: 'end' });
    return;
  }
  if (u.turnedRounds > 0) {
    flee(b, u);
    b.exec({ t: 'end' });
    return;
  }
  if (u.stuck) {
    // Held by Entangle's plants: attack a foe in reach, else try to break loose.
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
  } else {
    // Class magic first (D-302). Each step checks for its own ability, so a creature without one is not changed.
    if (b.canRage(u) && foesOf(b, u).some((f) => gapTo(u, u.pos, f) <= b.speedSquares(u) + 1)) b.exec({ t: 'rage' });
    // A singing bard casts no spell that is not a cure: casting ends the song (D-323).
    const cast = (): boolean => !u.singing && castSpell(b, u);
    if (!turnUndead(b, u) && !heal(b, u) && !layOnHands(b, u) && !sing(b, u) && !bless(b, u) && !cast() && !throwFire(b, u)) fight(b, u);
  }
  b.exec({ t: 'end' });
}

/**
 * A turned undead (D-298): it moves away from the one who turned it, up to two moves, by routes that provoke as few
 * attacks of opportunity as it can. It makes no attack. When no move takes it farther, it stays and cowers.
 */
function flee(b: Battle, u: Unit): void {
  const from = b.units.find((x) => x.id === u.turnedBy);
  if (!from || u.stuck) return;
  if (u.prone) b.exec({ t: 'standUp' });
  const away = (p: Pos): number => gapTo(u, p, from);
  for (let i = 0; i < 2 && b.canMove(u) && !u.down && u.paralyzedRounds === 0; i++) {
    let best: { pos: Pos; score: number } | null = null;
    for (const o of b.moveOptions(u, true).values()) {
      const p = o.path[o.path.length - 1];
      if (o.cost === 0 || away(p) <= away(u.pos)) continue;
      const score = away(p) * 10 - pathPenalty(b, u, o);
      if (!best || score > best.score || (score === best.score && key(p) < key(best.pos))) best = { pos: p, score };
    }
    if (!best) return;
    b.exec({ t: 'move', to: best.pos, avoid: true });
  }
}

/** Turn undead when it turns two undead or more, or destroys one (on an average turning check). */
function turnUndead(b: Battle, u: Unit): boolean {
  if (!b.canTurn(u)) return false;
  const t = u.turnUndead!;
  const maxHd = t.level + turningStep(10 + t.cha);
  const able = b.turnTargets(u).filter((f) => (f.hd ?? 1) <= maxHd);
  if (able.length < 2 && !able.some((f) => t.level >= 2 * (f.hd ?? 1))) return false;
  b.exec({ t: 'turn' });
  return true;
}

/**
 * Cure an ally at half hit points or less, the most hurt first: from where the caster stands, or after one move that
 * provokes nothing. Cure Moderate Wounds when the ally has lost more than it heals on average, else Cure Light Wounds.
 */
function heal(b: Battle, u: Unit): boolean {
  if (!b.canStandard(u) || u.rageRounds) return false;
  const ready = (['cureSeriousWounds', 'cureModerateWounds', 'cureLightWounds'] as const).filter((id) => b.spell(u, id));
  if (!ready.length) return false;
  const hurt = b.living(u.side).filter((a) => a.hp * 2 <= a.maxHp).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp || x.id.localeCompare(y.id));
  for (const a of hurt) {
    const avg = (id: SpellId): number => {
      const c = CURES[id]!;
      const s = b.spell(u, id);
      return (c.count * (c.sides + 1)) / 2 + Math.min(c.cap, s ? casterLevelOf(u.spells, s) : 1);
    };
    const id = ready.find((x) => a.maxHp - a.hp >= avg(x)) ?? ready[ready.length - 1];
    if (!b.spellArea(u, id, a.pos) && b.budget.move && b.canMove(u)) {
      const spot = [...b.moveOptions(u, true).values()]
        .filter((o) => o.cost > 0 && !o.provokers.length && spacesTouch(o.path[o.path.length - 1], spaceOf(u), a.pos, spaceOf(a)))
        .sort((x, y) => x.cost - y.cost || key(x.path[x.path.length - 1]).localeCompare(key(y.path[y.path.length - 1])))[0];
      if (!spot) continue;
      b.exec({ t: 'move', to: spot.path[spot.path.length - 1], avoid: true });
      if (u.down || u.paralyzedRounds > 0) return true;
    }
    if (!b.spellArea(u, id, a.pos) || !b.canStandard(u)) continue;
    b.exec({ t: 'cast', spell: id, at: a.pos, defensive: castsDefensively(b, u, id) });
    return true;
  }
  return false;
}

/**
 * Lay on hands (D-322): on itself or an adjacent ally at half hit points or less, the most hurt first; or on an
 * adjacent undead foe the pool can destroy.
 */
function layOnHands(b: Battle, u: Unit): boolean {
  if (!b.canLayOnHands(u)) return false;
  const ts = b.layTargets(u);
  const hurt = ts.filter((t) => t.side === u.side && t.hp * 2 <= t.maxHp).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp || x.id.localeCompare(y.id))[0];
  const undead = ts.find((t) => t.side !== u.side && t.hp <= u.layOnHands!.uses);
  const t = hurt ?? undead;
  if (!t) return false;
  b.exec({ t: 'layOnHands', at: t.pos });
  return true;
}

/** Inspire courage (D-323) while foes stand, when the song reaches two allies or more (the bard counts) not yet inspired. */
function sing(b: Battle, u: Unit): boolean {
  if (!b.canSing(u) || !foesOf(b, u).length) return false;
  const n = u.music!.bonus;
  if (b.songTargets(u).filter((t) => t.courage < n).length < 2) return false;
  b.exec({ t: 'sing' });
  return true;
}

/** Bless when it reaches three allies or more who are not blessed yet. */
function bless(b: Battle, u: Unit): boolean {
  if (!b.canStandard(u) || u.rageRounds || !b.spell(u, 'bless')) return false;
  const area = b.spellArea(u, 'bless', u.pos) ?? [];
  if (area.filter((p) => !b.unitAt(p)?.blessed).length < 3) return false;
  b.exec({ t: 'cast', spell: 'bless', at: u.pos, defensive: castsDefensively(b, u, 'bless') });
  return true;
}

/**
 * Foes the AI plays against. Heroes on the AI with no foe in view walk toward the hidden groups (D-347), as a player
 * would search the rooms; the first look wakes them.
 */
const foesOf = (b: Battle, u: Unit): Unit[] => {
  const seen = b.foesOf(u);
  return seen.length || u.side !== 'haterades' ? seen : b.hiddenFoes();
};

/**
 * Every AI attack: Power Attack for the points that give the most damage on average (SRD feat, D-228). A paladin
 * smites an evil foe with a smite left (D-302).
 */
function attack(b: Battle, u: Unit, t: Unit, weapon: number, full: boolean): void {
  const power = b.bestPower(u, t, u.attacks[weapon], full);
  const smite = isEvil(t) && b.canSmite(u, u.attacks[weapon]);
  b.exec({ t: 'attack', target: t.id, weapon, full, ...(power > 0 ? { power } : {}), ...(smite ? { smite: true } : {}) });
}

/** Cast defensively when a foe threatens the caster and the Concentration check keeps the spell at least half the time (D-229). */
const castsDefensively = (b: Battle, u: Unit, id: SpellId): boolean => b.provokersHere(u).length > 0 && b.defensiveCast(u, id).pct >= 50;

/** A guard (the mummy) stays put until a foe comes close or something hurts it. */
const holdsGround = (b: Battle, u: Unit): boolean =>
  u.guardsWithin !== undefined && u.hp === u.maxHp && !foesOf(b, u).some((f) => gapTo(u, u.pos, f) <= u.guardsWithin!);

/** Attack a foe already in reach, with a full attack when it helps. */
function attackInReach(b: Battle, u: Unit): void {
  const melee = u.attacks.findIndex((a) => a.mode === 'melee');
  if (melee < 0) return;
  const a = u.attacks[melee];
  const t = pickTarget(b, u, foesOf(b, u).filter((f) => b.canAttack(u, f, a)), a);
  if (t) attack(b, u, t, melee, b.canFullAttack(u) && b.fullAttackHelps(u, a));
}
/** In melee at p: u can reach a foe from p, or a foe's reach covers u's space at p (D-332: next to it, for 1-square creatures). */
const engagedAt = (b: Battle, u: Unit, p: Pos): boolean => foesOf(b, u).some((f) => b.engaged(u, f, p));

/**
 * Area spells on a cluster of foes with no allies in it: Fireball or Lightning Bolt (2 foes or more), then Entangle or
 * Grease (2 or more). Then a free reserve feat (D-339), then one-foe spells: Searing Light on undead, Magic Missile
 * (it never misses), Melf's Acid Arrow, each on the foe with the fewest hit points it reaches.
 */
function castSpell(b: Battle, u: Unit): boolean {
  if (!b.canStandard(u) || !u.spells?.length) return false;
  const foes = foesOf(b, u);
  const inArea = (area: Pos[], t: Unit): boolean => area.some((q) => inSpace(t.pos, spaceOf(t), q));
  for (const id of ['fireball', 'lightningBolt', 'entangle', 'grease'] as const) {
    if (!b.spell(u, id)) continue;
    const blast = id === 'fireball' || id === 'lightningBolt';
    let best: { at: Pos; hits: number } | null = null;
    for (const p of b.map.squares()) {
      const area = b.spellArea(u, id, p);
      if (!area) continue;
      // A foe already held by plants counts for nothing for Entangle or Grease: a second spell on it is wasted.
      const hits = foes.filter((f) => (blast || !f.stuck) && inArea(area, f)).length;
      const allies = b.living(u.side).some((a) => inArea(area, a));
      if (allies || hits < 2) continue;
      if (!best || hits > best.hits) best = { at: p, hits };
    }
    if (best) {
      stepOutOfReach(b, u);
      if (!b.spellArea(u, id, best.at)) return false;
      b.exec({ t: 'cast', spell: id, at: best.at, defensive: castsDefensively(b, u, id) });
      return true;
    }
  }
  const weakest = (id: SpellId, ok: (f: Unit) => boolean = () => true): Unit | undefined =>
    [...foes].sort((x, y) => x.hp - y.hp || x.id.localeCompare(y.id)).find((f) => ok(f) && b.spellArea(u, id, f.pos));
  // Reserve feats provoke nothing and keep the spell: no step needed first.
  for (const id of ['stormBolt', 'acidicSplatter'] as const) {
    if (!b.spell(u, id)) continue;
    const t = weakest(id);
    if (t) {
      b.exec({ t: 'cast', spell: id, at: t.pos });
      return true;
    }
  }
  if (b.spell(u, 'fieryBurst')) {
    for (const p of b.map.squares()) {
      const area = b.spellArea(u, 'fieryBurst', p);
      if (!area || b.living(u.side).some((a) => inArea(area, a)) || !foes.some((f) => inArea(area, f))) continue;
      b.exec({ t: 'cast', spell: 'fieryBurst', at: p });
      return true;
    }
  }
  for (const id of ['searingLight', 'magicMissile', 'acidArrow'] as const) {
    if (!b.spell(u, id)) continue;
    stepOutOfReach(b, u);
    const t = weakest(id, (f) => id !== 'searingLight' || f.type === 'undead' || !b.spell(u, 'magicMissile'));
    if (t) {
      b.exec({ t: 'cast', spell: id, at: t.pos, defensive: castsDefensively(b, u, id) });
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
      .filter((f) => b.living(u.side).filter((a) => a.id !== u.id && b.touching(a, f)).length <= 1)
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
        if (!b.canAttack(u, f, u.attacks[melee], p)) continue;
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
function approachField(b: Battle, u: Unit, throughDoors = false): Map<string, number> {
  const dist = new Map<string, number>();
  const queue: Array<{ p: Pos; d: number }> = [];
  const n = spaceOf(u), r = reachOf(u);
  const foes = foesOf(b, u);
  // With no route on foot, plan through closed doors, then open them (openDoor): a hero searching the rooms for a
  // hidden group, or a group that woke behind a door (D-347).
  const shut = (p: Pos) => throughDoors && n === 1 && b.map.inBounds(p) && b.map.terrain(p).door === 'closed';
  const fits = (p: Pos) => spaceFits(b.map, p, n) || shut(p);
  if (n === 1 && r === 5 && foes.every((f) => spaceOf(f) === 1)) {
    for (const f of foes) {
      for (const [dx, dy] of DIRS) {
        const p = { x: f.pos.x + dx, y: f.pos.y + dy };
        if (!(b.map.passable(p) || shut(p)) || dist.has(key(p))) continue;
        dist.set(key(p), 0);
        queue.push({ p, d: 0 });
      }
    }
  } else {
    // A big creature or a big foe (D-332): the goal is every top-left square where u's space fits and its reach
    // covers a square of a foe's space.
    for (const p of b.map.squares()) {
      if (!fits(p) || !foes.some((f) => footprint(f.pos, spaceOf(f)).some((q) => !inSpace(p, n, q) && withinReach(p, n, r, q)))) continue;
      dist.set(key(p), 0);
      queue.push({ p, d: 0 });
    }
  }
  const cost = (p: Pos) => (shut(p) ? 2 : n === 1 ? b.enterCost(p) : Math.max(...footprint(p, n).map((q) => b.enterCost(q))));
  while (queue.length) {
    queue.sort((a, c) => a.d - c.d);
    const { p, d } = queue.shift()!;
    if (d > (dist.get(key(p)) ?? Infinity)) continue;
    for (const [dx, dy] of DIRS) {
      const nb = { x: p.x + dx, y: p.y + dy };
      if (!fits(nb)) continue;
      const step = cost(p) * (dx && dy ? 1.5 : 1);
      const nd = d + step;
      if (nd < (dist.get(key(nb)) ?? Infinity)) {
        dist.set(key(nb), nd);
        queue.push({ p: nb, d: nd });
      }
    }
  }
  return dist;
}

/** The free sweep on the AI (D-348, D-354): up to two moves toward the nearest chest or loot bag; take it when in reach. */
function sweep(b: Battle, u: Unit): void {
  for (let i = 0; i < 3 && b.sweeping() && !u.down; i++) {
    const here = b.closedLoot().find((l) => b.canOpen(u, l.pos));
    if (here) {
      b.exec({ t: 'open', at: here.pos });
      continue;
    }
    if (!b.canMove(u)) return;
    // Walking cost from every square to the nearest chest, around walls (creatures ignored).
    const dist = new Map<string, number>();
    const queue: Pos[] = [];
    for (const l of b.closedLoot()) {
      dist.set(key(l.pos), 0);
      queue.push(l.pos);
    }
    while (queue.length) {
      const p = queue.shift()!;
      for (const [dx, dy] of DIRS) {
        const n = { x: p.x + dx, y: p.y + dy };
        if (!b.map.inBounds(n) || (!b.map.passable(n) && b.map.terrain(n).door !== 'closed')) continue;
        if (dist.has(key(n))) continue;
        dist.set(key(n), dist.get(key(p))! + 1);
        queue.push(n);
      }
    }
    const far = (p: Pos) => dist.get(key(p)) ?? Infinity;
    let best: Pos | null = null;
    for (const o of b.moveOptions(u, true).values()) {
      const p = o.path[o.path.length - 1];
      // An exit square would walk the hero off the field (D-354): the AI goes round them.
      if (o.cost === 0 || !(far(p) < far(u.pos)) || b.isExit(p)) continue;
      if (!best || far(p) < far(best) || (far(p) === far(best) && key(p) < key(best))) best = p;
    }
    if (best) b.exec({ t: 'move', to: best, avoid: true });
    else {
      openDoor(b, u);
      return;
    }
  }
}

/** Squares of the best move toward the nearest foe, or null when no move gets closer. */
function closer(b: Battle, u: Unit): Pos | null {
  let field = approachField(b, u);
  if (!field.has(key(u.pos))) field = approachField(b, u, true);
  const far = (p: Pos) => field.get(key(p)) ?? Infinity;
  const now = far(u.pos);
  let best: { pos: Pos; score: number } | null = null;
  for (const o of b.moveOptions(u, true).values()) {
    if (o.cost === 0) continue;
    const p = o.path[o.path.length - 1];
    if (!(far(p) < now)) continue;
    const sticky = b.field(p).grease ? 3 : 0;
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
  const flank = b.living(u.side).some((a) => a.id !== u.id && flanks(p, spaceOf(u), a.pos, spaceOf(a), f.pos, spaceOf(f)));
  if (flank) s += u.sneakAttack ? 20 : 10;
  if (b.map.terrain(p).high) s += 3;
  if (b.map.terrain(p).concealment) s += 2;
  if (b.field(p).grease) s -= 15;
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
