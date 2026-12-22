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
 * - With a cure spell picked, a tap on an ally (or the hero) out of touch range walks next to it, then casts (D-303).
 */
import { CURES, SPELLS, type Battle, type Command } from '../rules/battle';
import { key, Pos, Reach, samePos } from '../rules/grid';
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
}

export type Plan =
  /** route: the player drew this path (D-261); without it the game picked the route. goRound: the route that provokes fewer foes (D-264). */
  | { kind: 'move'; to: Pos; path: Pos[]; provokers: string[]; mid?: Pos; feet: number; route?: boolean; goRound?: boolean }
  | { kind: 'step' | 'withdraw'; to: Pos; path: Pos[]; provokers: string[]; feet: number }
  | { kind: 'attack'; target: string; weapon: number; approach?: Approach }
  /** approach: a walk into range first (D-272). */
  | { kind: 'cast'; spell: SpellId; at: Pos; area: Pos[]; approach?: Approach }
  | { kind: 'throw'; at: Pos }
  /** open: a chest on the square or next to it (D-348). */
  | { kind: 'door' | 'smash' | 'open'; at: Pos }
  | { kind: 'standUp' | 'breakFree' }
  /** Class abilities from the square menu (D-303): rage (a free action) and turn undead (the undead it can reach). */
  | { kind: 'rage' }
  | { kind: 'turn'; targets: string[] }
  | { kind: 'sing' }
  | { kind: 'layOnHands'; at: Pos };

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
  /** The hero's starred spells (D-286): the menu offers these. Left out, every spell with uses left. */
  ring?: SpellId[];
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
    const there = b.seenAt(t);
    // A foe out of range of the spell: walk to the nearest square in range, then cast (D-272). The same for an ally
    // out of reach of a cure (D-303).
    if (there && o.mode === 'spell' && !there.down && there !== u && (there.side !== u.side || isCure(o.spell))) return castFrom(b, u, t, o.spell, o);
    return there ? null : walkPlan(b, u, t, o);
  }
  const there = b.seenAt(t);
  // A foe no weapon reaches: Magic Missile, when the hero has it ready, hits any foe in range and sight, next to the caster too.
  if (there && there.side !== u.side) return there.down ? null : attackPlan(b, u, there, o) ?? castPlan(b, u, t, readyMissile(u));
  if (o.mode === 'withdraw') {
    const r = (o.withdraws ?? b.withdrawOptions(u, o.avoid)).get(key(t));
    return r && r.cost > 0 ? { kind: 'withdraw', to: t, path: r.path, provokers: r.provokers, feet: r.cost * 5 } : null;
  }
  return walkPlan(b, u, t, o);
}

/** A spell aimed at square t, or null when it cannot be cast there now. */
function castPlan(b: Battle, u: Unit, t0: Pos, spell: SpellId | undefined): Plan | null {
  const t = aimAt(b, spell, t0);
  const area = spell ? b.spellArea(u, spell, t) : null;
  // Enlarge Person takes the whole turn (D-333): only with the standard and move actions both unused.
  const can = spell === 'enlargePerson' ? b.canFullAttack(u) : b.canStandard(u);
  return spell && area && can ? { kind: 'cast', spell, at: t, area } : null;
}

/** Spells cast on a creature rather than on squares (D-332): any square of its space aims at the creature. */
export const onCreature = (spell: SpellId | undefined): boolean =>
  spell === 'magicMissile' || spell === 'enlargePerson' || spell === 'bless' || isCure(spell);

/**
 * The square a spell is aimed at: for a spell cast on a creature, the top-left square of the creature in square t, so
 * a tap on any of its squares gives the same plan, and a second tap on another of them confirms it.
 */
function aimAt(b: Battle, spell: SpellId | undefined, t: Pos): Pos {
  const there = onCreature(spell) ? b.seenAt(t) : undefined;
  return there ? { ...there.pos } : t;
}

/** A spell at square t after the shortest walk that brings t into range and sight (D-272). */
function castFrom(b: Battle, u: Unit, t0: Pos, spell: SpellId | undefined, o: TapOptions): Plan | null {
  if (!spell || spell === 'enlargePerson' || !b.canStandard(u)) return null;
  const t = aimAt(b, spell, t0);
  const w = walksTo(b, u, o, (p) => !!standing(u, p, () => b.spellArea(u, spell, t)))[0];
  const area = w && standing(u, w.to, () => b.spellArea(u, spell, t));
  return w && area ? { kind: 'cast', spell, at: t, area, approach: w } : null;
}

/** Run f with u standing on p, then put it back. */
function standing<T>(u: Unit, p: Pos, f: () => T): T {
  const home = u.pos;
  u.pos = p;
  try {
    return f();
  } finally {
    u.pos = home;
  }
}

/**
 * Is square `at` the square a preview acts on, so A (or Enter) there confirms it? For an attack or lay on hands, any
 * square of the target's space counts: all 4 squares of a Large foe and all 9 of a Huge one (D-332). The same for a
 * spell cast on a creature (a cure, Magic Missile, Enlarge Person, Bless on the caster). For an area spell, a throw, a
 * door or a smash, the aimed square; for a walk, where it ends.
 */
export function planAt(b: Battle, u: Unit, pl: Plan, at: Pos): boolean {
  if (pl.kind === 'attack') return b.seenAt(at)?.id === pl.target;
  if (pl.kind === 'layOnHands') {
    const t = b.seenAt(pl.at);
    return !!t && b.seenAt(at) === t;
  }
  if (pl.kind === 'cast' && onCreature(pl.spell)) {
    // A spell on a creature: any square of its space (D-332).
    const t = b.seenAt(pl.at);
    return !!t && b.seenAt(at) === t;
  }
  if (pl.kind === 'cast' || pl.kind === 'throw' || pl.kind === 'door' || pl.kind === 'smash' || pl.kind === 'open') return samePos(pl.at, at);
  if ('to' in pl) return samePos(pl.to, at);
  return b.seenAt(at) === u;
}

/** A cure spell: cast on an ally or the caster by touch (D-295). */
export const isCure = (id: SpellId | undefined): boolean => !!id && (!!CURES[id] || id === 'touchOfHealing');

const readyMissile = (u: Unit): SpellId | undefined => (u.spells?.some((s) => s.id === 'magicMissile' && s.uses > 0) ? 'magicMissile' : undefined);

/** A tap on a square that is not a foe: open a door, smash a palisade, a 5-foot step, a move or a double move. */
function walkPlan(b: Battle, u: Unit, t: Pos, o: TapOptions): Plan | null {
  const ter = b.map.terrain(t);
  if (b.canOpen(u, t)) return { kind: 'open', at: t };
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
    const w = approachOptions(b, u, foe, i, o)[0];
    return w ? { kind: 'attack', target: foe.id, weapon: i, approach: w } : null;
  };
  const others = u.attacks.map((_, i) => i).filter((i) => i !== o.weapon);
  return at(o.weapon) ?? walk(o.weapon) ?? others.map(at).find(Boolean) ?? others.map(walk).find(Boolean) ?? null;
}

/**
 * The squares the hero can walk to and attack the foe from with this weapon, nearest first (D-272): next to it for a
 * melee weapon, in range and sight for a bow or sling.
 */
export function approachOptions(b: Battle, u: Unit, foe: Unit, weapon: number, o: TapOptions): Approach[] {
  const a = u.attacks[weapon];
  if (!a) return [];
  return walksTo(b, u, o, (p) => b.canAttack(u, foe, a, p));
}

/**
 * Every square a 5-foot step or one move reaches where ok holds, one walk per square: the shortest walk first, then
 * the one that provokes fewer attacks of opportunity, then a 5-foot step before a move. A move only while the move
 * action is unused, so the standard action is left for the attack or the spell.
 */
function walksTo(b: Battle, u: Unit, o: TapOptions, ok: (p: Pos) => boolean): Approach[] {
  const walks: Approach[] = [];
  for (const p of stepsOf(b, u, o)) if (ok(p)) walks.push({ kind: 'step', to: p, path: [u.pos, p], provokers: [], feet: 5 });
  if (b.budget.move && b.canMove(u)) {
    for (const r of movesOf(b, u, o).values()) {
      const p = r.path[r.path.length - 1];
      if (r.cost > 0 && ok(p)) walks.push({ kind: 'move', to: p, path: r.path, provokers: r.provokers, feet: r.cost * 5 });
    }
  }
  walks.sort((x, y) => x.feet - y.feet || x.provokers.length - y.provokers.length || (x.kind === 'step' ? 0 : 1) - (y.kind === 'step' ? 0 : 1) || x.to.y - y.to.y || x.to.x - y.to.x);
  const seen = new Set<string>();
  return walks.filter((w) => !seen.has(key(w.to)) && !!seen.add(key(w.to)));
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
export function planCommands(b: Battle, u: Unit, pl: Plan, o: { avoid: boolean; full: boolean; power?: number; smite?: boolean }): Command[] {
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
      const walk = walkCommands(pl.approach, o.avoid);
      const power = o.power ?? 0;
      // Smite evil only with a weapon that can smite (the planner may have picked a bow, D-303).
      const smite = !!o.smite && b.canSmite(u, u.attacks[pl.weapon]);
      return [...walk, { t: 'attack', target: pl.target, weapon: pl.weapon, full: plansFullAttack(b, u, pl, o.full), ...(power > 0 ? { power } : {}), ...(smite ? { smite } : {}) }];
    }
    case 'cast': {
      const from = pl.approach?.to ?? u.pos;
      const defensive = o.avoid && standing(u, from, () => b.provokersHere(u)).length > 0;
      return [...walkCommands(pl.approach, o.avoid), { t: 'cast', spell: pl.spell, at: pl.at, ...(defensive ? { defensive: true } : {}) }];
    }
    case 'throw':
      return [{ t: 'throw', at: pl.at }];
    case 'door':
      return [{ t: 'door', at: pl.at }];
    case 'open':
      return [{ t: 'open', at: pl.at }];
    case 'smash':
      return [{ t: 'smash', at: pl.at, weapon: u.attacks.findIndex((a) => a.mode === 'melee') }];
    case 'standUp':
      return [{ t: 'standUp' }];
    case 'breakFree':
      return [{ t: 'breakFree' }];
    case 'rage':
      return [{ t: 'rage' }];
    case 'turn':
      return [{ t: 'turn' }];
    case 'sing':
      return [{ t: 'sing' }];
    case 'layOnHands':
      return [{ t: 'layOnHands', at: pl.at }];
  }
}

/** The walk before an attack or a spell, by the path the preview showed. */
function walkCommands(w: Approach | undefined, avoid: boolean): Command[] {
  if (!w) return [];
  return w.kind === 'step' ? [{ t: 'step', to: w.to }] : [{ t: 'move', to: w.to, avoid, path: w.path }];
}

/**
 * Settings > Confirm moves off (decision D-319): a tap on a square moves the hero there at once, with no preview
 * first. Only a move or a 5-foot step that provokes no attack of opportunity skips the preview; a move that provokes,
 * a withdraw, an attack, a spell and every other act still preview first and need a second tap.
 */
export function skipsPreview(pl: Plan, confirmMoves: boolean): boolean {
  if (confirmMoves) return false;
  if (pl.kind !== 'move' && pl.kind !== 'step') return false;
  return pl.provokers.length === 0;
}
