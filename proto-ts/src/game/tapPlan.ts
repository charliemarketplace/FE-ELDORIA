/**
 * What a tap on the battle map means, and the commands it turns into. No Phaser here, so the tests can
 * check it: BattleScene asks planTap on every tap and runs planCommands on Confirm.
 *
 * - A foe the chosen weapon reaches: attack it where you stand.
 * - A foe a move away: walk next to it and attack with the chosen melee weapon, in one plan. The planner takes the
 *   5-foot step when one square is enough (it never provokes and keeps the full attack), else the move that
 *   provokes the fewest foes.
 * - Else another of the hero's weapons: one that reaches from here (a bow), then one that reaches after a walk.
 * - A square one step away: a 5-foot step (SRD: moving only 5 ft. in a round is the 5-foot step). It never provokes.
 * - Any other square in reach: a move, or a double move.
 */
import { SPELLS, type Battle, type Command } from '../rules/battle';
import { adjacent, key, Pos, Reach, samePos } from '../rules/grid';
import type { SpellId, Unit } from '../rules/units';
import { trailTo } from './route';

export type TapMode = 'move' | 'withdraw' | 'spell' | 'throw';

/** The walk before an attack on a foe out of reach. */
export interface Approach {
  kind: 'move' | 'step';
  to: Pos;
  path: Pos[];
  provokers: string[];
  feet: number;
  /** The player picked this side (D-272): the move follows this path, not the one the engine would pick. */
  picked?: boolean;
}

export type Plan =
  /** route: the player drew this path (D-261); without it the game picked the route. goRound: the route that provokes fewer foes (D-264). */
  | { kind: 'move'; to: Pos; path: Pos[]; provokers: string[]; mid?: Pos; feet: number; route?: boolean; goRound?: boolean }
  | { kind: 'step' | 'withdraw'; to: Pos; path: Pos[]; provokers: string[]; feet: number }
  | { kind: 'attack'; target: string; weapon: number; approach?: Approach }
  | { kind: 'cast'; spell: SpellId; at: Pos; area: Pos[] }
  | { kind: 'throw'; at: Pos }
  | { kind: 'door' | 'smash'; at: Pos }
  | { kind: 'standUp' | 'breakFree' };

export interface TapOptions {
  mode: TapMode;
  /** Index of the weapon the hero has chosen (u.attacks). */
  weapon: number;
  avoid: boolean;
  spell?: SpellId;
  /** The scene keeps these per turn; left out, they are worked out here. */
  moves?: Map<string, Reach>;
  doubles?: Map<string, { mid: Pos; first: Reach; second: Reach }>;
  steps?: Pos[];
  withdraws?: Map<string, Reach>;
  /** The route the player drew with the cursor or a drag from the hero (D-261). */
  trail?: Pos[] | null;
}

const movesOf = (b: Battle, u: Unit, o: TapOptions) => o.moves ?? b.moveOptions(u, o.avoid);
const stepsOf = (b: Battle, u: Unit, o: TapOptions) => o.steps ?? b.stepOptions(u);

/**
 * What a tap on square t would do, or null when it does nothing.
 * With a spell or the flask picked, a tap on a target aims it; a tap on an open square walks there and keeps the
 * pick, so the hero can move first and cast after (D-257).
 */
export function planTap(b: Battle, u: Unit, t: Pos, o: TapOptions): Plan | null {
  if (o.mode === 'spell' || o.mode === 'throw') {
    const aimed = o.mode === 'spell' ? castPlan(b, u, t, o.spell) : b.canThrow(u, t) && b.canStandard(u) ? { kind: 'throw' as const, at: t } : null;
    if (aimed) return aimed;
    return b.unitAt(t) ? null : walkPlan(b, u, t, o);
  }
  const there = b.unitAt(t);
  // A foe no weapon reaches: Magic Missile, when the hero has it ready, hits any foe in range and sight, next to the caster too.
  if (there && there.side !== u.side) return there.down ? null : attackPlan(b, u, there, o) ?? castPlan(b, u, t, readyMissile(u));
  if (o.mode === 'withdraw') {
    const r = (o.withdraws ?? b.withdrawOptions(u, o.avoid)).get(key(t));
    return r && r.cost > 0 ? { kind: 'withdraw', to: t, path: r.path, provokers: r.provokers, feet: r.cost * 5 } : null;
  }
  return walkPlan(b, u, t, o);
}

/** A spell aimed at square t, or null when it cannot be cast there now. */
function castPlan(b: Battle, u: Unit, t: Pos, spell: SpellId | undefined): Plan | null {
  const area = spell ? b.spellArea(u, spell, t) : null;
  return spell && area && b.canStandard(u) ? { kind: 'cast', spell, at: t, area } : null;
}

const readyMissile = (u: Unit): SpellId | undefined => (u.spells?.some((s) => s.id === 'magicMissile' && s.uses > 0) ? 'magicMissile' : undefined);

/** A tap on a square that is not a foe: open a door, smash a palisade, a 5-foot step, a move or a double move. */
function walkPlan(b: Battle, u: Unit, t: Pos, o: TapOptions): Plan | null {
  const ter = b.map.terrain(t);
  if (ter.door === 'closed' && b.doorAt(u, t) && (b.budget.move || b.budget.standard) && !b.budget.fullRound) return { kind: 'door', at: t };
  if (!ter.passable && b.smashable(u, t) && b.canStandard(u)) return { kind: 'smash', at: t };
  if (stepsOf(b, u, o).some((q) => samePos(q, t))) return { kind: 'step', to: t, path: [u.pos, t], provokers: [], feet: 5 };
  const r = movesOf(b, u, o).get(key(t));
  if (r && r.cost > 0) {
    // A route the player drew to this square wins when it is a legal move (D-261).
    const drawn = trailTo(o.trail ?? null, u.pos, t);
    const own = drawn ? b.pathReach(u, drawn) : null;
    if (own && own.path.some((p, i) => !r.path[i] || !samePos(p, r.path[i]))) return { kind: 'move', to: t, path: own.path, provokers: own.provokers, feet: own.cost * 5, route: true };
    return { kind: 'move', to: t, path: r.path, provokers: r.provokers, feet: r.cost * 5 };
  }
  const d = (o.doubles ?? b.doubleMoveOptions(u, o.avoid)).get(key(t));
  if (d) {
    const path = [...d.first.path, ...d.second.path.slice(1)];
    return { kind: 'move', to: t, path, provokers: [...new Set([...d.first.provokers, ...d.second.provokers])], mid: d.mid, feet: (d.first.cost + d.second.cost) * 5 };
  }
  return null;
}

/**
 * Attack a foe. The chosen weapon where the hero stands; else the chosen melee weapon after a 5-foot step or one
 * move; else another weapon that reaches from here; else another melee weapon after a walk.
 */
export function attackPlan(b: Battle, u: Unit, foe: Unit, o: TapOptions): Plan | null {
  if (!b.canStandard(u)) return null;
  const at = (i: number): Plan | null => (b.canAttack(u, foe, u.attacks[i]) ? { kind: 'attack', target: foe.id, weapon: i } : null);
  const walk = (i: number): Plan | null => {
    const w = u.attacks[i].mode === 'melee' ? bestApproach(b, u, foe, i, o) : null;
    return w ? { kind: 'attack', target: foe.id, weapon: i, approach: w } : null;
  };
  const others = u.attacks.map((_, i) => i).filter((i) => i !== o.weapon);
  return at(o.weapon) ?? walk(o.weapon) ?? others.map(at).find(Boolean) ?? others.map(walk).find(Boolean) ?? null;
}

/** The walk next to a foe that provokes the fewest attacks of opportunity: a 5-foot step first, then the shortest move. */
function bestApproach(b: Battle, u: Unit, foe: Unit, weapon: number, o: TapOptions): Approach | null {
  return approachOptions(b, u, foe, weapon, o)[0] ?? null;
}

/**
 * Every square next to the foe the hero can walk to and attack from with this melee weapon, one walk per square,
 * best first: fewest attacks of opportunity, then a 5-foot step before a move, then the shortest walk.
 */
export function approachOptions(b: Battle, u: Unit, foe: Unit, weapon: number, o: TapOptions): Approach[] {
  const a = u.attacks[weapon];
  if (!a || a.mode !== 'melee') return [];
  const walks: Approach[] = [];
  for (const p of stepsOf(b, u, o)) {
    if (b.canAttack(u, foe, a, p)) walks.push({ kind: 'step', to: p, path: [u.pos, p], provokers: [], feet: 5 });
  }
  // A move that leaves the standard action for the attack: only while the move action is unused.
  if (b.budget.move && b.canMove(u)) {
    for (const r of movesOf(b, u, o).values()) {
      const p = r.path[r.path.length - 1];
      if (r.cost > 0 && adjacent(p, foe.pos) && b.canAttack(u, foe, a, p)) walks.push({ kind: 'move', to: p, path: r.path, provokers: r.provokers, feet: r.cost * 5 });
    }
  }
  const score = (w: Approach) => w.provokers.length * 1000 + (w.kind === 'step' ? 0 : 100) + w.feet / 5;
  walks.sort((x, y) => score(x) - score(y) || x.to.y - y.to.y || x.to.x - y.to.x);
  const seen = new Set<string>();
  return walks.filter((w) => !seen.has(key(w.to)) && !!seen.add(key(w.to)));
}

/**
 * The attack from another side of the foe (D-272): step +1 goes clockwise round the foe, -1 the other way. Null when
 * the plan has no walk first or only one side is open.
 */
export function nextApproach(b: Battle, u: Unit, pl: Plan, o: TapOptions, step: number): Plan | null {
  if (pl.kind !== 'attack' || !pl.approach) return null;
  const foe = b.unit(pl.target);
  const all = approachOptions(b, u, foe, pl.weapon, o);
  if (all.length < 2) return null;
  const ang = (p: Pos) => Math.atan2(p.y - foe.pos.y, p.x - foe.pos.x);
  const ring = [...all].sort((x, y) => ang(x.to) - ang(y.to));
  const cur = pl.approach.to;
  const i = ring.findIndex((w) => samePos(w.to, cur));
  const next = ring[(((i < 0 ? 0 : i) + step) % ring.length + ring.length) % ring.length];
  return { ...pl, approach: { ...next, picked: true } };
}

/** The same attack from square `to` when that side is open, else null (D-272). */
export function approachAt(b: Battle, u: Unit, pl: Plan, o: TapOptions, to: Pos): Plan | null {
  if (pl.kind !== 'attack' || !pl.approach) return null;
  const w = approachOptions(b, u, b.unit(pl.target), pl.weapon, o).find((x) => samePos(x.to, to));
  return w ? { ...pl, approach: { ...w, picked: true } } : null;
}

/** Why a tap on this foe plans nothing: one sentence for the forecast panel. */
export function noAttackReason(b: Battle, u: Unit, foe: Unit, o: TapOptions): string {
  if (!b.canStandard(u)) return 'No attack left this turn.';
  if (o.mode === 'spell' && o.spell) return `${foe.short} is out of range or out of sight of ${SPELLS[o.spell].name}.`;
  if (o.mode === 'throw') return `${foe.short} is out of range of the flask (50 ft.) or out of sight.`;
  const a = u.attacks[o.weapon];
  if (!u.attacks.some((x) => x.mode === 'melee')) return `${foe.short} is out of range of the ${a.name}.`;
  return b.canMove(u) || b.canStep(u)
    ? `${foe.short} is too far to reach and attack this turn.`
    : `${foe.short} is out of reach, and you cannot move again this turn.`;
}

/** Why a one-square move is not a 5-foot step (so it may provoke), or '' when it is or would not provoke. */
export function noStepReason(b: Battle, u: Unit, to: Pos): string {
  if (b.budget.moved) return 'Not a 5-foot step: you already moved this turn.';
  if (b.budget.stepped) return 'Not a 5-foot step: you already took one this turn.';
  if (b.hampered(u.pos) || b.hampered(to)) return 'Not a 5-foot step: difficult terrain.';
  return '';
}

/** Will an attack plan be a full attack? Only when the hero asked for one, has not moved and it gives more attacks. */
export function plansFullAttack(b: Battle, u: Unit, pl: Extract<Plan, { kind: 'attack' }>, wantFull: boolean): boolean {
  return wantFull && pl.approach?.kind !== 'move' && b.canFullAttack(u) && b.fullAttackHelps(u, u.attacks[pl.weapon]);
}

/**
 * A move preview that provokes: the same square by the route that provokes the fewest foes, when that is fewer than
 * the direct route (D-264). One move when it fits, else a double move (no attack after it). Null: nothing better.
 */
export function goRoundPlan(b: Battle, u: Unit, pl: Plan): Plan | null {
  if (pl.kind !== 'move' || pl.goRound || !pl.provokers.length) return null;
  const s = b.moveOptions(u, true).get(key(pl.to));
  let alt: Plan | null = null;
  if (s && s.cost > 0) alt = { kind: 'move', to: pl.to, path: s.path, provokers: s.provokers, feet: s.cost * 5, goRound: true };
  else {
    const d = b.doubleMoveOptions(u, true).get(key(pl.to));
    if (d) {
      const path = [...d.first.path, ...d.second.path.slice(1)];
      alt = { kind: 'move', to: pl.to, path, provokers: [...new Set([...d.first.provokers, ...d.second.provokers])], mid: d.mid, feet: (d.first.cost + d.second.cost) * 5, goRound: true };
    }
  }
  return alt && alt.kind === 'move' && alt.provokers.length < pl.provokers.length ? alt : null;
}

/** The commands a confirmed plan runs, in order. */
export function planCommands(b: Battle, u: Unit, pl: Plan, o: { avoid: boolean; full: boolean; power?: number }): Command[] {
  switch (pl.kind) {
    case 'move':
    {
      const avoid = o.avoid || !!pl.goRound;
      return pl.mid ? [{ t: 'move', to: pl.mid, avoid }, { t: 'move', to: pl.to, avoid }] : [{ t: 'move', to: pl.to, avoid, ...(pl.route || pl.goRound ? { path: pl.path } : {}) }];
    }
    case 'step':
      return [{ t: 'step', to: pl.to }];
    case 'withdraw':
      return [{ t: 'withdraw', to: pl.to, avoid: o.avoid }];
    case 'attack': {
      const w = pl.approach;
      const walk: Command[] = !w ? [] : w.kind === 'step' ? [{ t: 'step', to: w.to }] : [{ t: 'move', to: w.to, avoid: o.avoid, ...(w.picked ? { path: w.path } : {}) }];
      const power = o.power ?? 0;
      return [...walk, { t: 'attack', target: pl.target, weapon: pl.weapon, full: plansFullAttack(b, u, pl, o.full), ...(power > 0 ? { power } : {}) }];
    }
    case 'cast':
      return [{ t: 'cast', spell: pl.spell, at: pl.at, ...(o.avoid && b.provokersHere(u).length ? { defensive: true } : {}) }];
    case 'throw':
      return [{ t: 'throw', at: pl.at }];
    case 'door':
      return [{ t: 'door', at: pl.at }];
    case 'smash':
      return [{ t: 'smash', at: pl.at, weapon: u.attacks.findIndex((a) => a.mode === 'melee') }];
    case 'standUp':
      return [{ t: 'standUp' }];
    case 'breakFree':
      return [{ t: 'breakFree' }];
  }
}
