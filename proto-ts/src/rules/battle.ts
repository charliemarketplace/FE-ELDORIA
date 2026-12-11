import { rollDice } from './dice';
import { adjacent, distanceFeet, GridMap, key, lineOfSight, Pos, Reach, reachable } from './grid';
import { Rng } from './rng';
import { Attack, makeUnit, Side, Unit, UnitDef } from './units';

export interface Modifier {
  label: string;
  value: number;
}

export interface AttackResult {
  attacker: string;
  target: string;
  attack: string;
  natural: number;
  mods: Modifier[];
  total: number;
  targetAc: number;
  hit: boolean;
  /** Set when a hit was lost to concealment. */
  missChance?: { chance: number; roll: number };
  critThreat: boolean;
  critConfirmed: boolean;
  damageRolls: number[];
  damage: number;
  sneak?: number[];
  paralysis?: { save: number; dc: number; paralyzed: boolean; rounds: number; immune?: boolean };
  downed: boolean;
  text: string;
}

export interface LogEntry {
  round: number;
  text: string;
}

export type Outcome = 'haterades' | 'monsters' | null;

export type BattleEvent =
  | { kind: 'move'; unit: string; path: Pos[] }
  | { kind: 'attack'; result: AttackResult }
  | { kind: 'turn'; unit: string; round: number };

export class Battle {
  readonly units: Unit[];
  readonly rng: Rng;
  readonly log: LogEntry[] = [];
  readonly order: string[];
  round = 1;
  turnIndex = 0;
  moved = false;
  acted = false;
  /** UI hook: called after each move, attack roll and new turn. */
  onEvent: (e: BattleEvent) => void = () => {};

  constructor(readonly map: GridMap, setup: Array<{ def: UnitDef; pos: Pos }>, seed: number) {
    this.rng = new Rng(seed);
    this.units = setup.map((s) => makeUnit(s.def, s.pos));
    // SRD initiative: d20 + modifier, highest first; ties by modifier, then by roster order.
    const rolls = this.units.map((u, i) => ({ u, i, total: this.rng.d20() + u.init }));
    rolls.sort((a, b) => b.total - a.total || b.u.init - a.u.init || a.i - b.i);
    this.order = rolls.map((r) => r.u.id);
    this.say(`Initiative: ${rolls.map((r) => `${r.u.short} ${r.total}`).join(', ')}`);
    this.startTurn();
  }

  say(text: string): void {
    this.log.push({ round: this.round, text });
  }

  unit(id: string): Unit {
    const u = this.units.find((x) => x.id === id);
    if (!u) throw new Error(`no unit ${id}`);
    return u;
  }

  current(): Unit {
    return this.unit(this.order[this.turnIndex]);
  }

  living(side?: Side): Unit[] {
    return this.units.filter((u) => !u.down && (!side || u.side === side));
  }

  unitAt(p: Pos): Unit | undefined {
    return this.units.find((u) => !u.down && u.pos.x === p.x && u.pos.y === p.y);
  }

  outcome(): Outcome {
    if (!this.living('monsters').length) return 'haterades';
    if (!this.living('haterades').length) return 'monsters';
    return null;
  }

  /** Squares the unit can reach this turn (empty after it moved or acted). */
  moveOptions(u: Unit): Map<string, Reach> {
    if (this.moved || this.acted || u.down || u.paralyzedRounds > 0) return new Map([[key(u.pos), { cost: 0, path: [u.pos] }]]);
    return reachable(this.map, u.pos, Math.floor(u.speedFt / 5), (p) => {
      const o = this.unitAt(p);
      if (!o || o.id === u.id) return null;
      return o.side === u.side ? 'ally' : 'enemy';
    });
  }

  move(u: Unit, to: Pos): void {
    if (u.id !== this.current().id) throw new Error(`${u.short} cannot move: not its turn`);
    const r = this.moveOptions(u).get(key(to));
    if (!r) throw new Error(`${u.short} cannot reach ${key(to)}`);
    if (to.x !== u.pos.x || to.y !== u.pos.y) {
      u.pos = { ...to };
      this.moved = true;
      this.say(`${u.short} moves to ${key(to)} (${r.cost * 5} ft.)`);
      this.onEvent({ kind: 'move', unit: u.id, path: r.path });
    }
  }

  /** Can this attack reach the target from the attacker's square? */
  canAttack(u: Unit, target: Unit, a: Attack, from: Pos = u.pos): boolean {
    if (target.down || target.side === u.side) return false;
    if (a.mode === 'melee') return adjacent(from, target.pos);
    if (!a.rangeIncrement) return false;
    const maxIncrements = a.mode === 'thrown' ? 5 : 10;
    return distanceFeet(from, target.pos) <= a.rangeIncrement * maxIncrements && lineOfSight(this.map, from, target.pos);
  }

  /** Attacks for this turn: a full attack if the unit has not moved, else one attack. */
  routine(u: Unit, a: Attack): Attack[] {
    if (this.moved) return [a];
    if (u.fullAttack && a.mode === 'melee') return u.fullAttack;
    if (u.feats.includes('Rapid Shot') && a.mode === 'projectile') {
      const shot = { ...a, bonus: a.bonus - 2, name: `${a.name} (Rapid Shot)` };
      return [shot, shot];
    }
    return [a];
  }

  private threatens(u: Unit, target: Unit): boolean {
    return !u.down && u.paralyzedRounds === 0 && u.attacks.some((a) => a.mode === 'melee') && adjacent(u.pos, target.pos);
  }

  private flanked(attacker: Unit, target: Unit): boolean {
    const dx = attacker.pos.x - target.pos.x;
    const dy = attacker.pos.y - target.pos.y;
    return this.living(attacker.side).some(
      (ally) => ally.id !== attacker.id && this.threatens(ally, target) && ally.pos.x - target.pos.x === -dx && ally.pos.y - target.pos.y === -dy,
    );
  }

  /** Every bonus and penalty on one attack roll, by SRD name. */
  modifiers(u: Unit, target: Unit, a: Attack): Modifier[] {
    const mods: Modifier[] = [{ label: a.name, value: a.bonus }];
    const melee = a.mode === 'melee';
    const helpless = target.paralyzedRounds > 0;
    if (melee && this.flanked(u, target)) mods.push({ label: 'Flanking', value: 2 });
    if (melee && this.map.terrain(u.pos).high && !this.map.terrain(target.pos).high) mods.push({ label: 'Higher ground', value: 1 });
    if (melee && helpless) mods.push({ label: 'Helpless target', value: 4 });
    if (!melee) {
      const ft = distanceFeet(u.pos, target.pos);
      const increments = Math.floor((ft - 1) / (a.rangeIncrement ?? 1));
      if (increments > 0) mods.push({ label: 'Range', value: -2 * increments });
      if (u.feats.includes('Point Blank Shot') && ft <= 30) mods.push({ label: 'Point Blank Shot', value: 1 });
      const inMelee = this.living(u.side).some((ally) => this.threatens(ally, target));
      if (inMelee && !u.feats.includes('Precise Shot')) mods.push({ label: 'Into melee', value: -4 });
    }
    return mods;
  }

  targetAc(target: Unit): number {
    // SRD helpless: Dexterity counts as 0 (-5 modifier).
    return target.paralyzedRounds > 0 ? target.ac - target.dexMod - 5 : target.ac;
  }

  private sneakApplies(u: Unit, target: Unit, a: Attack): boolean {
    if (!u.sneakAttack || target.type === 'undead') return false; // SRD: undead have no vital spots
    if (a.mode !== 'melee' && distanceFeet(u.pos, target.pos) > 30) return false;
    return (a.mode === 'melee' && this.flanked(u, target)) || target.paralyzedRounds > 0;
  }

  /** Chance to hit and damage range for one attack, without rolling. */
  forecast(u: Unit, target: Unit, a: Attack): { bonus: number; ac: number; hitPct: number; min: number; max: number; mods: Modifier[]; concealment: number; attacks: number } {
    const steps = this.routine(u, a);
    const mods = this.modifiers(u, target, steps[0]);
    const bonus = mods.reduce((s, m) => s + m.value, 0);
    const ac = this.targetAc(target);
    const need = Math.min(20, Math.max(2, ac - bonus));
    const concealment = this.map.terrain(target.pos).concealment;
    const hitPct = Math.round(((21 - need) / 20) * (1 - concealment / 100) * 100);
    const pbs = a.mode !== 'melee' && u.feats.includes('Point Blank Shot') && distanceFeet(u.pos, target.pos) <= 30 ? 1 : 0;
    const flat = a.dmgMod + pbs;
    const sneak = this.sneakApplies(u, target, a) && u.sneakAttack ? u.sneakAttack : null;
    const min = Math.max(1, a.dice.count + flat + (sneak ? sneak.count : 0));
    const max = Math.max(1, a.dice.count * a.dice.sides + flat + (sneak ? sneak.count * sneak.sides : 0));
    return { bonus, ac, hitPct, min, max, mods, concealment, attacks: steps.length };
  }

  /** One attack roll and its damage. */
  resolve(u: Unit, target: Unit, a: Attack): AttackResult {
    const mods = this.modifiers(u, target, a);
    const bonus = mods.reduce((s, m) => s + m.value, 0);
    const ac = this.targetAc(target);
    const natural = this.rng.d20();
    const total = natural + bonus;
    let hit = natural === 20 || (natural !== 1 && total >= ac);
    const res: AttackResult = {
      attacker: u.id, target: target.id, attack: a.name, natural, mods, total, targetAc: ac, hit,
      critThreat: false, critConfirmed: false, damageRolls: [], damage: 0, downed: false, text: '',
    };
    const conceal = this.map.terrain(target.pos).concealment;
    if (hit && conceal > 0) {
      const roll = this.rng.d100();
      res.missChance = { chance: conceal, roll };
      if (roll <= conceal) hit = false;
    }
    res.hit = hit;
    if (hit) {
      // SRD: undead are not subject to critical hits.
      res.critThreat = natural >= a.crit.threat && target.type !== 'undead';
      if (res.critThreat) {
        const confirm = this.rng.d20();
        res.critConfirmed = confirm !== 1 && (confirm === 20 || confirm + bonus >= ac);
      }
      const times = res.critConfirmed ? a.crit.mult : 1;
      const pbs = a.mode !== 'melee' && u.feats.includes('Point Blank Shot') && distanceFeet(u.pos, target.pos) <= 30 ? 1 : 0;
      let dmg = 0;
      for (let i = 0; i < times; i++) {
        const r = rollDice(this.rng, a.dice, a.dmgMod + pbs);
        res.damageRolls.push(...r.rolls);
        dmg += r.total;
      }
      if (this.sneakApplies(u, target, a)) {
        const s = rollDice(this.rng, u.sneakAttack!);
        res.sneak = s.rolls;
        dmg += s.total;
      }
      res.damage = Math.max(1, dmg); // SRD: a hit always deals at least 1 damage
      target.hp -= res.damage;
      if (target.hp <= 0) {
        target.down = true;
        res.downed = true;
      } else if (a.paralysis) {
        if (target.race === a.paralysis.immuneRace) {
          res.paralysis = { save: 0, dc: a.paralysis.dc, paralyzed: false, rounds: 0, immune: true };
        } else {
          const save = this.rng.d20() + target.fort;
          const paralyzed = save < a.paralysis.dc;
          const rounds = paralyzed ? rollDice(this.rng, a.paralysis.duration).total : 0;
          if (paralyzed) target.paralyzedRounds = Math.max(target.paralyzedRounds, rounds);
          res.paralysis = { save, dc: a.paralysis.dc, paralyzed, rounds };
        }
      }
    }
    res.text = describe(u, target, res);
    this.say(res.text);
    this.onEvent({ kind: 'attack', result: res });
    return res;
  }

  /** Make the turn's attack (or full attack) with one weapon. */
  attack(u: Unit, target: Unit, a: Attack): AttackResult[] {
    if (u.id !== this.current().id) throw new Error(`${u.short} cannot attack: not its turn`);
    if (this.acted) throw new Error(`${u.short} already attacked`);
    if (!this.canAttack(u, target, a)) throw new Error(`${u.short} cannot reach ${target.short} with ${a.name}`);
    this.acted = true;
    const results: AttackResult[] = [];
    for (const step of this.routine(u, a)) {
      if (target.down) break;
      results.push(this.resolve(u, target, step));
    }
    return results;
  }

  private startTurn(): void {
    this.moved = false;
    this.acted = false;
    const u = this.current();
    this.say(`Round ${this.round}: ${u.short}'s turn`);
    this.onEvent({ kind: 'turn', unit: u.id, round: this.round });
    if (u.paralyzedRounds > 0) {
      this.say(`${u.short} is paralyzed (${u.paralyzedRounds} round${u.paralyzedRounds > 1 ? 's' : ''} left)`);
    }
  }

  endTurn(): void {
    const u = this.current();
    if (u.paralyzedRounds > 0) u.paralyzedRounds -= 1;
    if (this.outcome()) return;
    do {
      this.turnIndex += 1;
      if (this.turnIndex >= this.order.length) {
        this.turnIndex = 0;
        this.round += 1;
      }
    } while (this.current().down);
    this.startTurn();
  }

  /** Stable text of the whole state, for golden replays. */
  snapshot(): string {
    return JSON.stringify({
      round: this.round,
      turn: this.order[this.turnIndex],
      rng: this.rng.getState(),
      units: this.units.map((u) => [u.id, u.pos.x, u.pos.y, u.hp, u.paralyzedRounds, u.down]),
      log: this.log.length,
    });
  }
}

function describe(u: Unit, t: Unit, r: AttackResult): string {
  const mods = r.mods.map((m, i) => (i === 0 ? `${m.value >= 0 ? '+' : ''}${m.value}` : `${m.value >= 0 ? '+' : ''}${m.value} ${m.label.toLowerCase()}`)).join(' ');
  let s = `${u.short} ${r.attack} at ${t.short}: d20 ${r.natural} ${mods} = ${r.total} vs AC ${r.targetAc}`;
  if (r.missChance && r.missChance.roll <= r.missChance.chance) return `${s}, hit, but lost in undergrowth (d100 ${r.missChance.roll} ≤ ${r.missChance.chance}%)`;
  if (!r.hit) return `${s}, miss`;
  s += r.critConfirmed ? ', critical hit' : ', hit';
  s += `, ${r.damage} damage`;
  if (r.sneak) s += ` (incl. sneak attack ${r.sneak.join('+')})`;
  if (r.downed) s += `. ${t.short} is down`;
  if (r.paralysis?.immune) s += `. ${t.short} is immune to paralysis`;
  else if (r.paralysis) s += r.paralysis.paralyzed ? `. Fort ${r.paralysis.save} vs DC ${r.paralysis.dc}: paralyzed ${r.paralysis.rounds} rounds` : `. Fort ${r.paralysis.save} vs DC ${r.paralysis.dc}: resists paralysis`;
  return s;
}

/** FNV-1a 32-bit hash of a string, as 8 hex digits. */
export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
