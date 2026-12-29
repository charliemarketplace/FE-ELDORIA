import { Bonus, bonus, stack, total } from './bonus';
import { DiceExpr, rollDice } from './dice';
import {
  adjacent, distanceFeet, footprint, fromKey, GridMap, hasCover, inSpace, key, lineOfSight, neighbors, orthogonal, Pos, Reach, reachable, samePos,
  spaceDistance, spaceFits, spacesOverlap, spacesTouch, spreadSquares, walkPath, withinReach, flanks,
} from './grid';
import { Rng } from './rng';
import {
  aooLimit, Attack, casterLevelOf, drAgainst, isPotion, isReserve, POTIONS, ReserveId, reservePower, drText, favoredBonus, favoredKindsOf, hasMelee, immuneToCrits, isEvil, makeUnit, missileCount, reachOf, Side, SIZE_NAME, spaceOf, SpellId, SpellKnown,
  squaresOf, Unit, UnitDef,
} from './units';

// ---------------------------------------------------------------- commands

/** Every change to a battle is one of these. The list of commands plus the seed is the whole game. */
export type Command =
  /** path: a route the player picked (D-261); without it the game picks the route. */
  | { t: 'move'; to: Pos; avoid?: boolean; path?: Pos[] }
  | { t: 'step'; to: Pos }
  | { t: 'withdraw'; to: Pos; avoid?: boolean }
  /** smite: the paladin's smite evil on the first attack (D-298). */
  | { t: 'attack'; target: string; weapon: number; full: boolean; power?: number; smite?: boolean }
  | { t: 'cast'; spell: SpellId; at: Pos; defensive?: boolean }
  | { t: 'throw'; at: Pos }
  | { t: 'door'; at: Pos }
  /** Open a chest on the square or next to it (D-348). A move action. */
  | { t: 'open'; at: Pos }
  /** Leave the field during the free sweep (D-348): the battle is won with the closed chests left behind. */
  | { t: 'leave' }
  | { t: 'smash'; at: Pos; weapon: number }
  | { t: 'standUp' }
  | { t: 'breakFree' }
  /** Barbarian rage: a free action on the barbarian's own turn (D-297). */
  | { t: 'rage' }
  /** Turn undead: a standard action (D-298). */
  | { t: 'turn' }
  /** Paladin lay on hands on the creature in a square: u itself or an adjacent one (D-322). A standard action. */
  | { t: 'layOnHands'; at: Pos }
  /** Bard starts inspire courage (D-323). A standard action. */
  | { t: 'sing' }
  | { t: 'end' };

/** SRD action budget for one turn. */
export interface Budget {
  standard: boolean;
  move: boolean;
  /** Moved any distance with a move action or a withdraw: no 5-foot step this turn. */
  moved: boolean;
  /** Took the 5-foot step: no other movement this turn. */
  stepped: boolean;
  /** Made a full attack or another full-round action: only a 5-foot step is left. */
  fullRound: boolean;
}

export interface Field {
  grease?: { rounds: number; dc: number };
  fire?: { rounds: number };
  /** Entangle (D-296): grasping plants for `rounds` more rounds. */
  entangle?: { rounds: number; dc: number };
}

export interface AttackResult {
  attacker: string;
  target: string;
  attack: string;
  aoo: boolean;
  natural: number;
  mods: Bonus[];
  acMods: Bonus[];
  total: number;
  targetAc: number;
  hit: boolean;
  /** Set when a hit was lost to concealment. */
  missChance?: { chance: number; roll: number };
  /** Damage stopped by the target's damage reduction. */
  reduced?: number;
  critThreat: boolean;
  critConfirmed: boolean;
  damageRolls: number[];
  damage: number;
  sneak?: number[];
  paralysis?: { save: number; dc: number; paralyzed: boolean; rounds: number; immune?: boolean };
  /** Flat damage from class abilities on each damage roll (favored enemy, inspire courage), for the log. */
  extras?: { label: string; value: number }[];
  /** Extra dice from rune work (D-346): bane (+2d6 against its kind) and energy (+1d6), never multiplied on a crit. */
  runes?: { label: string; rolls: number[]; total: number }[];
  downed: boolean;
  text: string;
}

export interface LogEntry {
  round: number;
  text: string;
}

export type Outcome = 'haterades' | 'monsters' | null;

export type BattleEvent =
  | { kind: 'turn'; unit: string; round: number }
  | { kind: 'round'; round: number }
  | { kind: 'step'; unit: string; from: Pos; to: Pos }
  | { kind: 'attack'; result: AttackResult }
  | { kind: 'damage'; unit: string; amount: number; cause: string }
  | { kind: 'heal'; unit: string; amount: number }
  | { kind: 'status'; unit: string; text: string }
  | { kind: 'terrain'; at: Pos }
  | { kind: 'fields' }
  | { kind: 'spell'; unit: string; spell: SpellId; squares: Pos[]; lost: boolean }
  /** A creature changed size (Enlarge Person begins or ends, D-333): redraw it over its new space. */
  | { kind: 'size'; unit: string }
  /** A chest was opened (D-348): redraw it open. */
  | { kind: 'loot'; unit: string; spot: string }
  /** The last foe fell with chests still closed: the free sweep begins (D-348). */
  | { kind: 'sweep' }
  /** A hidden group woke (D-347): show its members. */
  | { kind: 'wake'; units: string[]; why: string };

/**
 * A chest on a battle map (D-348). The rules keep only where it is and what it holds; the game names the contents
 * (`text`, for the log). Opened chests are in Battle.opened.
 */
export interface LootSpot {
  id: string;
  pos: Pos;
  gold: number;
  items: Record<string, number>;
  /** "45 gp and a Potion of Cure Light Wounds" */
  text: string;
}

export interface Setup {
  def: UnitDef;
  pos: Pos;
  /** Hit points at the start, when lower than full (a creature carried over from an earlier fight). */
  hp?: number;
  /** A hidden group (D-347): the foe starts dormant in this pod. */
  pod?: string;
  /**
   * What the foe carries (D-354): once it is down, its body holds a loot bag on its square until a hero takes it. The
   * game names the contents (`text`, for the log). A foe with no purse leaves no body.
   */
  purse?: { gold: number; items?: Record<string, number>; text: string };
}

export interface Forecast {
  bonus: number;
  ac: number;
  need: number;
  hitPct: number;
  /** "needs 12+ (45%)" */
  odds: string;
  min: number;
  max: number;
  mods: Bonus[];
  acMods: Bonus[];
  concealment: number;
  attacks: number;
  critText: string;
  sneak: boolean;
  /** Foes whose attack of opportunity this attack provokes. */
  provokes: string[];
}

export const SPELLS: Record<SpellId, { name: string; rangeFt: number; area: string }> = {
  grease: { name: 'Grease', rangeFt: 30, area: '10-ft. square' },
  magicMissile: { name: 'Magic Missile', rangeFt: 130, area: 'one creature' },
  cureLightWounds: { name: 'Cure Light Wounds', rangeFt: 5, area: 'one creature touched' },
  cureModerateWounds: { name: 'Cure Moderate Wounds', rangeFt: 5, area: 'one creature touched' },
  bless: { name: 'Bless', rangeFt: 50, area: 'you and allies within 50 ft.' },
  // SRD: long range (400 ft. + 40 ft. a level) and a 40-ft.-radius spread; cut to a 20-ft. spread for these maps (D-296).
  entangle: { name: 'Entangle', rangeFt: 400, area: '20-ft.-radius spread' },
  // SRD: close range (25 ft. + 5 ft. per 2 caster levels; closeRange), one humanoid; casting time 1 round (D-333).
  enlargePerson: { name: 'Enlarge Person', rangeFt: 25, area: 'one humanoid ally' },
  // SRD long range (400 ft. + 40 ft. a level), cut to 400 ft. as Entangle. Ranged touch attack (D-338).
  acidArrow: { name: "Melf's Acid Arrow", rangeFt: 400, area: 'one creature, ranged touch' },
  // SRD long range, cut to 400 ft. (D-338).
  fireball: { name: 'Fireball', rangeFt: 400, area: '20-ft.-radius spread' },
  lightningBolt: { name: 'Lightning Bolt', rangeFt: 120, area: '120-ft. line' },
  cureSeriousWounds: { name: 'Cure Serious Wounds', rangeFt: 5, area: 'one creature touched' },
  // SRD medium range: 100 ft. + 10 ft. a level (mediumRange).
  searingLight: { name: 'Searing Light', rangeFt: 100, area: 'one creature, ray' },
  // Reserve feats (D-339): supernatural, no attack of opportunity.
  fieryBurst: { name: 'Fiery Burst', rangeFt: 30, area: '5-ft.-radius burst' },
  acidicSplatter: { name: 'Acidic Splatter', rangeFt: 30, area: 'one creature, ranged touch' },
  stormBolt: { name: 'Storm Bolt', rangeFt: 30, area: 'one creature' },
  touchOfHealing: { name: 'Touch of Healing', rangeFt: 5, area: 'one creature touched' },
  // Potions (D-344): drunk by the hero who carries them, on itself.
  potionCureLight: { name: 'Potion of Cure Light Wounds', rangeFt: 0, area: 'you' },
  potionCureModerate: { name: 'Potion of Cure Moderate Wounds', rangeFt: 0, area: 'you' },
  potionCureSerious: { name: 'Potion of Cure Serious Wounds', rangeFt: 0, area: 'you' },
  potionEnlarge: { name: 'Potion of Enlarge Person', rangeFt: 0, area: 'you' },
};

/** SRD medium range in feet: 100 ft. + 10 ft. a caster level. */
export const mediumRange = (cl: number): number => 100 + 10 * Math.max(1, cl);

/** SRD close range in feet: 25 ft. + 5 ft. per 2 caster levels. */
export const closeRange = (cl: number): number => 25 + 5 * Math.floor(Math.max(1, cl) / 2);

/** SRD Enlarge Person: rounds it lasts (1 minute, 10 rounds, per caster level). */
export const enlargeRounds = (cl: number): number => 10 * Math.max(1, cl);

/**
 * SRD weapon damage one size larger (the table under Enlarge Person and "Weapon size"): a Medium weapon's dice as a
 * Large weapon's. Dice the table does not list stay as they are.
 */
export const LARGER_DICE: Record<string, string> = {
  '1d2': '1d3', '1d3': '1d4', '1d4': '1d6', '1d6': '1d8', '1d8': '2d6', '1d10': '2d8', '1d12': '3d6', '2d4': '2d6', '2d6': '3d6', '2d8': '3d8', '2d10': '4d8',
};
export function largerDice(d: DiceExpr): DiceExpr {
  const to = LARGER_DICE[`${d.count}d${d.sides}`];
  if (!to) return d;
  const [count, sides] = to.split('d').map(Number);
  return { ...d, count, sides };
}

/** SRD cure spells: dice and the cap on the caster level bonus. */
export const CURES: Partial<Record<SpellId, { count: number; sides: number; cap: number }>> = {
  cureLightWounds: { count: 1, sides: 8, cap: 5 },
  cureModerateWounds: { count: 2, sides: 8, cap: 10 },
  cureSeriousWounds: { count: 3, sides: 8, cap: 15 },
  potionCureLight: { count: 1, sides: 8, cap: 5 },
  potionCureModerate: { count: 2, sides: 8, cap: 10 },
  potionCureSerious: { count: 3, sides: 8, cap: 15 },
};

/** SRD turn undead: rounds a turned undead flees. */
export const TURN_ROUNDS = 10;
/** SRD inspire courage: allies who hear the song (HR-MUSIC: within 60 ft.) keep the bonus 5 rounds after it stops. */
export const SONG_FEET = 60;
export const COURAGE_AFTER = 5;

/** SRD turning check: the highest Hit Dice affected is the cleric level plus this step for the check result. */
export const turningStep = (check: number): number => Math.max(-4, Math.min(4, Math.floor((check - 10) / 3)));

/** SRD barbarian rage: Str change to melee or thrown damage, with 1.5 x Str for a two-handed weapon. */
const strDamage = (mod: number, twoHanded: boolean): number => (twoHanded && mod > 0 ? Math.floor(mod * 1.5) : mod);

const FIRE_ROUNDS = 3;
const FIRE_SPREAD_DC = 15;
const ALCH_FIRE: Attack = { name: "Alchemist's fire", bonus: 0, dice: { count: 1, sides: 6, mod: 0 }, dmgMod: 0, crit: { threat: 20, mult: 2 }, mode: 'thrown', rangeIncrement: 10 };

/**
 * SRD initiative: d20 + initiative modifier, highest first. A tie goes to the higher modifier;
 * if that ties too, the tied creatures roll again (here: one extra d20 each, rolled up front).
 */
export function rollInitiative(units: Array<{ id: string; init: number }>, rng: { d20(): number }): Array<{ id: string; total: number }> {
  const rolls = units.map((u, i) => ({ id: u.id, init: u.init, i, total: rng.d20() + u.init, tie: rng.d20() }));
  rolls.sort((a, b) => b.total - a.total || b.init - a.init || b.tie - a.tie || a.i - b.i);
  return rolls.map(({ id, total }) => ({ id, total }));
}

const sgn = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export class Battle {
  readonly map: GridMap;
  readonly units: Unit[];
  readonly rng: Rng;
  readonly log: LogEntry[] = [];
  readonly order: string[];
  readonly history: Command[] = [];
  readonly fields = new Map<string, Field>();
  readonly objectHp = new Map<string, number>();
  round = 1;
  turnIndex = 0;
  budget: Budget = { standard: true, move: true, moved: false, stepped: false, fullRound: false };
  /** History length when the current turn began. Undo cannot go further back. */
  turnStart = 0;
  /** Foes that already took a movement attack of opportunity on the current creature this turn. */
  private moveAoo = new Set<string>();
  /** Where attacks and spells were made this round: the noise a hidden group may hear (D-347). */
  private noise: Pos[] = [];
  private replaying = false;
  /** UI hook: called for each step, attack roll, status change and new turn. */
  onEvent: (e: BattleEvent) => void = () => {};

  /** Chests opened and loot bags taken this battle, by LootSpot id (D-348, D-354). */
  opened = new Set<string>();
  /** What each foe carries, by unit id (D-354). */
  private purses = new Map<string, NonNullable<Setup['purse']>>();
  /** Where the heroes started: walking onto one of these squares during the free sweep leaves the field (D-354). */
  readonly exitSquares: Pos[] = [];
  /** The party left the field during the free sweep (D-348). */
  left = false;
  private sweepSaid = false;

  constructor(map: GridMap, readonly setup: Setup[], readonly seed: number, readonly loot: LootSpot[] = []) {
    this.map = map.clone();
    this.rng = new Rng(seed);
    this.units = setup.map((s) => {
      const u = makeUnit(s.def, s.pos);
      if (s.hp !== undefined) u.hp = Math.min(u.maxHp, s.hp);
      if (s.pod) Object.assign(u, { pod: s.pod, dormant: true });
      if (s.purse && (s.purse.gold > 0 || Object.values(s.purse.items ?? {}).some((n) => n > 0))) this.purses.set(u.id, s.purse);
      return u;
    });
    for (const u of this.units) if (u.side === 'haterades') this.exitSquares.push({ ...u.pos });
    this.placeBig();
    const rolls = rollInitiative(this.units, this.rng);
    this.order = rolls.map((r) => r.id);
    this.say(`Initiative: ${rolls.map((r) => `${this.unit(r.id).short} ${r.total}`).join(', ')}`);
    this.wakeCheck();
    while (this.current().dormant) this.turnIndex += 1;
    this.startTurn();
  }

  /** Rebuild a battle from its seed and command list. */
  static replay(map: GridMap, setup: Setup[], seed: number, commands: Command[], loot: LootSpot[] = []): Battle {
    const b = new Battle(map, setup, seed, loot);
    b.replaying = true;
    for (const c of commands) b.exec(c);
    b.replaying = false;
    return b;
  }

  /** Can the current creature take back its last command? */
  canUndo(): boolean {
    return this.history.length > this.turnStart;
  }

  /** The same battle without its last command. The dice come out the same when the command is repeated. */
  undo(): Battle {
    if (!this.canUndo()) throw new Error('nothing to undo this turn');
    return Battle.replay(this.mapSource(), this.setup, this.seed, this.history.slice(0, -1), this.loot);
  }

  /** The map as it was before the battle began (terrain changes live in the cells, not the rows). */
  mapSource(): GridMap {
    return new GridMap(this.map.name, this.map.rows);
  }

  private emit(e: BattleEvent): void {
    if (!this.replaying) this.onEvent(e);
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

  /** Foes u can see and fight. Dormant foes in hidden groups (D-347) are not among them until their pod wakes. */
  foesOf(u: Unit): Unit[] {
    return this.living(u.side === 'haterades' ? 'monsters' : 'haterades').filter((f) => !f.dormant);
  }

  /** The creature on square p that the heroes can see: a dormant foe (D-347) is not shown. For the battle screen. */
  seenAt(p: Pos): Unit | undefined {
    const u = this.unitAt(p);
    return u && !u.dormant ? u : undefined;
  }

  /** Living foes that still sleep in hidden groups (D-347). The battle is not won until they are down too. */
  hiddenFoes(): Unit[] {
    return this.living('monsters').filter((f) => f.dormant);
  }

  /** Squares within this many feet of a hero, in line of sight, wake a pod (D-347). */
  static readonly WAKE_SIGHT_FT = 60;

  /**
   * Wake each pod that (a) has a member in line of sight of a hero within WAKE_SIGHT_FT, or (b) has a member hurt or
   * down. With `listen`, also (c): each pod's best listener rolls d20 + Listen against the noise of the last round:
   * DC 0, +1 per 2 squares to the nearest noise, +10 when no line of sight (a wall or closed door between) (D-347).
   */
  private wakeCheck(listen = false): void {
    const pods = new Map<string, Unit[]>();
    for (const u of this.units) if (u.dormant && u.pod) pods.set(u.pod, [...(pods.get(u.pod) ?? []), u]);
    if (!pods.size) return;
    const heroes = this.living('haterades');
    for (const members of pods.values()) {
      let why = '';
      if (members.some((m) => m.down || m.hp < m.maxHp)) why = 'hurt';
      else if (members.some((m) => heroes.some((h) => this.distFt(m, h) <= Battle.WAKE_SIGHT_FT && this.losBetween(squaresOf(m), squaresOf(h))))) why = 'sight';
      else if (listen && this.noise.length) {
        const awake = members.filter((m) => !m.down && m.paralyzedRounds === 0);
        const best = awake.sort((x, y) => (y.listen ?? 0) - (x.listen ?? 0) || x.id.localeCompare(y.id))[0];
        if (best) {
          const near = [...this.noise].sort((p, q) => gap(best.pos, p) - gap(best.pos, q))[0];
          const dc = Math.floor(gap(best.pos, near) / 2) + (this.losBetween(squaresOf(best), [near]) ? 0 : 10);
          const roll = this.rng.d20();
          const res = roll + (best.listen ?? 0);
          this.say(`${best.short} Listen ${roll}${sgn(best.listen ?? 0)} = ${res} vs DC ${dc}: ${res >= dc ? 'hears the fight' : 'hears nothing'}`);
          if (res >= dc) why = 'noise';
        }
      }
      if (!why) continue;
      for (const m of members) m.dormant = false;
      const names = members.filter((m) => !m.down).map((m) => m.short);
      this.say(`${names.join(', ')} ${why === 'noise' ? 'hear the fight and wake' : why === 'hurt' ? 'wake, hurt' : 'see the heroes and wake'}`);
      this.emit({ kind: 'wake', units: members.map((m) => m.id), why });
    }
  }

  /** The living creature whose space holds square p (a Large creature fills 4 squares, a Huge one 9). */
  unitAt(p: Pos): Unit | undefined {
    return this.units.find((u) => !u.down && inSpace(u.pos, spaceOf(u), p));
  }

  /**
   * A Large or Huge creature whose set-up square leaves part of its space on a wall or another creature moves to the
   * nearest top-left square where all of its space fits (D-332). Maps and set-ups made for 1-square creatures keep
   * working. Medium and Small creatures never move.
   */
  private placeBig(): void {
    const placed: Unit[] = this.units.filter((u) => spaceOf(u) === 1);
    for (const u of this.units) {
      const n = spaceOf(u);
      if (n === 1) continue;
      const free = (p: Pos) => spaceFits(this.map, p, n) && !placed.some((o) => spacesOverlap(o.pos, spaceOf(o), p, n));
      if (!free(u.pos)) {
        const cands: Pos[] = [];
        for (let r = 0; r <= Math.max(this.map.width, this.map.height) && !cands.length; r++) {
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const p = { x: u.pos.x + dx, y: u.pos.y + dy };
            if (this.map.inBounds(p) && free(p)) cands.push(p);
          }
        }
        // Prefer a space that still holds the set-up square, then the nearest by SRD distance, then top-left first.
        cands.sort((a, b) => Number(inSpace(b, n, u.pos)) - Number(inSpace(a, n, u.pos)) || distanceFeet(a, u.pos) - distanceFeet(b, u.pos) || a.y - b.y || a.x - b.x);
        if (cands[0]) u.pos = { ...cands[0] };
      }
      placed.push(u);
    }
  }

  // ------------------------------------------------------------ size (D-332)

  /** SRD distance in feet between the nearest squares of two creatures; u stands on `from`. */
  distFt(u: Unit, t: Unit, from: Pos = u.pos): number {
    return spaceDistance(from, spaceOf(u), t.pos, spaceOf(t)) * 5;
  }

  /** Do the spaces of two creatures touch (next to each other)? u stands on `from`. */
  touching(u: Unit, t: Unit, from: Pos = u.pos): boolean {
    return spacesTouch(from, spaceOf(u), t.pos, spaceOf(t));
  }

  /** Line of effect between two groups of squares: any square of one to any square of the other. */
  private losBetween(a: Pos[], b: Pos[]): boolean {
    return a.some((p) => b.some((q) => lineOfSight(this.map, p, q, this.solid)));
  }

  /** The square of u's space (standing on `from`) that a spell, a throw or a shot at p starts from: the nearest one in line of effect. */
  originFor(u: Unit, p: Pos, from: Pos = u.pos): Pos {
    const n = spaceOf(u);
    if (n === 1) return from;
    const sq = footprint(from, n).sort((a, b) => spaceDistance(a, 1, p, 1) - spaceDistance(b, 1, p, 1) || a.y - b.y || a.x - b.x);
    return sq.find((q) => lineOfSight(this.map, q, p, this.solid)) ?? sq[0];
  }

  /** Is square p in u's natural reach from `from`, with nothing solid in the way (the corner of a wall, or a wall on the line)? */
  reachesSquare(u: Unit, from: Pos, p: Pos): boolean {
    const n = spaceOf(u), r = reachOf(u);
    if (n === 1 && r === 5) return adjacent(from, p) && !hasCover(this.map, from, p, this.solid, true);
    if (!this.map.inBounds(p) || !withinReach(from, n, r, p)) return false;
    const sq = footprint(from, n);
    const d = Math.min(...sq.map((s) => spaceDistance(s, 1, p, 1)));
    return sq.filter((s) => spaceDistance(s, 1, p, 1) <= Math.max(d, 2)).some((s) => (adjacent(s, p) ? !hasCover(this.map, s, p, this.solid, true) : lineOfSight(this.map, s, p, this.solid)));
  }

  /** Every square a space of n squares with reach r (feet) might reach: the space's box grown by the reach. */
  private reachBox(from: Pos, n: number, r: number): Pos[] {
    const R = Math.floor(r / 5);
    const out: Pos[] = [];
    for (let y = from.y - R; y < from.y + n + R; y++) for (let x = from.x - R; x < from.x + n + R; x++) {
      const p = { x, y };
      if (this.map.inBounds(p) && !inSpace(from, n, p)) out.push(p);
    }
    return out;
  }

  /** Does u threaten any square of a space of n squares whose top-left square is p? */
  threatensSpace(u: Unit, p: Pos, n = 1): boolean {
    return n === 1 ? this.threatensSquare(u, p) : footprint(p, n).some((q) => this.threatensSquare(u, q));
  }

  /** Can u hit creature t in melee from `from` (its reach; a creature next to it always)? */
  private meleeReach(u: Unit, t: Unit, from: Pos): boolean {
    const n = spaceOf(u), r = reachOf(u), tn = spaceOf(t);
    if (n === 1 && r === 5 && tn === 1) return adjacent(from, t.pos);
    if (spacesTouch(from, n, t.pos, tn)) return true;
    return footprint(t.pos, tn).some((q) => withinReach(from, n, r, q) && footprint(from, n).some((s) => lineOfSight(this.map, s, q, this.solid)));
  }

  /**
   * Are u (standing on `from`) and foe f in melee: u can reach f, or f's reach covers u's space (D-332)? For two
   * 1-square creatures with 5-foot reach: next to each other.
   */
  engaged(u: Unit, f: Unit, from: Pos = u.pos): boolean {
    const n = spaceOf(u), fn = spaceOf(f);
    if (n === 1 && fn === 1 && reachOf(u) === 5 && reachOf(f) === 5) return adjacent(from, f.pos);
    if (spacesTouch(from, n, f.pos, fn)) return true;
    if (hasMelee(u) && this.meleeReach(u, f, from)) return true;
    return hasMelee(f) && footprint(from, n).some((q) => withinReach(f.pos, fn, reachOf(f), q));
  }

  /** Does creature t's space have cover from an attacker whose space (n squares) is at `from`? The attacker uses its best square and target square. */
  private coverFrom(from: Pos, n: number, t: Unit, blocks: (p: Pos) => boolean, melee: boolean): boolean {
    const tn = spaceOf(t);
    if (n === 1 && tn === 1) return hasCover(this.map, from, t.pos, blocks, melee);
    const a = footprint(from, n), b = footprint(t.pos, tn);
    return a.every((s) => b.every((q) => hasCover(this.map, s, q, blocks, melee)));
  }

  /** Concealment of a creature: its square's, or for a big creature the clearest square of its space. */
  concealOf(t: Unit): number {
    if (spaceOf(t) === 1) return this.map.terrain(t.pos).concealment;
    return Math.min(...squaresOf(t).map((q) => this.map.terrain(q).concealment));
  }

  /** The spell effects under a creature: its square's, or for a big creature each effect found under any square of its space. */
  fieldUnder(u: Unit, at: Pos = u.pos): Field {
    const n = spaceOf(u);
    if (n === 1) return this.field(at);
    const out: Field = {};
    for (const q of footprint(at, n)) {
      const f = this.field(q);
      out.fire ??= f.fire;
      out.grease ??= f.grease;
      out.entangle ??= f.entangle;
    }
    return out;
  }

  /** Is any square of a space of n squares hampered (difficult terrain, grease, plants)? */
  private hamperedSpace(p: Pos, n: number): boolean {
    return n === 1 ? this.hampered(p) : footprint(p, n).some((q) => this.hampered(q));
  }

  /** Is any square of u's space at p taken by another living creature? */
  private takenFor(u: Unit, p: Pos): boolean {
    const n = spaceOf(u);
    if (n === 1) return !!this.unitAt(p);
    return footprint(p, n).some((q) => {
      const o = this.unitAt(q);
      return !!o && o.id !== u.id;
    });
  }

  /**
   * Who won, or null while the fight goes on. With loot still on the field when the last foe falls (closed chests or
   * loot bags on bodies), the free sweep (D-348, D-354) goes on until the party takes it all or a hero walks onto an
   * exit square. With nothing left to take, the last foe's fall ends the fight at once.
   */
  outcome(): Outcome {
    if (!this.living('haterades').length) return 'monsters';
    if (!this.living('monsters').length) return this.sweeping() ? null : 'haterades';
    return null;
  }

  /** The loot bag a downed foe's body holds (D-354), taken or not; none while the foe stands or carries nothing. */
  private bodyBag(u: Unit): LootSpot | null {
    const p = this.purses.get(u.id);
    if (!p || !u.down || u.side === 'haterades') return null;
    return { id: `body-${u.id}`, pos: u.pos, gold: p.gold, items: { ...(p.items ?? {}) }, text: p.text };
  }

  /** Loot bags on bodies, taken or not (D-354). */
  bodyLoot(): LootSpot[] {
    return this.units.map((u) => this.bodyBag(u)).filter((l): l is LootSpot => !!l);
  }

  /** The body behind a loot bag id ("body-<unit id>"), for the screen. */
  bagOwner(spotId: string): Unit | undefined {
    return spotId.startsWith('body-') ? this.units.find((u) => u.id === spotId.slice(5)) : undefined;
  }

  /** Does this foe carry loot (D-354)? A downed foe that does keeps its body on the field until it is looted. */
  carries(u: Unit): boolean {
    return this.purses.has(u.id) && !this.opened.has(`body-${u.id}`);
  }

  /** Chests not opened and loot bags not taken yet (D-348, D-354). */
  closedLoot(): LootSpot[] {
    return [...(this.loot ?? []), ...this.bodyLoot()].filter((l) => !this.opened.has(l.id));
  }

  /** Is p one of the squares where the heroes started (the way off the field in the free sweep, D-354)? */
  isExit(p: Pos): boolean {
    return this.exitSquares.some((e) => samePos(e, p));
  }

  /** The free sweep (D-348): every foe is down, the party is standing, loot is still on the field and nobody left. */
  sweeping(): boolean {
    return !this.left && !this.living('monsters').length && this.living('haterades').length > 0 && this.closedLoot().length > 0;
  }

  /** The closed chest on square p, if any. */
  lootAt(p: Pos): LootSpot | undefined {
    return this.closedLoot().find((l) => samePos(l.pos, p));
  }

  /** Can u open the chest on p now: on the square or next to it, with a move action left (D-348)? */
  canOpen(u: Unit, p: Pos): boolean {
    return !!this.lootAt(p) && (spacesTouch(u.pos, spaceOf(u), p, 1) || inSpace(u.pos, spaceOf(u), p)) && this.able(u) && (this.budget.move || this.budget.standard) && !this.budget.fullRound;
  }

  /** What the opened chests held: gold and items, for the result window (D-348). */
  lootTaken(): { gold: number; items: Record<string, number>; text: string[] } {
    const out = { gold: 0, items: {} as Record<string, number>, text: [] as string[] };
    for (const l of [...(this.loot ?? []), ...this.bodyLoot()]) {
      if (!this.opened.has(l.id)) continue;
      out.gold += l.gold;
      for (const [id, n] of Object.entries(l.items)) out.items[id] = (out.items[id] ?? 0) + n;
      out.text.push(l.text);
    }
    return out;
  }

  field(p: Pos): Field {
    return this.fields.get(key(p)) ?? {};
  }

  private setField(p: Pos, f: Field): void {
    if (!f.grease && !f.fire && !f.entangle) this.fields.delete(key(p));
    else this.fields.set(key(p), f);
  }

  // ------------------------------------------------------------ geometry

  /** Squares that block line of effect: walls and closed doors. */
  private solid = (p: Pos): boolean => this.map.blocksSight(p);

  /** Soft cover against ranged attacks: other creatures. */
  private softBlock(a: Pos, b: Pos, an = 1, bn = 1): (p: Pos) => boolean {
    return (p) => !inSpace(a, an, p) && !inSpace(b, bn, p) && !!this.unitAt(p);
  }

  /** Squares of movement to enter p, with grease (HR-GREASE) and Entangle's plants (HR-ENTANGLE). */
  enterCost(p: Pos): number {
    const t = this.map.terrain(p);
    if (!t.passable) return Infinity;
    const f = this.field(p);
    let c = t.cost;
    if (f.grease) c *= 2;
    if (f.entangle) c = Math.max(c, 2);
    return c;
  }

  /** Hampered squares (difficult terrain, grease, plants) stop a 5-foot step (SRD). */
  hampered(p: Pos): boolean {
    return this.enterCost(p) > 1;
  }

  /** Does u threaten square p? SRD: a creature with a melee weapon threatens the squares next to it. */
  threatensSquare(u: Unit, p: Pos): boolean {
    return !u.down && !u.dormant && u.paralyzedRounds === 0 && u.turnedRounds === 0 && hasMelee(u) && this.reachesSquare(u, u.pos, p);
  }

  /** Can u make an attack of opportunity now? Flat-footed creatures cannot, unless they have Combat Reflexes (SRD). */
  canAoo(u: Unit): boolean {
    return !u.down && (!u.flatFooted || u.feats.includes('Combat Reflexes')) && u.paralyzedRounds === 0 && u.aooUsed < aooLimit(u);
  }

  /** Foes of `mover` that would get an attack of opportunity if it left square p now. */
  provokersAt(mover: Unit, p: Pos): string[] {
    return this.order
      .map((id) => this.unit(id))
      .filter((e) => e.side !== mover.side && this.threatensSpace(e, p, spaceOf(mover)) && this.canAoo(e) && !this.moveAoo.has(`${e.id}>${mover.id}`))
      .map((e) => e.id);
  }

  /** Squares threatened by any living foe of `side`, for the map overlay. */
  threatened(side: Side): Map<string, string[]> {
    const out = new Map<string, string[]>();
    for (const e of this.living(side === 'haterades' ? 'monsters' : 'haterades')) {
      const n = spaceOf(e), r = reachOf(e);
      for (const p of n === 1 && r === 5 ? neighbors(e.pos) : this.reachBox(e.pos, n, r)) {
        if (!this.map.inBounds(p) || !this.threatensSquare(e, p)) continue;
        out.set(key(p), [...(out.get(key(p)) ?? []), e.id]);
      }
    }
    return out;
  }

  /**
   * Danger area: every square foe `u` could hit in melee on its next turn after one move action (the overlay when
   * the player taps a foe out of reach). Ranged attacks are left out. A prone foe stands up and attacks from its
   * square; a stuck one cannot move.
   */
  dangerFrom(u: Unit): Set<string> {
    const out = new Set<string>();
    if (u.down || u.paralyzedRounds > 0 || !hasMelee(u)) return out;
    const ends = u.stuck || u.prone || this.speedSquares(u) === 0
      ? [u.pos]
      : [...reachable(this.map, u.pos, this.speedSquares(u), this.moveRules(u)).values()].map((r) => r.path[r.path.length - 1]);
    const n = spaceOf(u), r = reachOf(u);
    for (const from of ends) {
      if (n === 1 && r === 5) {
        for (const p of neighbors(from)) if (this.map.inBounds(p) && this.map.passable(p) && !hasCover(this.map, from, p, this.solid, true)) out.add(key(p));
      } else for (const p of this.reachBox(from, n, r)) if (this.map.passable(p) && this.reachesSquare(u, from, p)) out.add(key(p));
    }
    return out;
  }

  /** avoid: keep the route that provokes the fewest attacks of opportunity; otherwise the shortest route (the player sees the warning and decides). */
  private moveRules(u: Unit, exemptStart = false, avoid = false) {
    const n = spaceOf(u);
    const one = (p: Pos) => {
      const o = this.unitAt(p);
      if (!o || o.id === u.id) return null;
      return o.side === u.side ? ('ally' as const) : ('enemy' as const);
    };
    return {
      prefer: avoid ? ('safe' as const) : ('short' as const),
      // A big creature (D-332): every square of its space counts; an enemy anywhere in it blocks.
      blocked: (p: Pos) => {
        if (n === 1) return one(p);
        let res: 'ally' | null = null;
        for (const q of footprint(p, n)) {
          const b = one(q);
          if (b === 'enemy') return b;
          if (b) res = b;
        }
        return res;
      },
      enterCost: (p: Pos) => {
        return n === 1 ? this.enterCost(p) : Math.max(...footprint(p, n).map((q) => (this.map.inBounds(q) ? this.enterCost(q) : Infinity)));
      },
      provokers: (p: Pos) => this.provokersAt(u, p),
      // Fire hurts. Routes that avoid it are kept first.
      hazard: (p: Pos) => (footprint(p, n).some((q) => this.map.inBounds(q) && this.field(q).fire) ? 1 : 0),
      exemptStart,
      size: n,
    };
  }

  /** Speed in squares for one move action. SRD entangled: half speed. */
  speedSquares(u: Unit): number {
    const sq = Math.floor(u.speedFt / 5);
    return u.entangled ? Math.floor(sq / 2) : sq;
  }

  // ------------------------------------------------------------ what the current creature can do

  private able(u: Unit): boolean {
    return u.id === this.current().id && !u.down && u.paralyzedRounds === 0 && !this.outcome();
  }

  /** A move action that moves is possible: the move action, or the standard action used as a move. */
  canMove(u: Unit): boolean {
    const b = this.budget;
    return this.able(u) && !u.stuck && !u.prone && !b.stepped && !b.fullRound && (b.move || b.standard) && this.speedSquares(u) > 0;
  }

  /** Squares one move action reaches (the start square included, at cost 0). */
  moveOptions(u: Unit, avoid = false): Map<string, Reach> {
    if (!this.canMove(u)) return new Map();
    return reachable(this.map, u.pos, this.speedSquares(u), this.moveRules(u, false, avoid));
  }

  /**
   * One move action along a route the player picked (D-261): it must start where the hero stands and fit one move.
   * Null when the route is not a legal move. The rules are the same as for the game's own routes.
   */
  pathReach(u: Unit, path: Pos[]): Reach | null {
    if (!this.canMove(u) || !path.length || !samePos(path[0], u.pos)) return null;
    return walkPath(this.map, path, this.speedSquares(u), this.moveRules(u));
  }

  /**
   * Squares that two move actions reach this turn (SRD double move), beyond the first move's range.
   * Each entry gives the square where the first move ends. The planner provokes as few attacks
   * of opportunity as it can over both moves when avoid is on, else the shortest route.
   */
  doubleMoveOptions(u: Unit, avoid = false): Map<string, { mid: Pos; first: Reach; second: Reach }> {
    const out = new Map<string, { mid: Pos; first: Reach; second: Reach }>();
    const b = this.budget;
    if (!this.canMove(u) || !b.move || !b.standard) return out;
    const single = this.moveOptions(u, avoid);
    const home = u.pos;
    const score = (a: Reach, c: Reach) => {
      const prov = new Set([...a.provokers, ...c.provokers]).size, haz = a.hazards + c.hazards, cost = a.cost + c.cost;
      return avoid ? prov * 10000 + haz * 100 + cost : cost * 10000 + prov * 100 + haz;
    };
    try {
      for (const first of single.values()) {
        if (first.cost === 0) continue;
        const mid = first.path[first.path.length - 1];
        u.pos = mid;
        for (const [k, second] of reachable(this.map, mid, this.speedSquares(u), this.moveRules(u, false, avoid))) {
          if (second.cost === 0 || single.has(k)) continue;
          const prev = out.get(k);
          if (!prev || score(first, second) < score(prev.first, prev.second)) out.set(k, { mid, first, second });
        }
      }
    } finally {
      u.pos = home;
    }
    return out;
  }

  canStep(u: Unit): boolean {
    const b = this.budget;
    return this.able(u) && !u.stuck && !u.prone && !b.moved && !b.stepped && u.speedFt > 5 && !this.hamperedSpace(u.pos, spaceOf(u));
  }

  /** SRD 5-foot step: one square, never into hampered terrain, never provokes. */
  stepOptions(u: Unit): Pos[] {
    if (!this.canStep(u)) return [];
    const n = spaceOf(u);
    return neighbors(u.pos).filter((p) => {
      if (!spaceFits(this.map, p, n) || this.takenFor(u, p) || this.hamperedSpace(p, n)) return false;
      const dx = p.x - u.pos.x, dy = p.y - u.pos.y;
      if (dx && dy && (!spaceFits(this.map, { x: u.pos.x + dx, y: u.pos.y }, n) || !spaceFits(this.map, { x: u.pos.x, y: u.pos.y + dy }, n))) return false;
      return true;
    });
  }

  canWithdraw(u: Unit): boolean {
    const b = this.budget;
    return this.able(u) && !u.stuck && !u.prone && b.standard && b.move && !b.moved && !b.stepped && !b.fullRound;
  }

  /** SRD withdraw: up to double speed; the start square provokes no attack of opportunity. */
  withdrawOptions(u: Unit, avoid = false): Map<string, Reach> {
    if (!this.canWithdraw(u)) return new Map();
    return reachable(this.map, u.pos, this.speedSquares(u) * 2, this.moveRules(u, true, avoid));
  }

  canFullAttack(u: Unit): boolean {
    const b = this.budget;
    return this.able(u) && b.standard && b.move && !b.moved && !b.fullRound && u.turnedRounds === 0;
  }

  /** A turned undead flees: it uses no standard action (D-298). */
  canStandard(u: Unit): boolean {
    return this.able(u) && this.budget.standard && !this.budget.fullRound && u.turnedRounds === 0;
  }

  /** SRD rage: a free action on the barbarian's own turn, once per battle, not while fatigued. */
  canRage(u: Unit): boolean {
    return this.able(u) && (u.rage?.uses ?? 0) > 0 && !u.raged && !u.fatigued && u.rageRounds === 0;
  }

  /** Can u smite evil with this attack? A use left and a melee weapon (SRD: one normal melee attack). */
  canSmite(u: Unit, a: Attack): boolean {
    return (u.smite?.uses ?? 0) > 0 && a.mode === 'melee';
  }

  /** Undead foes within 60 ft. and in line of effect of u, nearest first (SRD turn undead). */
  turnTargets(u: Unit): Unit[] {
    return this.foesOf(u)
      .filter((f) => f.type === 'undead' && this.distFt(u, f) <= 60 && this.losBetween(squaresOf(u), squaresOf(f)))
      .sort((x, y) => this.distFt(u, x) - this.distFt(u, y) || x.id.localeCompare(y.id));
  }

  /** Turn undead: a use left, the standard action, no rage, and an undead foe in range. */
  canTurn(u: Unit): boolean {
    return this.canStandard(u) && (u.turnUndead?.uses ?? 0) > 0 && u.rageRounds === 0 && this.turnTargets(u).length > 0;
  }

  /**
   * Creatures u can lay on hands on (SRD, D-322): u itself or an adjacent ally that is hurt and not undead, or an
   * adjacent undead foe (positive energy hurts it). Self first, then by distance and id.
   */
  layTargets(u: Unit): Unit[] {
    if (!u.layOnHands || u.layOnHands.uses <= 0) return [];
    const near = (t: Unit): boolean => t.id === u.id || this.touching(u, t);
    const allies = this.living(u.side).filter((t) => near(t) && t.type !== 'undead' && t.hp < t.maxHp);
    const undead = this.foesOf(u).filter((t) => near(t) && t.type === 'undead');
    return [...allies, ...undead].sort((x, y) => (x.id === u.id ? -1 : y.id === u.id ? 1 : 0) || x.id.localeCompare(y.id));
  }

  /** Lay on hands: hit points left in the pool, the standard action, and a creature to touch in that square. */
  canLayOnHands(u: Unit, at?: Pos): boolean {
    if (!this.canStandard(u)) return false;
    const ts = this.layTargets(u);
    // Any square of the creature's space picks it (D-332).
    const there = at && this.unitAt(at);
    return at ? !!there && ts.includes(there) : ts.length > 0;
  }

  /** Bardic music: a use left, the standard action, not singing already, not raging (SRD inspire courage, D-323). */
  canSing(u: Unit): boolean {
    return this.canStandard(u) && (u.music?.uses ?? 0) > 0 && !u.singing && u.rageRounds === 0;
  }

  /** Allies who hear u's song (HR-MUSIC: living allies within 60 ft., u itself included). */
  songTargets(u: Unit): Unit[] {
    return this.living(u.side).filter((t) => t.id === u.id || this.distFt(u, t) <= SONG_FEET);
  }

  /** Can this attack reach the target from a square? */
  canAttack(u: Unit, target: Unit, a: Attack, from: Pos = u.pos): boolean {
    if (target.down || target.side === u.side) return false;
    if (u.prone && a.mode !== 'melee' && !a.crossbow) return false; // SRD prone: no ranged attacks but a crossbow
    if (a.mode === 'melee') return this.meleeReach(u, target, from);
    if (!a.rangeIncrement) return false;
    const maxIncrements = a.mode === 'thrown' ? 5 : 10;
    return this.distFt(u, target, from) <= a.rangeIncrement * maxIncrements && this.losBetween(footprint(from, spaceOf(u)), squaresOf(target));
  }

  /** Attacks in one attack action, or in a full attack. */
  routine(u: Unit, a: Attack, full: boolean, power = 0): Attack[] {
    const pa = (x: Attack): Attack => (power > 0 ? { ...x, power } : x);
    if (!full) return [pa(a)];
    if (u.fullAttack && a.mode === 'melee') return u.fullAttack.map(pa);
    if (u.feats.includes('Rapid Shot') && a.mode === 'projectile') {
      const shot = { ...a, bonus: a.bonus - 2, name: `${a.name} (Rapid Shot)` };
      return [shot, shot];
    }
    return [pa(a)];
  }

  /** SRD Power Attack: the most points u can take off a melee attack roll (its base attack bonus). 0 without the feat. */
  powerAttackMax(u: Unit, a: Attack): number {
    return a.mode === 'melee' && u.feats.includes('Power Attack') ? Math.max(0, u.bab ?? 0) : 0;
  }

  /** The Power Attack points that give the most damage on average against this target (0 when none helps). */
  bestPower(u: Unit, target: Unit, a: Attack, full: boolean): number {
    let best = 0;
    let bestDmg = -1;
    for (let p = 0; p <= this.powerAttackMax(u, a); p++) {
      const f = this.forecast(u, target, a, full, p);
      const avg = (f.hitPct / 100) * ((f.min + f.max) / 2);
      if (avg > bestDmg + 1e-9) {
        best = p;
        bestDmg = avg;
      }
    }
    return best;
  }

  /** Flat damage added to each damage roll: the weapon's own, Point Blank Shot and Power Attack (doubled two-handed). */
  private flatDamage(u: Unit, target: Unit, a: Attack): number {
    const pbs = a.mode !== 'melee' && u.feats.includes('Point Blank Shot') && this.distFt(u, target) <= 30 ? 1 : 0;
    const power = a.mode === 'melee' ? (a.power ?? 0) * (a.twoHanded ? 2 : 1) : 0;
    return a.dmgMod + pbs + power + this.strChange(u, a) + (a.smite?.dmg ?? 0) + this.damageExtras(u, target).reduce((n, e) => n + e.value, 0);
  }

  /**
   * Flat damage from class abilities (D-323, D-324): favored enemy against a creature of that kind, and inspire courage
   * (morale) while u hears a song or for its 5 rounds after.
   */
  damageExtras(u: Unit, target: Unit): { label: string; value: number }[] {
    const out: { label: string; value: number }[] = [];
    const fav = favoredBonus(u, target);
    if (fav) out.push({ label: 'favored enemy', value: fav });
    if (u.courage) out.push({ label: 'inspire courage', value: u.courage });
    return out;
  }

  /**
   * Damage change from rage (+4 Str) or fatigue (-2 Str) on a melee or thrown weapon (D-297). A projectile adds no Str
   * here: the sheet does not say which bows add it.
   */
  private strChange(u: Unit, a: Attack): number {
    if (a.mode === 'projectile' || (!u.rageRounds && !u.fatigued && !u.enlarged)) return 0;
    const two = a.mode === 'melee' && !!a.twoHanded;
    // Rage +4 Str, fatigue -2 Str, Enlarge Person +2 Str (D-333).
    const now = u.strMod + (u.rageRounds ? 2 : 0) - (u.fatigued ? 1 : 0) + (u.enlarged ? 1 : 0);
    return strDamage(now, two) - strDamage(u.strMod, two);
  }

  /**
   * SRD casting defensively: no attacks of opportunity, but a Concentration check (DC 15 + spell level) or the spell
   * is lost. Combat Casting adds +4. Returns the check bonus, the DC and the chance to keep the spell.
   */
  defensiveCast(u: Unit, id: SpellId): { bonus: number; dc: number; pct: number; feat: boolean } {
    const s = this.spell(u, id);
    const feat = u.feats.includes('Combat Casting');
    const bonusV = (u.concentration ?? 0) + (feat ? 4 : 0);
    const dc = 15 + (s?.level ?? 1);
    const need = Math.min(21, Math.max(1, dc - bonusV));
    return { bonus: bonusV, dc, pct: (21 - need) * 5, feat };
  }

  /** True when a full attack gives more attacks than a single attack. */
  fullAttackHelps(u: Unit, a: Attack): boolean {
    return this.routine(u, a, true).length > 1;
  }

  /** Foes threatening u who could take an attack of opportunity on it now (ranged attack, spell, standing up). */
  provokersHere(u: Unit): string[] {
    return this.order
      .map((id) => this.unit(id))
      .filter((e) => e.side !== u.side && this.threatensSpace(e, u.pos, spaceOf(u)) && this.canAoo(e))
      .map((e) => e.id);
  }

  spell(u: Unit, id: SpellId): SpellKnown | undefined {
    const s = u.spells?.find((x) => x.id === id && x.uses > 0);
    if (s && isReserve(id) && !reservePower(u.spells, id).level) return undefined;
    return s;
  }

  /** Squares a spell would cover when aimed at p, or null when it cannot be cast there. */
  spellArea(u: Unit, id: SpellId, at: Pos): Pos[] | null {
    if (!this.map.inBounds(at)) return null;
    if (isPotion(id)) {
      // A potion (D-344) is drunk by the one who carries it: aim at any square of its own space.
      if (this.unitAt(at) !== u) return null;
      if (POTIONS[id].spell !== 'enlargePerson') return [at];
      // SRD Enlarge Person: a humanoid of Small or Medium size; the new 2 x 2 space must fit (D-333).
      if (u.type !== 'humanoid' || u.enlarged || spaceOf(u) !== 1) return null;
      const grow = this.growSpace(u);
      return grow ? footprint(grow, 2) : null;
    }
    const known = this.spell(u, id);
    const cl = known ? casterLevelOf(u.spells, known) : 1;
    const range = id === 'enlargePerson' ? closeRange(cl) : id === 'searingLight' ? mediumRange(cl) : SPELLS[id].rangeFt;
    const oneFoe = id === 'magicMissile' || id === 'acidArrow' || id === 'searingLight' || id === 'acidicSplatter' || id === 'stormBolt';
    if (oneFoe || CURES[id] || id === 'enlargePerson' || id === 'touchOfHealing') {
      // A spell aimed at a creature (D-332): any square of its space picks it, and range and line of effect count to
      // the creature (its nearest square), not to the square tapped. A cure reaches all 4 squares of an enlarged ally.
      const t = this.unitAt(at);
      if (!t || (t !== u && (this.distFt(u, t) > range || !this.losBetween(squaresOf(u), squaresOf(t))))) return null;
    } else {
      const src = this.originFor(u, at);
      if (distanceFeet(src, at) > range || !lineOfSight(this.map, src, at, this.solid)) return null;
    }
    if (oneFoe) {
      const t = this.unitAt(at);
      return t && t.side !== u.side ? [at] : null;
    }
    if (id === 'touchOfHealing') {
      // Touch of Healing (D-339): the caster or an ally next to it, below half its hit points (the cap of the feat).
      const t = this.unitAt(at);
      if (!t || t.side !== u.side || t.type === 'undead' || t.hp >= Math.floor(t.maxHp / 2)) return null;
      if (t !== u && (!this.touching(u, t) || this.coverFrom(u.pos, spaceOf(u), t, this.solid, true))) return null;
      return [at];
    }
    if (id === 'lightningBolt') {
      const line = this.boltLine(u, at);
      return line.length ? line : null;
    }
    if (CURES[id]) {
      // SRD touch: the caster or a creature next to it. An ally to heal, or an undead foe to hurt (D-295).
      const t = this.unitAt(at);
      if (!t || (t !== u && (!this.touching(u, t) || this.coverFrom(u.pos, spaceOf(u), t, this.solid, true)))) return null;
      return t.side === u.side || t.type === 'undead' ? [at] : null;
    }
    if (id === 'bless') {
      // SRD: a 50-ft. burst centred on the caster; it reaches the caster and every ally in line of effect.
      if (this.unitAt(at) !== u) return null; // any square of the caster's own space
      return [u.pos, ...this.living(u.side).filter((a) => a !== u && this.distFt(u, a) <= 50 && this.losBetween(squaresOf(u), squaresOf(a))).map((a) => a.pos)];
    }
    if (id === 'enlargePerson') {
      // SRD: one humanoid creature. Here an ally or the caster (it is a buff); the new space must fit (D-333).
      const t = this.unitAt(at);
      if (!t || t.side !== u.side || t.type !== 'humanoid' || t.enlarged || spaceOf(t) !== 1) return null;
      const grow = this.growSpace(t);
      return grow ? footprint(grow, 2) : null;
    }
    if (!this.map.passable(at)) return null;
    if (id === 'grease') {
      return [at, { x: at.x + 1, y: at.y }, { x: at.x, y: at.y + 1 }, { x: at.x + 1, y: at.y + 1 }].filter((p) => this.map.passable(p));
    }
    // Entangle, Fireball: a 20-ft.-radius spread from the corner of the chosen square. Fiery Burst: a 5-ft. burst.
    return spreadSquares(this.map, at, id === 'fieryBurst' ? 5 : 20).filter((p) => this.map.passable(p) && lineOfSight(this.map, at, p, this.solid));
  }

  /**
   * SRD Lightning Bolt: a 120-ft. line from the caster toward the aimed square. It stops at the first wall or closed
   * door. The squares are those the line's centre passes through (sampled every tenth of a square).
   */
  boltLine(u: Unit, at: Pos): Pos[] {
    const n = spaceOf(u);
    const cx = u.pos.x + n / 2, cy = u.pos.y + n / 2;
    const dx = at.x + 0.5 - cx, dy = at.y + 0.5 - cy;
    const len = Math.hypot(dx, dy);
    if (len < 0.5 || inSpace(u.pos, n, at)) return [];
    const out: Pos[] = [];
    for (let d = 0.1; d < 30; d += 0.1) {
      const p = { x: Math.floor(cx + (dx / len) * d), y: Math.floor(cy + (dy / len) * d) };
      if (inSpace(u.pos, n, p)) continue;
      if (!this.map.inBounds(p) || this.solid(p) || distanceFeet(this.originFor(u, p), p) > 120) break;
      if (!out.some((q) => samePos(q, p))) out.push(p);
    }
    return out;
  }

  canThrow(u: Unit, at: Pos): boolean {
    if ((u.alchemistsFire ?? 0) <= 0 || u.prone || !this.map.inBounds(at)) return false;
    const src = this.originFor(u, at);
    return distanceFeet(src, at) <= 50 && !inSpace(u.pos, spaceOf(u), at) && lineOfSight(this.map, src, at, this.solid);
  }

  /** Doors next to u that it could open or close. */
  doorAt(u: Unit, at: Pos): boolean {
    const t = this.map.terrain(at);
    if (!t.door || !spacesTouch(u.pos, spaceOf(u), at, 1)) return false;
    return t.door === 'closed' || !this.unitAt(at);
  }

  smashable(u: Unit, at: Pos): boolean {
    return this.map.inBounds(at) && !!this.map.terrain(at).object && spacesTouch(u.pos, spaceOf(u), at, 1) && hasMelee(u);
  }

  // ------------------------------------------------------------ the one entry point

  exec(c: Command): void {
    const u = this.current();
    if (c.t !== 'end' && !this.able(u)) throw new Error(`${u.short} cannot act now`);
    switch (c.t) {
      case 'move': {
        const picked = c.path ? this.pathReach(u, c.path) : null;
        if (c.path && (!picked || !samePos(picked.path[picked.path.length - 1], c.to))) throw new Error(`${u.short} cannot take that route to ${key(c.to)}`);
        const r = picked ?? this.moveOptions(u, c.avoid).get(key(c.to));
        if (!r || r.cost === 0) throw new Error(`${u.short} cannot reach ${key(c.to)}`);
        if (this.budget.move) this.budget.move = false;
        else this.budget.standard = false; // SRD double move: the standard action used as a move action
        this.budget.moved = true;
        this.say(`${u.short} moves ${r.cost * 5} ft.`);
        this.walk(u, r.path, false);
        break;
      }
      case 'step': {
        if (!this.stepOptions(u).some((p) => samePos(p, c.to))) throw new Error(`${u.short} cannot step to ${key(c.to)}`);
        this.budget.stepped = true;
        this.say(`${u.short} takes a 5-foot step`);
        this.walk(u, [u.pos, c.to], true);
        break;
      }
      case 'withdraw': {
        const r = this.withdrawOptions(u, c.avoid).get(key(c.to));
        if (!r || r.cost === 0) throw new Error(`${u.short} cannot withdraw to ${key(c.to)}`);
        Object.assign(this.budget, { standard: false, move: false, moved: true, fullRound: true });
        this.say(`${u.short} withdraws ${r.cost * 5} ft.`);
        this.walk(u, r.path, true, true);
        break;
      }
      case 'attack': {
        const target = this.unit(c.target);
        const a = u.attacks[c.weapon];
        if (!a || !this.canAttack(u, target, a)) throw new Error(`${u.short} cannot reach ${target.short}`);
        const power = c.power ?? 0;
        if (!Number.isInteger(power) || power < 0 || power > this.powerAttackMax(u, a)) throw new Error(`${u.short} cannot Power Attack for ${power}`);
        if (c.smite && !this.canSmite(u, a)) throw new Error(`${u.short} cannot smite evil with the ${a.name}`);
        if (c.full) {
          if (!this.canFullAttack(u)) throw new Error(`${u.short} cannot make a full attack now`);
          Object.assign(this.budget, { standard: false, move: false, fullRound: true });
        } else {
          if (!this.canStandard(u)) throw new Error(`${u.short} has no standard action left`);
          this.budget.standard = false;
        }
        if (a.mode !== 'melee') this.provoke(u, 'shooting in melee');
        if (u.paralyzedRounds > 0 && !u.down) this.say(`${u.short} is paralyzed and loses the ${c.full ? 'full attack' : 'attack'} with the ${a.name}`);
        if (u.down || u.paralyzedRounds > 0) break;
        if (power > 0) this.say(`${u.short} Power Attacks: -${power} to hit, +${power * (a.twoHanded ? 2 : 1)} damage`);
        if (c.smite) {
          // SRD: the smite is declared before the roll; against a foe that is not evil the use is spent for nothing.
          u.smite!.uses -= 1;
          this.say(isEvil(target)
            ? `${u.short} smites evil: ${sgn(u.smite!.cha)} to hit, +${u.smite!.level} damage`
            : `${u.short} tries to smite ${target.short}, but ${target.short} is not evil: the smite is spent with no effect`);
        }
        this.routine(u, a, c.full, power).forEach((step, i) => {
          if (target.down) return;
          this.resolve(u, target, c.smite && i === 0 ? this.smitten(u, target, step) : step);
        });
        break;
      }
      case 'rage':
        if (!this.canRage(u)) throw new Error(`${u.short} cannot rage now`);
        this.enterRage(u);
        break;
      case 'turn':
        if (!this.canTurn(u)) throw new Error(`${u.short} cannot turn undead now`);
        this.budget.standard = false;
        this.turnUndead(u);
        break;
      case 'layOnHands':
        if (!this.canLayOnHands(u, c.at)) throw new Error(`${u.short} cannot lay on hands there`);
        this.budget.standard = false;
        this.layOnHands(u, this.unitAt(c.at)!);
        break;
      case 'sing':
        if (!this.canSing(u)) throw new Error(`${u.short} cannot start a song now`);
        this.budget.standard = false;
        this.startSong(u);
        break;
      case 'cast':
        this.cast(u, c.spell, c.at, c.defensive ?? false);
        break;
      case 'throw':
        this.throwFlask(u, c.at);
        break;
      case 'door': {
        if (!this.doorAt(u, c.at)) throw new Error('no door to use there');
        this.useMoveAction(u);
        const open = this.map.terrain(c.at).door === 'closed';
        this.map.setTerrain(c.at, open ? 'doorOpen' : 'doorClosed');
        this.say(`${u.short} ${open ? 'opens' : 'closes'} the door`);
        this.emit({ kind: 'terrain', at: c.at });
        break;
      }
      case 'smash':
        this.smash(u, c.at, c.weapon);
        break;
      case 'open': {
        const spot = this.lootAt(c.at);
        if (!spot || !this.canOpen(u, c.at)) throw new Error('no chest to open there');
        this.useMoveAction(u);
        this.opened.add(spot.id);
        this.say(spot.id.startsWith('body-') ? `${u.short} takes the loot: ${spot.text}` : `${u.short} opens the chest: ${spot.text}`);
        this.emit({ kind: 'loot', unit: u.id, spot: spot.id });
        break;
      }
      case 'leave':
        if (!this.sweeping()) throw new Error('the party can leave only after the fight');
        this.left = true;
        this.say(`The party leaves the field with ${this.leftText()}`);
        break;
      case 'standUp': {
        if (!u.prone) throw new Error(`${u.short} is not prone`);
        this.useMoveAction(u);
        this.provoke(u, 'standing up');
        if (!u.down) {
          u.prone = false;
          this.say(`${u.short} stands up`);
          this.emit({ kind: 'status', unit: u.id, text: 'Stands up' });
        }
        break;
      }
      case 'breakFree': {
        if (!u.stuck) throw new Error(`${u.short} is not stuck`);
        if (!this.canFullAttack(u)) throw new Error(`${u.short} needs a full round to break loose`);
        Object.assign(this.budget, { standard: false, move: false, fullRound: true });
        // SRD Entangle: DC 20 Strength or Escape Artist.
        const c = this.escapeCheck(u, 20, 20);
        const ok = c.res >= c.dc;
        if (ok) {
          u.stuck = false;
          u.entangled = false;
        }
        this.say(`${u.short} ${c.label} check ${c.roll}${sgn(c.bonus)} = ${c.res} vs DC ${c.dc}: ${ok ? 'breaks loose' : 'still stuck'}`);
        this.emit({ kind: 'status', unit: u.id, text: ok ? 'Breaks loose' : 'Still stuck' });
        break;
      }
      case 'end':
        this.history.push(c);
        this.endTurn();
        return;
    }
    this.history.push(c);
    if (c.t === 'move' || c.t === 'step' || c.t === 'withdraw') this.afterWalk(u);
    // Hidden groups (D-347): an action makes noise for next round's Listen checks; a move or a hurt may wake a pod.
    if (c.t !== 'move' && c.t !== 'withdraw' && c.t !== 'step') this.noise.push({ ...u.pos });
    this.wakeCheck();
    this.sweepCheck();
  }

  /** Once, when the last foe falls with loot still on the field: the free sweep begins (D-348, D-354). */
  private sweepCheck(): void {
    if (this.sweepSaid || !this.sweeping()) return;
    this.sweepSaid = true;
    const one = this.closedLoot().length === 1;
    this.say(`The fight is won. ${this.leftText()} ${one ? 'is' : 'are'} still here. Take ${one ? 'it' : 'them'}, or walk onto an EXIT square to leave.`);
    this.emit({ kind: 'sweep' });
  }

  /** "2 chests and 1 loot bag" still to take. */
  private leftText(): string {
    const left = this.closedLoot();
    const bags = left.filter((l) => l.id.startsWith('body-')).length;
    const chests = left.length - bags;
    const parts = [...(chests ? [`${chests} chest${chests === 1 ? '' : 's'}`] : []), ...(bags ? [`${bags} loot bag${bags === 1 ? '' : 's'}`] : [])];
    return parts.join(' and ') || 'nothing';
  }

  /**
   * After a hero's move (D-354): a hero who ends on a loot bag picks it up with no action, and during the free sweep a
   * hero who ends a move on an exit square walks off the field, which ends the fight.
   */
  private afterWalk(u: Unit): void {
    if (u.side !== 'haterades' || u.down) return;
    for (const bag of this.closedLoot()) {
      if (!bag.id.startsWith('body-') || !inSpace(u.pos, spaceOf(u), bag.pos)) continue;
      this.opened.add(bag.id);
      this.say(`${u.short} takes the loot: ${bag.text}`);
      this.emit({ kind: 'loot', unit: u.id, spot: bag.id });
    }
    if (this.sweeping() && this.isExit(u.pos)) {
      const left = this.leftText();
      this.left = true;
      this.say(`${u.short} walks off the field. The party leaves ${left} behind`);
    }
  }

  private useMoveAction(u: Unit): void {
    if (this.budget.fullRound) throw new Error(`${u.short} has no move action left`);
    if (this.budget.move) this.budget.move = false;
    else if (this.budget.standard) this.budget.standard = false;
    else throw new Error(`${u.short} has no move action left`);
  }

  // ------------------------------------------------------------ movement

  /** Walk a path one square at a time: attacks of opportunity on leaving threatened squares, hazards on entering. */
  private walk(u: Unit, path: Pos[], noAoo: boolean, exemptStart = false): void {
    try {
      this.walkPath(u, path, noAoo, exemptStart);
    } finally {
      this.approach(u, path[0]);
    }
  }

  /**
   * SRD turn undead: a turned undead overcomes the turning when the one who turned it comes within 10 ft. of it.
   * Standing within 10 ft. does not break it; only coming closer does.
   */
  private approach(u: Unit, from: Pos): void {
    for (const f of this.units) {
      if (f.down || f.turnedRounds === 0 || f.turnedBy !== u.id) continue;
      const now = this.distFt(u, f);
      if (now <= 10 && now < this.distFt(u, f, from)) {
        f.turnedRounds = 0;
        f.turnedBy = undefined;
        f.cowering = false;
        this.say(`${u.short} comes within 10 ft. of ${f.short}: it is no longer turned`);
        this.emit({ kind: 'status', unit: f.id, text: 'No longer turned' });
      }
    }
  }

  private walkPath(u: Unit, path: Pos[], noAoo: boolean, exemptStart: boolean): void {
    let lastFree = 0;
    for (let i = 0; i + 1 < path.length; i++) {
      if (!noAoo && !(exemptStart && i === 0)) {
        for (const id of this.provokersAt(u, path[i])) {
          const e = this.unit(id);
          if (!this.canAoo(e) || !this.threatensSpace(e, u.pos, spaceOf(u))) continue;
          this.moveAoo.add(`${e.id}>${u.id}`);
          this.aoo(e, u);
          if (u.down) return;
          if (u.paralyzedRounds > 0) {
            this.settle(u, path[lastFree]);
            return;
          }
        }
      }
      const from = u.pos;
      u.pos = { ...path[i + 1] };
      this.emit({ kind: 'step', unit: u.id, from, to: u.pos });
      const shared = this.units.some((o) => o !== u && !o.down && spacesOverlap(o.pos, spaceOf(o), u.pos, spaceOf(u)));
      if (!shared) lastFree = i + 1;
      if (!this.enter(u)) {
        // Stopped on an ally's square (grease or plants): it ends in the last free square it passed (SRD: no shared squares).
        if (!u.down) this.settle(u, path[lastFree]);
        break;
      }
    }
    u.entangled = u.stuck && !!this.fieldUnder(u).entangle;
  }

  /**
   * A Strength check or an Escape Artist check, whichever has the better chance (SRD Entangle): one d20 roll.
   * Escape Artist is the hero's skill, or the Dex modifier untrained, -2 while entangled (-4 Dex).
   */
  private escapeCheck(u: Unit, strDc: number, escapeDc: number): { label: string; roll: number; bonus: number; res: number; dc: number } {
    const { str, esc } = this.escapeMods(u);
    const useEsc = esc - escapeDc > str - strDc;
    const roll = this.rng.d20();
    const bonusV = useEsc ? esc : str;
    return { label: useEsc ? 'Escape Artist' : 'Strength', roll, bonus: bonusV, res: roll + bonusV, dc: useEsc ? escapeDc : strDc };
  }

  /** Strength check and Escape Artist bonuses for getting out of Entangle's plants (Enlarge Person, rage, entangled). */
  escapeMods(u: Unit): { str: number; esc: number } {
    return {
      str: u.strMod + (u.enlarged ? 1 : 0) + (u.rageRounds ? 2 : 0),
      esc: (u.escapeArtist ?? u.dexMod) - (u.entangled ? 2 : 0) - (u.enlarged ? 1 : 0),
    };
  }

  /** A creature stopped on an ally's square moves back to the last free square it passed (SRD: no shared squares). */
  private settle(u: Unit, back: Pos): void {
    if (!this.units.some((o) => o !== u && !o.down && spacesOverlap(o.pos, spaceOf(o), u.pos, spaceOf(u)))) return;
    this.emit({ kind: 'step', unit: u.id, from: u.pos, to: { ...back } });
    u.pos = { ...back };
  }

  /** Effects of entering a square. Returns false when the creature must stop. */
  private enter(u: Unit): boolean {
    const f = this.fieldUnder(u);
    if (f.fire) {
      this.hurt(u, { count: 1, sides: 6, mod: 0 }, 'fire');
      if (u.down) return false;
    }
    if (f.grease && !this.save(u, 'ref', f.grease.dc, 'grease')) {
      u.prone = true;
      this.emit({ kind: 'status', unit: u.id, text: 'Falls prone' });
      return false;
    }
    if (f.entangle && !u.stuck && !this.grabbed(u, f.entangle.dc)) return false;
    return true;
  }

  /** SRD Entangle: Reflex save or the plants hold the creature (entangled, and stuck until it breaks free). */
  private grabbed(u: Unit, dc: number): boolean {
    if (this.save(u, 'ref', dc, 'entangle')) return true;
    u.entangled = true;
    u.stuck = true;
    this.emit({ kind: 'status', unit: u.id, text: 'Held by plants' });
    return false;
  }

  /**
   * Save changes from class magic (D-296, D-297): rage +2 Fort (+4 Con) and +2 morale on Will, fatigue -1 Reflex
   * (-2 Dex), Bless +1 and inspire courage (D-323) morale against fear. Morale bonuses do not stack: the best one
   * counts. 0 for other units.
   */
  private saveExtra(u: Unit, kind: 'ref' | 'fort' | 'will', fear: boolean): number {
    if (kind === 'fort') return u.rageRounds ? 2 : 0;
    // Enlarge Person: -2 Dex. SRD entangled: -4 Dex (D-337).
    if (kind === 'ref') return (u.fatigued ? -1 : 0) + (u.enlarged ? -1 : 0) + (u.entangled ? -2 : 0);
    return Math.max(u.rageRounds ? 2 : 0, fear && u.blessed ? 1 : 0, fear ? u.courage : 0);
  }

  private save(u: Unit, kind: 'ref' | 'fort' | 'will', dc: number, what: string, fear = false): boolean {
    const roll = this.rng.d20();
    const bonusV = u[kind] + this.saveExtra(u, kind, fear);
    const res = roll + bonusV;
    const ok = roll !== 1 && (roll === 20 || res >= dc);
    const name = { ref: 'Reflex', fort: 'Fortitude', will: 'Will' }[kind];
    this.say(`${u.short} ${name} save vs ${what}: ${roll}${sgn(bonusV)} = ${res} vs DC ${dc}, ${ok ? 'saved' : 'failed'}`);
    return ok;
  }

  private hurt(u: Unit, dice: DiceExpr, cause: string): number {
    return this.harm(u, Math.max(1, rollDice(this.rng, dice).total), cause);
  }

  /** Apply rolled damage (fire vulnerability included; damage reduction never applies here). */
  private harm(u: Unit, base: number, cause: string): number {
    // SRD vulnerability to fire: half again as much (+50%) fire damage.
    const vulnerable = !!u.vulnerableToFire && cause.startsWith('fire');
    const dmg = vulnerable ? Math.floor(base * 1.5) : base;
    u.hp -= dmg;
    this.say(`${u.short} takes ${dmg} ${cause} damage${vulnerable ? ` (${base} +50%, vulnerable to fire)` : ''}`);
    this.emit({ kind: 'damage', unit: u.id, amount: dmg, cause });
    if (u.hp <= 0) this.down(u);
    return dmg;
  }

  /** HR-DOWN: 0 hp or less is out of the battle. */
  private down(u: Unit): void {
    u.down = true;
    u.stuck = false;
    this.say(`${u.short} is down`);
    if (u.singing) this.stopSong(u, `${u.short} is down`);
  }

  // ------------------------------------------------------------ attacks

  private aoo(e: Unit, target: Unit): AttackResult | null {
    const a = e.attacks.find((x) => x.mode === 'melee');
    if (!a) return null;
    e.aooUsed += 1;
    return this.resolve(e, target, a, { aoo: true });
  }

  /** Provoke from every foe threatening u. Returns the damage u took. */
  private provoke(u: Unit, why: string): number {
    const hp = u.hp;
    const ids = this.provokersHere(u);
    if (ids.length) this.say(`${u.short} provokes attacks of opportunity by ${why}`);
    for (const id of ids) {
      if (u.down) break;
      this.aoo(this.unit(id), u);
    }
    return Math.max(0, hp - u.hp);
  }

  /** SRD flanking: an ally threatens the target from the far side (for big creatures, across opposite borders, D-332). */
  flanked(attacker: Unit, target: Unit, from: Pos = attacker.pos): boolean {
    const an = spaceOf(attacker), tn = spaceOf(target);
    return this.living(attacker.side).some(
      (ally) => ally.id !== attacker.id && this.threatensSpace(ally, target.pos, tn) && flanks(from, an, ally.pos, spaceOf(ally), target.pos, tn),
    );
  }

  private deniedDex(t: Unit): boolean {
    return t.flatFooted || t.paralyzedRounds > 0;
  }

  /** Hook list for attack-roll modifiers. Each returns typed bonuses; stacking picks what applies. */
  attackBonuses(u: Unit, target: Unit, a: Attack, from: Pos = u.pos): Bonus[] {
    const mods: Bonus[] = [bonus(a.name, a.bonus)];
    const melee = a.mode === 'melee';
    if (melee && a.power) mods.push(bonus('Power Attack', -a.power));
    if (melee && this.flanked(u, target, from)) mods.push(bonus('Flanking', 2, 'flanking'));
    if (melee && this.map.terrain(from).high && !this.map.terrain(target.pos).high) mods.push(bonus('Higher ground', 1));
    if (melee && target.paralyzedRounds > 0) mods.push(bonus('Helpless target', 4));
    if (melee && u.prone) mods.push(bonus('Prone', -4));
    if (u.entangled) mods.push(bonus('Entangled', -2));
    if (u.entangled && !melee) mods.push(bonus('Entangled (-4 Dex)', -2)); // SRD entangled: -4 Dex (D-337)
    // Class magic (D-296 to D-298). None of these is set on a unit that does not use them.
    if (a.smite) mods.push(bonus('Smite evil', a.smite.hit));
    if (u.blessed) mods.push(bonus('Bless', 1, 'morale'));
    if (u.courage) mods.push(bonus('Inspire courage', u.courage, 'morale'));
    if (melee && u.rageRounds) mods.push(bonus('Rage (+4 Str)', 2));
    if (u.fatigued) mods.push(bonus('Fatigued', -1));
    if (this.baneHits(a, target)) mods.push(bonus('Bane', 2));
    if (target.cowering && target.turnedRounds > 0) mods.push(bonus('Cowering target', 2));
    // Enlarge Person (D-333): Large (-1 size), +2 Str on melee, -2 Dex on ranged attacks.
    if (u.enlarged) mods.push(bonus('Large size', -1), melee ? bonus('Enlarged (+2 Str)', 1) : bonus('Enlarged (-2 Dex)', -1));
    if (!melee) {
      const ft = this.distFt(u, target, from);
      const increments = Math.floor((ft - 1) / (a.rangeIncrement ?? 1));
      if (increments > 0) mods.push(bonus('Range', -2 * increments));
      if (u.feats.includes('Point Blank Shot') && ft <= 30) mods.push(bonus('Point Blank Shot', 1));
      const inMelee = this.living(u.side).some((ally) => ally.id !== u.id && this.threatensSpace(ally, target.pos, spaceOf(target)));
      if (inMelee && !u.feats.includes('Precise Shot')) mods.push(bonus('Into melee', -4));
    }
    return mods;
  }

  /** Hook list for the target's Armor Class against one attack. */
  acBonuses(target: Unit, a: Attack, from: Pos, touch = false, fromSize = 1): Bonus[] {
    const melee = a.mode === 'melee';
    const helpless = target.paralyzedRounds > 0;
    const dex = Math.max(0, target.dexMod);
    let base: Bonus;
    if (helpless) base = bonus('Helpless (Dex 0)', (touch ? target.touchAc : target.ac) - target.dexMod - 5, 'armor');
    else if (target.flatFooted) base = bonus('Flat-footed', touch ? target.touchAc - dex : target.flatFootedAc, 'armor');
    else base = bonus(touch ? 'Touch AC' : 'AC', touch ? target.touchAc : target.ac, 'armor');
    const mods = [base];
    if (melee) {
      if (this.coverFrom(from, fromSize, target, this.solid, true)) mods.push(bonus('Cover', 4, 'cover', 'wall'));
    } else {
      if (this.coverFrom(from, fromSize, target, this.solid, false)) mods.push(bonus('Cover', 4, 'cover', 'wall'));
      if (this.coverFrom(from, fromSize, target, this.softBlock(from, target.pos, fromSize, spaceOf(target)), false)) mods.push(bonus('Soft cover', 4, 'cover', 'creatures'));
    }
    if (target.prone) mods.push(melee ? bonus('Prone', -4) : bonus('Prone', 4));
    if (target.entangled && !helpless) mods.push(bonus('Entangled', -2));
    if (target.rageRounds) mods.push(bonus('Rage', -2));
    if (target.fatigued && !helpless && !target.flatFooted) mods.push(bonus('Fatigued (-2 Dex)', -1));
    // Enlarge Person (D-333): Large (-1 size) and -2 Dex (lost with the Dex bonus when flat-footed or helpless).
    if (target.enlarged) {
      mods.push(bonus('Large size', -1));
      if (!helpless && (!target.flatFooted || target.dexMod <= 0)) mods.push(bonus('Enlarged (-2 Dex)', -1));
    }
    return mods;
  }

  /** SRD bane: the weapon is +2 better (attack and damage) and deals +2d6 against its chosen kind (D-346). */
  private baneHits(a: Attack, target: Unit): boolean {
    return !!a.rune?.bane && favoredKindsOf(target).includes(a.rune.bane);
  }

  /** Min and max of the rune dice against this target: bane 2d6 + 2, energy 1d6 (fire +50% on a fire-vulnerable foe). */
  private runeRange(a: Attack, target: Unit): { min: number; max: number } {
    let min = 0, max = 0;
    if (this.baneHits(a, target)) { min += 4; max += 14; }
    if (a.rune?.energy) {
      const v = a.rune.energy === 'fire' && target.vulnerableToFire ? 1.5 : 1;
      min += Math.floor(1 * v); max += Math.floor(6 * v);
    }
    return { min, max };
  }

  private sneakApplies(u: Unit, target: Unit, a: Attack, from: Pos = u.pos): boolean {
    if (!u.sneakAttack || immuneToCrits(target)) return false; // SRD: undead and elementals have no vital spots
    if (a.mode !== 'melee' && this.distFt(u, target, from) > 30) return false;
    return (a.mode === 'melee' && this.flanked(u, target, from)) || this.deniedDex(target);
  }

  /** Chance to hit and damage range for one attack, without rolling. */
  forecast(u: Unit, target: Unit, a: Attack, full: boolean, power = 0, smite = false): Forecast {
    const steps = this.routine(u, a, full, power);
    if (smite && this.canSmite(u, a)) steps[0] = this.smitten(u, target, steps[0]);
    const mods = stack(this.attackBonuses(u, target, steps[0]));
    const acMods = stack(this.acBonuses(target, steps[0], u.pos, false, spaceOf(u)));
    const bonusV = total(mods);
    const ac = total(acMods);
    const need = Math.min(20, Math.max(2, ac - bonusV));
    const concealment = this.concealOf(target);
    const pct = (21 - need) * 5;
    const hitPct = Math.round(pct * (1 - concealment / 100));
    const flat = this.flatDamage(u, target, steps[0]);
    const sneak = this.sneakApplies(u, target, a) ? u.sneakAttack! : null;
    const dr = drAgainst(target, a);
    const rr = this.runeRange(a, target);
    const min = Math.max(0, Math.max(1, a.dice.count + flat + (sneak ? sneak.count : 0)) - dr) + rr.min;
    const max = Math.max(0, Math.max(1, a.dice.count * a.dice.sides + flat + (sneak ? sneak.count * sneak.sides : 0)) - dr) + rr.max;
    const critText = immuneToCrits(target) ? `no crits (${target.type})` : `${a.crit.threat < 20 ? `${a.crit.threat}-20` : '20'}/x${a.crit.mult}`;
    return {
      bonus: bonusV, ac, need, hitPct, odds: `needs ${need}+ (${hitPct}%)`, min, max, mods, acMods, concealment,
      attacks: steps.length, critText, sneak: !!sneak, provokes: a.mode !== 'melee' ? this.provokersHere(u) : [],
    };
  }

  /** SRD smite evil: Cha bonus on the roll and paladin level on damage, against an evil foe only (D-298). */
  private smitten(u: Unit, target: Unit, a: Attack): Attack {
    if (!u.smite || !isEvil(target)) return a;
    return { ...a, name: `${a.name} (smite evil)`, smite: { hit: u.smite.cha, dmg: u.smite.level } };
  }

  /** One attack roll and its damage. */
  resolve(u: Unit, target: Unit, a: Attack, opts: { aoo?: boolean } = {}): AttackResult {
    const mods = stack(this.attackBonuses(u, target, a));
    const acMods = stack(this.acBonuses(target, a, u.pos, false, spaceOf(u)));
    const bonusV = total(mods);
    const ac = total(acMods);
    const natural = this.rng.d20();
    const totalV = natural + bonusV;
    let hit = natural === 20 || (natural !== 1 && totalV >= ac);
    const res: AttackResult = {
      attacker: u.id, target: target.id, attack: a.name, aoo: !!opts.aoo, natural, mods, acMods, total: totalV, targetAc: ac, hit,
      critThreat: false, critConfirmed: false, damageRolls: [], damage: 0, downed: false, text: '',
    };
    const conceal = this.concealOf(target);
    if (hit && conceal > 0) {
      const roll = this.rng.d100();
      res.missChance = { chance: conceal, roll };
      if (roll <= conceal) hit = false;
    }
    res.hit = hit;
    if (hit) {
      // SRD: undead and elementals are not subject to critical hits.
      res.critThreat = natural >= a.crit.threat && !immuneToCrits(target);
      if (res.critThreat) {
        const confirm = this.rng.d20();
        res.critConfirmed = confirm !== 1 && (confirm === 20 || confirm + bonusV >= ac);
      }
      const times = res.critConfirmed ? a.crit.mult : 1;
      let dmg = 0;
      for (let i = 0; i < times; i++) {
        const r = rollDice(this.rng, a.dice, this.flatDamage(u, target, a));
        res.damageRolls.push(...r.rolls);
        dmg += r.total;
      }
      if (this.sneakApplies(u, target, a)) {
        const s = rollDice(this.rng, u.sneakAttack!);
        res.sneak = s.rolls;
        dmg += s.total;
      }
      const runes: NonNullable<AttackResult['runes']> = [];
      if (this.baneHits(a, target)) {
        // SRD bane: +2 enhancement on damage and +2d6, not multiplied on a crit. It is weapon damage, so DR applies.
        const b = rollDice(this.rng, { count: 2, sides: 6, mod: 0 }, 2);
        runes.push({ label: 'bane', rolls: b.rolls, total: b.total });
        dmg += b.total;
      }
      const extras = this.damageExtras(u, target);
      if (extras.length) res.extras = extras;
      res.damage = Math.max(1, dmg); // SRD: a hit always deals at least 1 damage
      const dr = drAgainst(target, a);
      if (dr) {
        // SRD damage reduction: subtract from each weapon hit; it can bring the damage to 0. DR x/type lets that type through.
        res.reduced = Math.min(res.damage, dr);
        res.damage -= res.reduced;
      }
      if (a.rune?.energy) {
        // SRD flaming, frost, shock: +1d6 energy damage, not multiplied on a crit. Energy is not weapon damage, so DR does not stop it.
        const e = rollDice(this.rng, { count: 1, sides: 6, mod: 0 });
        const fire = a.rune.energy === 'fire';
        const v = fire && target.vulnerableToFire ? Math.floor(e.total * 1.5) : e.total;
        runes.push({ label: fire ? 'fire' : a.rune.energy, rolls: e.rolls, total: v });
        res.damage += v;
      }
      if (runes.length) res.runes = runes;
      target.hp -= res.damage;
      if (res.damage === 0) {
        // SRD: an effect that rides on damage does not happen when DR stops all of it.
      } else if (target.hp <= 0) {
        target.down = true;
        target.stuck = false;
        res.downed = true;
        if (target.singing) this.stopSong(target, `${target.short} is down`);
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
    this.emit({ kind: 'attack', result: res });
    // SRD Cleave: once per round, an extra melee attack on another adjacent foe after dropping one.
    if (res.downed && a.mode === 'melee' && u.feats.includes('Cleave') && !this.cleavedBy(u)) {
      const next = this.foesOf(u).filter((f) => this.meleeReach(u, f, u.pos)).sort((x, y) => x.hp - y.hp || x.id.localeCompare(y.id))[0];
      if (next) {
        this.markCleave(u);
        this.say(`${u.short} cleaves into ${next.short}`);
        this.resolve(u, next, { ...a, smite: undefined, name: `${a.name.replace(' (smite evil)', '')} (Cleave)` }, opts);
      }
    }
    return res;
  }

  private cleaveUsed = new Set<string>();
  private cleavedBy(u: Unit): boolean {
    return this.cleaveUsed.has(u.id);
  }
  private markCleave(u: Unit): void {
    this.cleaveUsed.add(u.id);
  }

  // ------------------------------------------------------------ spells, flasks, objects

  private cast(u: Unit, id: SpellId, at: Pos, defensive = false): void {
    const s = this.spell(u, id);
    if (!s) throw new Error(`${u.short} cannot cast ${SPELLS[id].name}`);
    if (isReserve(id)) {
      this.useReserve(u, id, at);
      return;
    }
    if (isPotion(id)) {
      this.drink(u, s, at);
      return;
    }
    if (u.rageRounds) throw new Error(`${u.short} cannot cast in a rage`);
    const area = this.spellArea(u, id, at);
    if (!area) throw new Error(`${SPELLS[id].name} cannot reach ${key(at)}`);
    if (id === 'enlargePerson') {
      // HR-ENLARGE: casting time 1 round is a full-round action here, and the spell takes effect at once (D-333).
      if (!this.canFullAttack(u)) throw new Error(`${u.short} needs a full round to cast ${SPELLS[id].name}`);
      Object.assign(this.budget, { standard: false, move: false, fullRound: true });
    } else {
      if (!this.canStandard(u)) throw new Error(`${u.short} has no standard action left`);
      this.budget.standard = false;
    }
    // SRD bardic music: a bard cannot cast spells or use scrolls while singing. Here casting ends the song (D-323).
    if (u.singing) this.stopSong(u, `${u.short} stops singing to cast`);
    s.uses -= 1;
    const name = SPELLS[id].name + (s.scroll ? ' (scroll)' : '');
    this.say(`${u.short} casts ${name}`);
    if (u.entangled) {
      // SRD entangled: "must make a Concentration check (DC 15 + the spell's level) or lose the spell" (D-337).
      const roll = this.rng.d20();
      const conc = u.concentration ?? 0;
      const dc = 15 + s.level;
      const ok = roll + conc >= dc;
      this.say(`${u.short} casts while entangled: Concentration ${roll}${sgn(conc)} = ${roll + conc} vs DC ${dc}: ${ok ? 'keeps the spell' : 'the spell is lost'}`);
      if (!ok) {
        this.emit({ kind: 'spell', unit: u.id, spell: id, squares: [], lost: true });
        return;
      }
    }
    if (defensive && this.provokersHere(u).length) {
      // SRD casting defensively: no attacks of opportunity; fail the Concentration check and the spell is lost.
      const d = this.defensiveCast(u, id);
      const roll = this.rng.d20();
      const ok = roll + d.bonus >= d.dc;
      this.say(`${u.short} casts defensively: Concentration ${roll}${sgn(d.bonus)}${d.feat ? ' (Combat Casting +4)' : ''} = ${roll + d.bonus} vs DC ${d.dc}: ${ok ? 'keeps the spell' : 'the spell is lost'}`);
      if (!ok) {
        this.emit({ kind: 'spell', unit: u.id, spell: id, squares: [], lost: true });
        return;
      }
    }
    // SRD: casting provokes. Damage taken while casting forces a Concentration check (DC 10 + damage + spell level).
    const dmg = defensive ? 0 : this.provoke(u, 'casting');
    if (u.down) return;
    if (dmg > 0) {
      const roll = this.rng.d20();
      const conc = u.concentration ?? 0;
      const dc = 10 + dmg + s.level;
      const ok = roll + conc >= dc;
      this.say(`${u.short} Concentration ${roll}${sgn(conc)} = ${roll + conc} vs DC ${dc}: ${ok ? 'keeps the spell' : 'the spell is lost'}`);
      if (!ok) {
        this.emit({ kind: 'spell', unit: u.id, spell: id, squares: [], lost: true });
        return;
      }
    }
    if (id === 'magicMissile') {
      const t = this.unitAt(at);
      if (!t) return;
      this.emit({ kind: 'spell', unit: u.id, spell: id, squares: [at], lost: false });
      // SRD: 1 missile, +1 per two caster levels above 1st (at most 5), 1d4+1 force each, never miss (D-343).
      const n = missileCount(casterLevelOf(u.spells, s));
      for (let i = 0; i < n && !t.down; i++) this.hurt(t, { count: 1, sides: 4, mod: 1 }, 'force (Magic Missile)');
      return;
    }
    if (CURES[id]) {
      this.cure(u, s, at);
      return;
    }
    if (id === 'bless') {
      this.emit({ kind: 'spell', unit: u.id, spell: id, squares: area, lost: false });
      for (const p of area) {
        const t = this.unitAt(p);
        if (!t || t.blessed) continue;
        t.blessed = true;
        this.emit({ kind: 'status', unit: t.id, text: 'Blessed' });
      }
      this.say(`Blessed: ${[...new Set(area.map((p) => this.unitAt(p)?.short).filter(Boolean))].join(', ')} (+1 morale on attack rolls and on saves against fear)`);
      return;
    }
    if (id === 'enlargePerson') {
      this.enlarge(u, s, this.unitAt(at)!);
      return;
    }
    const cl = casterLevelOf(u.spells, s);
    if (id === 'acidArrow' || id === 'searingLight') {
      const t = this.unitAt(at);
      if (!t) return;
      this.emit({ kind: 'spell', unit: u.id, spell: id, squares: [at], lost: false });
      if (!this.rangedTouch(u, t, SPELLS[id].name)) return;
      if (id === 'acidArrow') {
        // SRD: 2d4 acid now, and 2d4 more in each of 1 round per three caster levels (at most 6) after.
        this.hurt(t, { count: 2, sides: 4, mod: 0 }, "acid (Melf's Acid Arrow)");
        const more = Math.min(6, Math.floor(cl / 3));
        if (!t.down && more > t.acidRounds) t.acidRounds = more;
      } else {
        // SRD: 1d8 per two caster levels (max 5d8); undead 1d6 per caster level (max 10d6). The game has no constructs.
        const dice = t.type === 'undead' ? { count: Math.min(10, cl), sides: 6, mod: 0 }
          : { count: Math.max(1, Math.min(5, Math.floor(cl / 2))), sides: 8, mod: 0 };
        this.hurt(t, dice, 'light (Searing Light)');
      }
      return;
    }
    if (id === 'fireball' || id === 'lightningBolt') {
      // SRD: 1d6 per caster level (max 10d6) to every creature in the area, Reflex half. It sets fire to combustibles.
      this.emit({ kind: 'spell', unit: u.id, spell: id, squares: area, lost: false });
      const dice = { count: Math.min(10, cl), sides: 6, mod: 0 };
      const kind = id === 'fireball' ? 'fire' : 'electricity';
      for (const t of this.unitsIn(area, id === 'lightningBolt' ? u : undefined)) this.blast(t, dice, s.dc, `${kind} (${SPELLS[id].name})`, SPELLS[id].name);
      for (const p of area) this.ignite(p);
      this.emit({ kind: 'fields' });
      return;
    }
    for (const p of area) {
      const f = { ...this.field(p) };
      if (id === 'grease') f.grease = { rounds: 3, dc: s.dc }; // 1 round per caster level
      else f.entangle = { rounds: 10 * cl, dc: s.dc }; // 1 minute per caster level
      this.setField(p, f);
    }
    this.emit({ kind: 'spell', unit: u.id, spell: id, squares: area, lost: false });
    this.emit({ kind: 'fields' });
    // Creatures in the area when the spell is cast save at once (a big creature once).
    const caught = new Set<Unit>();
    for (const p of area) {
      const t = this.unitAt(p);
      if (!t || caught.has(t)) continue;
      caught.add(t);
      if (id === 'grease') {
        if (!this.save(t, 'ref', s.dc, 'grease')) {
          t.prone = true;
          this.emit({ kind: 'status', unit: t.id, text: 'Falls prone' });
        }
      } else if (!t.stuck) this.grabbed(t, s.dc);
    }
  }

  /** Living creatures with any square in the area, once each, in turn order (not `skip`). */
  private unitsIn(area: Pos[], skip?: Unit): Unit[] {
    return this.order.map((id) => this.unit(id))
      .filter((t) => !t.down && t !== skip && area.some((p) => inSpace(t.pos, spaceOf(t), p)));
  }

  /**
   * SRD ray or ranged touch spell: d20 + base attack + Dex vs touch AC, with the ranged attack changes (into melee,
   * Point Blank Shot). No range penalty: the spell's range is its own.
   */
  private rangedTouch(u: Unit, t: Unit, name: string): boolean {
    const att: Attack = { name: `${name} (ranged touch)`, bonus: (u.bab ?? 0) + u.dexMod, dice: { count: 0, sides: 1, mod: 0 }, dmgMod: 0, crit: { threat: 21, mult: 1 }, mode: 'projectile', rangeIncrement: 1000 };
    const mods = stack(this.attackBonuses(u, t, att));
    const acMods = stack(this.acBonuses(t, att, u.pos, true, spaceOf(u)));
    const nat = this.rng.d20();
    const hit = nat === 20 || (nat !== 1 && nat + total(mods) >= total(acMods));
    this.say(`${u.short} aims ${name} at ${t.short}: d20 ${nat} ${sgn(total(mods))} = ${nat + total(mods)} vs touch AC ${total(acMods)}, ${hit ? 'hit' : 'miss'}`);
    if (!hit) this.emit({ kind: 'status', unit: t.id, text: 'Missed' });
    return hit;
  }

  /** Energy damage with a Reflex save for half (Fireball, Lightning Bolt, Fiery Burst, Storm Bolt). SRD evasion: none on a save. */
  private blast(t: Unit, dice: DiceExpr, dc: number, cause: string, what: string): void {
    const r = rollDice(this.rng, dice);
    const saved = this.save(t, 'ref', dc, what);
    if (saved && t.evasion) {
      this.say(`${t.short} takes no damage (evasion)`);
      this.emit({ kind: 'status', unit: t.id, text: 'Evasion' });
      return;
    }
    this.harm(t, Math.max(1, saved ? Math.floor(r.total / 2) : r.total), cause);
  }

  /**
   * Reserve feats (D-339): a supernatural ability, a standard action that provokes no attack of opportunity and needs
   * no Concentration check. Its power is the level of the caster's highest unspent spell of the feat's kind, and the
   * spell stays unspent.
   */
  private useReserve(u: Unit, id: ReserveId, at: Pos): void {
    const area = this.spellArea(u, id, at);
    if (!area) throw new Error(`${SPELLS[id].name} cannot reach ${key(at)}`);
    if (!this.canStandard(u)) throw new Error(`${u.short} has no standard action left`);
    this.budget.standard = false;
    const { level, dc } = reservePower(u.spells, id);
    const name = SPELLS[id].name;
    this.say(`${u.short} uses ${name} (from a level ${level} spell held ready)`);
    this.emit({ kind: 'spell', unit: u.id, spell: id, squares: area, lost: false });
    const t = this.unitAt(at);
    if (id === 'touchOfHealing') {
      if (!t) return;
      const gain = Math.max(0, Math.min(level, Math.floor(t.maxHp / 2) - t.hp));
      t.hp += gain;
      this.say(`${t.short} heals ${gain} (${name}: ${level} for a level ${level} spell, not above half hit points) to ${t.hp}/${t.maxHp}`);
      this.emit({ kind: 'heal', unit: t.id, amount: gain });
      return;
    }
    const dice = { count: level, sides: 6, mod: 0 };
    if (id === 'fieryBurst') {
      for (const x of this.unitsIn(area)) this.blast(x, dice, dc, `fire (${name})`, name);
      return;
    }
    if (!t) return;
    if (id === 'stormBolt') this.blast(t, dice, dc, `electricity (${name})`, name);
    else if (this.rangedTouch(u, t, name)) this.hurt(t, dice, `acid (${name})`);
  }

  /**
   * SRD Cure Light, Moderate and Serious Wounds (D-295): a living creature heals the dice + caster level (capped). An
   * undead foe takes that much positive energy damage instead: a melee touch attack, then a Will save for half.
   */
  private cure(u: Unit, s: SpellKnown, at: Pos): void {
    const c = CURES[s.id]!;
    const t = this.unitAt(at);
    if (!t) return;
    const name = SPELLS[s.id].name;
    this.emit({ kind: 'spell', unit: u.id, spell: s.id, squares: [at], lost: false });
    const dice = { count: c.count, sides: c.sides, mod: Math.min(c.cap, casterLevelOf(u.spells, s)) };
    if (t.type !== 'undead') {
      const r = rollDice(this.rng, dice);
      const gain = Math.max(0, Math.min(r.total, t.maxHp - t.hp));
      t.hp += gain;
      this.say(`${t.short} heals ${gain} (${name}: ${r.rolls.join('+')}${sgn(dice.mod)} = ${r.total}) to ${t.hp}/${t.maxHp}`);
      this.emit({ kind: 'heal', unit: t.id, amount: gain });
      return;
    }
    // SRD: a touch spell on an unwilling target needs a melee touch attack (base attack + Str).
    const touch: Attack = { name: `${name} (touch)`, bonus: (u.bab ?? 0) + u.strMod, dice: { count: 0, sides: 1, mod: 0 }, dmgMod: 0, crit: { threat: 21, mult: 1 }, mode: 'melee' };
    const mods = stack(this.attackBonuses(u, t, touch));
    const acMods = stack(this.acBonuses(t, touch, u.pos, true, spaceOf(u)));
    const nat = this.rng.d20();
    const hit = nat === 20 || (nat !== 1 && nat + total(mods) >= total(acMods));
    this.say(`${u.short} touches ${t.short} with ${name}: d20 ${nat} ${sgn(total(mods))} = ${nat + total(mods)} vs touch AC ${total(acMods)}, ${hit ? 'hit' : 'miss'}`);
    if (!hit) {
      this.emit({ kind: 'status', unit: t.id, text: 'Missed' });
      return;
    }
    const r = rollDice(this.rng, dice);
    const half = this.save(t, 'will', s.dc, name);
    const dmg = Math.max(1, half ? Math.floor(r.total / 2) : r.total);
    t.hp -= dmg;
    this.say(`${t.short} takes ${dmg} positive energy damage (${r.rolls.join('+')}${sgn(dice.mod)} = ${r.total}${half ? ', half on a save' : ''})`);
    this.emit({ kind: 'damage', unit: t.id, amount: dmg, cause: `positive energy (${name})` });
    if (t.hp <= 0) this.down(t);
  }

  /**
   * SRD barbarian rage (D-297): +4 Str and Con (+2 hit points a level), +2 morale on Will saves, -2 AC, for 3 + the new
   * Con modifier rounds. The attack, damage and save changes are worked out where they apply (strChange, saveExtra).
   */
  private enterRage(u: Unit): void {
    const r = u.rage!;
    r.uses -= 1;
    u.raged = true;
    u.rageRounds = 3 + r.conMod + 2;
    u.rageHp = 2 * r.level;
    u.maxHp += u.rageHp;
    u.hp += u.rageHp;
    this.say(`${u.short} flies into a rage: +4 Str, +4 Con (+${u.rageHp} hp), +2 on Will saves, -2 AC for ${u.rageRounds} rounds`);
    this.emit({ kind: 'status', unit: u.id, text: 'Rage!' });
  }

  /**
   * The rage ends at the start of the barbarian's turn: the Con hit points go away (HR-RAGE: never below 1 from that
   * loss alone), and the barbarian is fatigued for the rest of the battle.
   */
  private endRage(u: Unit): void {
    u.rageRounds = 0;
    u.maxHp -= u.rageHp;
    u.hp = Math.max(Math.min(u.hp, 1), u.hp - u.rageHp);
    u.rageHp = 0;
    u.fatigued = true;
    this.say(`${u.short}'s rage ends: the extra hit points go, and ${u.short} is fatigued (-2 Str, -2 Dex)`);
    this.emit({ kind: 'status', unit: u.id, text: 'Rage ends: fatigued' });
  }

  /**
   * SRD turn undead (D-298): the turning check (d20 + Cha) gives the most Hit Dice affected; the turning damage
   * (2d6 + cleric level + Cha) the total Hit Dice turned, nearest undead first. An undead with half the cleric level
   * in Hit Dice or less is destroyed. Turned undead flee for 10 rounds.
   */
  private turnUndead(u: Unit): void {
    const t = u.turnUndead!;
    t.uses -= 1;
    const roll = this.rng.d20();
    const check = roll + t.cha;
    const maxHd = t.level + turningStep(check);
    const r = rollDice(this.rng, { count: 2, sides: 6, mod: 0 });
    let left = r.total + t.level + t.cha;
    this.say(`${u.short} turns undead: check ${roll}${sgn(t.cha)} = ${check}, up to ${maxHd} HD; turning damage ${r.rolls.join('+')}+${t.level}${sgn(t.cha)} = ${left} HD`);
    this.emit({ kind: 'status', unit: u.id, text: 'Turn undead' });
    let any = false;
    for (const f of this.turnTargets(u)) {
      const hd = f.hd ?? 1;
      if (hd > maxHd) {
        this.say(`${f.short} (${hd} HD) is too strong to turn`);
        continue;
      }
      // Nearest first: the turning stops at the first undead it has too few Hit Dice left for.
      if (hd > left) break;
      left -= hd;
      any = true;
      if (t.level >= 2 * hd) {
        const was = Math.max(0, f.hp);
        f.hp = 0;
        this.say(`${f.short} is destroyed`);
        this.emit({ kind: 'damage', unit: f.id, amount: was, cause: 'turn undead (destroyed)' });
        this.down(f);
      } else {
        f.turnedRounds = TURN_ROUNDS;
        f.turnedBy = u.id;
        f.cowering = false;
        this.say(`${f.short} is turned: it flees for ${TURN_ROUNDS} rounds`);
        this.emit({ kind: 'status', unit: f.id, text: 'Turned' });
      }
    }
    if (!any) this.say('No undead is turned');
  }

  /**
   * SRD lay on hands (D-322): heal a living creature with points from the paladin's pool, or hurt an undead one with a
   * melee touch attack. HR-LAY: it heals only what is missing, and against undead spends up to the creature's hit
   * points; a miss spends none.
   */
  private layOnHands(u: Unit, t: Unit): void {
    const pool = u.layOnHands!;
    this.emit({ kind: 'status', unit: u.id, text: 'Lay on hands' });
    if (t.type !== 'undead') {
      const gain = Math.min(pool.uses, t.maxHp - t.hp);
      pool.uses -= gain;
      t.hp += gain;
      const who = t.id === u.id ? 'on itself' : `on ${t.short}`;
      this.say(`${u.short} lays on hands ${who}: ${t.short} heals ${gain} to ${t.hp}/${t.maxHp} (${pool.uses} hp left today)`);
      this.emit({ kind: 'heal', unit: t.id, amount: gain });
      return;
    }
    const touch: Attack = { name: 'Lay on hands (touch)', bonus: (u.bab ?? 0) + u.strMod, dice: { count: 0, sides: 1, mod: 0 }, dmgMod: 0, crit: { threat: 21, mult: 1 }, mode: 'melee' };
    const mods = stack(this.attackBonuses(u, t, touch));
    const acMods = stack(this.acBonuses(t, touch, u.pos, true, spaceOf(u)));
    const nat = this.rng.d20();
    const hit = nat === 20 || (nat !== 1 && nat + total(mods) >= total(acMods));
    this.say(`${u.short} lays on hands on ${t.short}: d20 ${nat} ${sgn(total(mods))} = ${nat + total(mods)} vs touch AC ${total(acMods)}, ${hit ? 'hit' : 'miss (no points spent)'}`);
    if (!hit) {
      this.emit({ kind: 'status', unit: t.id, text: 'Missed' });
      return;
    }
    const dmg = Math.max(1, Math.min(pool.uses, t.hp));
    pool.uses -= Math.min(pool.uses, dmg);
    t.hp -= dmg;
    this.say(`${t.short} takes ${dmg} positive energy damage (lay on hands, ${pool.uses} hp left today)`);
    this.emit({ kind: 'damage', unit: t.id, amount: dmg, cause: 'positive energy (lay on hands)' });
    if (t.hp <= 0) this.down(t);
  }

  /**
   * Where a 1-square creature's Large space would go (D-333): a 2 x 2 space that holds its square, on open ground with
   * no other creature in it. Down and right first, then left, up, up-left. Null when there is no room (SRD: the
   * creature cannot grow past what the room allows, so the spell cannot be cast on it here).
   */
  growSpace(t: Unit): Pos | null {
    for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      const p = { x: t.pos.x + dx, y: t.pos.y + dy };
      if (!spaceFits(this.map, p, 2)) continue;
      if (footprint(p, 2).some((q) => {
        const o = this.unitAt(q);
        return !!o && o.id !== t.id;
      })) continue;
      return p;
    }
    return null;
  }

  /**
   * SRD Enlarge Person (D-333): the creature becomes Large. Space 10 ft. (2 x 2 squares) and natural reach 10 ft.;
   * +2 Str (+1 on melee attacks and on melee and thrown damage), -2 Dex (-1 AC, ranged attacks and Reflex), -1 on
   * attacks and AC for size; melee weapons and projectile weapons deal damage one size larger. A willing ally takes no
   * save. It lasts 1 minute (10 rounds) per caster level.
   */
  /**
   * SRD: drinking a potion is a standard action that provokes attacks of opportunity. The drinker gets the spell's
   * effect at the potion's caster level. It is not casting: a rage, a song or plants do not stop it, and damage does
   * not spoil it (D-344).
   */
  private drink(u: Unit, s: SpellKnown, at: Pos): void {
    const id = s.id;
    if (!isPotion(id)) return;
    if (!this.spellArea(u, id, at)) throw new Error(`${u.short} cannot drink ${SPELLS[id].name} now`);
    if (!this.canStandard(u)) throw new Error(`${u.short} has no standard action left`);
    this.budget.standard = false;
    s.uses -= 1;
    this.say(`${u.short} drinks a ${SPELLS[id].name}`);
    this.provoke(u, 'drinking a potion');
    if (u.down) return;
    if (CURES[id]) this.cure(u, s, u.pos);
    else this.enlarge(u, s, u);
  }

  private enlarge(u: Unit, s: SpellKnown, t: Unit): void {
    const to = this.growSpace(t);
    if (!to) return;
    const rounds = enlargeRounds(s.cl ?? 1);
    t.enlarged = { rounds, size: t.size, reachFt: t.reachFt, attacks: t.attacks, fullAttack: t.fullAttack };
    const grow = (a: Attack): Attack => (a.mode === 'thrown' ? a : { ...a, dice: largerDice(a.dice) });
    t.attacks = t.attacks.map(grow);
    t.fullAttack = t.fullAttack?.map(grow);
    t.size = 'large';
    t.reachFt = undefined;
    const from = t.pos;
    t.pos = { ...to };
    this.emit({ kind: 'spell', unit: u.id, spell: 'enlargePerson', squares: footprint(to, 2), lost: false });
    if (!samePos(from, to)) this.emit({ kind: 'step', unit: t.id, from, to: t.pos });
    this.emit({ kind: 'size', unit: t.id });
    this.emit({ kind: 'status', unit: t.id, text: 'Enlarged' });
    this.say(`${t.short} grows to Large for ${rounds} rounds: 2 x 2 squares, reach 10 ft., +2 Str, -2 Dex, -1 attack and AC for size, bigger weapon damage`);
  }

  /** Enlarge Person ends: the creature is its own size again, in the top-left square of the space it had. */
  private shrink(u: Unit): void {
    const e = u.enlarged;
    if (!e) return;
    u.size = e.size;
    u.reachFt = e.reachFt;
    u.attacks = e.attacks;
    u.fullAttack = e.fullAttack;
    u.enlarged = undefined;
    this.emit({ kind: 'size', unit: u.id });
    this.emit({ kind: 'status', unit: u.id, text: `${SIZE_NAME[u.size ?? 'medium']} again` });
    this.say(`${u.short}'s Enlarge Person ends: ${SIZE_NAME[u.size ?? 'medium']} again`);
  }

  /** SRD inspire courage (D-323): the bard starts to sing; every ally who hears it is inspired at once. */
  private startSong(u: Unit): void {
    const m = u.music!;
    m.uses -= 1;
    u.singing = true;
    this.say(`${u.short} sings to inspire courage: +${m.bonus} morale on attack rolls, weapon damage and saves against fear (${m.uses} song${m.uses === 1 ? '' : 's'} left today)`);
    this.emit({ kind: 'status', unit: u.id, text: 'Inspire courage' });
    this.inspire(u);
  }

  /** Give the song's bonus to each ally who hears it now. The courage then lasts while they hear it and 5 rounds more. */
  private inspire(u: Unit): void {
    const n = u.music!.bonus;
    const heard: string[] = [];
    for (const t of this.songTargets(u)) {
      const fresh = t.courage < n || !t.courageBy;
      t.courage = Math.max(t.courage, n);
      t.courageBy = u.id;
      t.courageRounds = COURAGE_AFTER;
      if (fresh) heard.push(t.short);
      if (fresh && t.id !== u.id) this.emit({ kind: 'status', unit: t.id, text: `Inspired +${t.courage}` });
    }
    // An ally who has moved out of earshot stops hearing the song: its 5 rounds start now.
    for (const t of this.living(u.side)) if (t.courageBy === u.id && !this.songTargets(u).includes(t)) t.courageBy = undefined;
    if (heard.length) this.say(`Inspired: ${heard.join(', ')}`);
  }

  /** The song stops: allies keep the courage 5 more rounds (SRD). */
  private stopSong(u: Unit, why: string): void {
    u.singing = false;
    for (const t of this.order.map((id) => this.unit(id))) if (t.courageBy === u.id) t.courageBy = undefined;
    this.say(`${why}: the song stops (its courage lasts ${COURAGE_AFTER} more rounds)`);
  }

  private throwFlask(u: Unit, at: Pos): void {
    if (!this.canThrow(u, at)) throw new Error(`${u.short} cannot throw there`);
    if (!this.canStandard(u)) throw new Error(`${u.short} has no standard action left`);
    this.budget.standard = false;
    u.alchemistsFire = (u.alchemistsFire ?? 0) - 1;
    this.provoke(u, 'throwing');
    if (u.paralyzedRounds > 0 && !u.down) this.say(`${u.short} is paralyzed and loses the alchemist's fire throw`);
    if (u.down || u.paralyzedRounds > 0) return;
    const t = this.unitAt(at);
    const att = { ...ALCH_FIRE, bonus: u.attacks.find((a) => a.mode !== 'melee')?.bonus ?? u.attacks[0].bonus }; // ranged attack bonus
    let direct = false;
    if (t && t.side !== u.side) {
      // SRD splash weapon: a ranged touch attack.
      const mods = stack(this.attackBonuses(u, t, att));
      const acMods = stack(this.acBonuses(t, att, u.pos, true, spaceOf(u)));
      const nat = this.rng.d20();
      direct = nat === 20 || (nat !== 1 && nat + total(mods) >= total(acMods));
      this.say(`${u.short} throws alchemist's fire at ${t.short}: d20 ${nat} ${sgn(total(mods))} vs touch AC ${total(acMods)}, ${direct ? 'direct hit' : 'miss'}`);
      if (direct) {
        this.hurt(t, ALCH_FIRE.dice, 'fire');
        if (!t.down) t.burning = true;
      }
    } else {
      this.say(`${u.short} throws alchemist's fire at ${key(at)}`);
    }
    // Splash: 1 fire damage to every creature within 5 ft. (HR-SPLASH: a miss lands in the target square).
    const splashed = new Set<Unit>();
    for (const p of [at, ...neighbors(at)]) {
      const s = this.map.inBounds(p) ? this.unitAt(p) : undefined;
      if (!s || (direct && s === t) || splashed.has(s)) continue;
      splashed.add(s);
      this.hurt(s, { count: 0, sides: 1, mod: 1 }, 'fire (splash)');
    }
    this.ignite(at);
    this.emit({ kind: 'fields' });
  }

  /** HR-SPLASH and HR-FIRE: a flammable square catches fire. */
  ignite(p: Pos): boolean {
    const f = { ...this.field(p) };
    if (f.fire || !this.map.terrain(p).flammable) return false;
    f.fire = { rounds: FIRE_ROUNDS };
    this.setField(p, f);
    this.say(`Fire at ${key(p)}`);
    return true;
  }

  private smash(u: Unit, at: Pos, weapon: number): void {
    if (!this.smashable(u, at)) throw new Error('nothing to break there');
    if (!this.canStandard(u)) throw new Error(`${u.short} has no standard action left`);
    const a = u.attacks[weapon]?.mode === 'melee' ? u.attacks[weapon] : u.attacks.find((x) => x.mode === 'melee')!;
    this.budget.standard = false;
    const obj = this.map.terrain(at).object!;
    const k = key(at);
    const hp = this.objectHp.get(k) ?? obj.hp;
    const nat = this.rng.d20();
    const hit = nat !== 1 && (nat === 20 || nat + a.bonus >= obj.ac);
    let left = hp;
    if (hit) {
      const r = rollDice(this.rng, a.dice, a.dmgMod);
      const dmg = Math.max(0, r.total - obj.hardness); // SRD: hardness is subtracted from each hit
      left = hp - dmg;
      this.say(`${u.short} hits the ${this.map.terrain(at).name.toLowerCase()}: ${r.total} - hardness ${obj.hardness} = ${dmg} (${Math.max(0, left)}/${obj.hp} left)`);
    } else {
      this.say(`${u.short} misses the ${this.map.terrain(at).name.toLowerCase()}`);
    }
    if (left <= 0) {
      this.objectHp.delete(k);
      this.map.setTerrain(at, obj.breaksTo);
      this.say(`The ${this.map.terrain(at).name.toLowerCase()} gives way`);
      this.emit({ kind: 'terrain', at });
    } else {
      this.objectHp.set(k, left);
    }
  }

  // ------------------------------------------------------------ turns and rounds

  private startTurn(): void {
    this.budget = { standard: true, move: true, moved: false, stepped: false, fullRound: false };
    this.turnStart = this.history.length;
    this.moveAoo.clear();
    const u = this.current();
    u.aooUsed = 0;
    u.flatFooted = false;
    this.cleaveUsed.delete(u.id);
    this.say(`Round ${this.round}: ${u.short}'s turn`);
    this.emit({ kind: 'turn', unit: u.id, round: this.round });
    if (u.rageRounds > 0) {
      u.rageRounds -= 1;
      if (u.rageRounds === 0) this.endRage(u);
    }
    // Bardic music (D-323): a singing bard keeps singing at no cost of actions; a bard paralyzed (or otherwise unable
    // to act) at the start of its turn stops.
    if (u.singing) {
      if (u.paralyzedRounds > 0) this.stopSong(u, `${u.short} cannot sing`);
      else this.inspire(u);
    }
    if (u.burning) {
      u.burning = false;
      this.hurt(u, ALCH_FIRE.dice, 'fire (burning)');
    }
    if (u.acidRounds > 0 && !u.down) {
      u.acidRounds -= 1;
      this.hurt(u, { count: 2, sides: 4, mod: 0 }, "acid (Melf's Acid Arrow)");
    }
    if (u.enlarged) {
      u.enlarged.rounds -= 1;
      if (u.enlarged.rounds <= 0) this.shrink(u);
    }
    const f = this.fieldUnder(u);
    if (!u.down && f.fire) this.hurt(u, { count: 1, sides: 6, mod: 0 }, 'fire');
    if (!u.down && f.grease && !u.prone && !this.save(u, 'ref', f.grease.dc, 'grease')) {
      u.prone = true;
      this.emit({ kind: 'status', unit: u.id, text: 'Falls prone' });
    }
    if (!u.down) this.faceDespair(u);
    if (u.paralyzedRounds > 0) this.say(`${u.short} is paralyzed (${u.paralyzedRounds} round${u.paralyzedRounds > 1 ? 's' : ''} left)`);
  }

  /**
   * SRD mummy despair: a creature that sees a foe with despair makes one Will save. On a failure it is
   * paralyzed with fear for the rolled rounds. Either way it does not face that foe's despair again in this battle.
   */
  private faceDespair(u: Unit): void {
    for (const f of this.foesOf(u)) {
      if (!f.despair || u.despairFaced.includes(f.id)) continue;
      if (!this.losBetween(squaresOf(u), squaresOf(f))) continue;
      u.despairFaced.push(f.id);
      if (!this.save(u, 'will', f.despair.dc, `${f.short}'s despair`, true)) {
        const rounds = rollDice(this.rng, f.despair.duration).total;
        u.paralyzedRounds = Math.max(u.paralyzedRounds, rounds);
        this.say(`${u.short} is paralyzed with fear for ${rounds} round${rounds > 1 ? 's' : ''}`);
        this.emit({ kind: 'status', unit: u.id, text: 'Paralyzed with fear' });
      }
    }
  }

  /** Start of a round: spell durations run down and fire spreads (HR-FIRE). */
  private startRound(): void {
    this.emit({ kind: 'round', round: this.round });
    this.wakeCheck(true);
    this.noise = [];
    // Inspire courage that no song holds runs down (SRD: 5 rounds after the ally stops hearing the song).
    for (const t of this.order.map((id) => this.unit(id))) {
      if (!t.courage || t.courageBy || t.down) continue;
      t.courageRounds -= 1;
      if (t.courageRounds <= 0) {
        t.courage = 0;
        t.courageRounds = 0;
        this.say(`${t.short}'s courage fades`);
        this.emit({ kind: 'status', unit: t.id, text: 'Courage fades' });
      }
    }
    const burning = [...this.fields.entries()].filter(([, f]) => f.fire).map(([k]) => fromKey(k));
    const lit: Pos[] = [];
    for (const p of burning) {
      for (const n of orthogonal(p)) {
        if (!this.map.inBounds(n) || lit.some((q) => samePos(q, n))) continue;
        const f = this.field(n);
        if (f.fire) continue;
        if (this.map.terrain(n).flammable) {
          const roll = this.rng.d20();
          if (roll >= FIRE_SPREAD_DC) lit.push(n);
        }
      }
    }
    for (const p of burning) {
      const f = { ...this.field(p) };
      const fire = { rounds: f.fire!.rounds - 1 };
      if (fire.rounds > 0) {
        f.fire = fire;
      } else {
        delete f.fire;
        const to = this.map.terrain(p).burnsTo;
        if (to) {
          this.map.setTerrain(p, to);
          this.emit({ kind: 'terrain', at: p });
        }
      }
      this.setField(p, f);
    }
    for (const p of lit) this.ignite(p);
    this.entangleRound();
    for (const [k, f0] of [...this.fields.entries()]) {
      if (!f0.grease) continue;
      const f = { ...f0 };
      f.grease = { ...f0.grease, rounds: f0.grease.rounds - 1 };
      if (f.grease.rounds <= 0) delete f.grease;
      this.setField(fromKey(k), f);
    }
    this.emit({ kind: 'fields' });
  }

  /**
   * SRD Entangle, each round (D-296): the plants try again to hold every creature in the area that is not held
   * (here at the start of the round, not on the caster's turn). Then the duration runs down; when the plants are gone,
   * creatures they held are free.
   */
  private entangleRound(): void {
    const squares = [...this.fields.entries()].filter(([, f]) => f.entangle).map(([k]) => fromKey(k));
    if (!squares.length) return;
    const tried = new Set<Unit>();
    for (const p of squares) {
      const t = this.unitAt(p);
      if (t && !t.stuck && !tried.has(t)) this.grabbed(t, this.field(p).entangle!.dc);
      if (t) tried.add(t);
    }
    for (const p of squares) {
      const f = { ...this.field(p) };
      const rounds = f.entangle!.rounds - 1;
      if (rounds > 0) f.entangle = { ...f.entangle!, rounds };
      else {
        delete f.entangle;
        const t = this.unitAt(p);
        if (t) {
          t.stuck = false;
          t.entangled = false;
        }
      }
      this.setField(p, f);
    }
  }

  private endTurn(): void {
    const u = this.current();
    if (u.paralyzedRounds > 0) u.paralyzedRounds -= 1;
    if (u.turnedRounds > 0) {
      // SRD: a turned undead that cannot flee cowers. Here: one that ends its turn without moving (D-298).
      u.cowering = !this.budget.moved;
      u.turnedRounds -= 1;
      if (u.turnedRounds === 0) {
        u.turnedBy = undefined;
        u.cowering = false;
        this.say(`${u.short} is no longer turned`);
      }
    }
    this.wakeCheck();
    this.sweepCheck();
    if (this.outcome()) return;
    do {
      this.turnIndex += 1;
      if (this.turnIndex >= this.order.length) {
        this.turnIndex = 0;
        this.round += 1;
        this.startRound();
      }
    } while (this.current().down || this.current().dormant);
    this.startTurn();
  }

  /** Stable text of the whole state, for golden replays. */
  snapshot(): string {
    return JSON.stringify({
      round: this.round,
      turn: this.order[this.turnIndex],
      rng: this.rng.getState(),
      units: this.units.map((u) => [u.id, u.pos.x, u.pos.y, u.hp, u.paralyzedRounds, u.down, u.prone, u.stuck]),
      fields: [...this.fields.entries()].sort(),
      map: [...this.map.squares()].map((p) => this.map.terrainId(p)).join(','),
      log: this.log.length,
    });
  }
}

function describe(u: Unit, t: Unit, r: AttackResult): string {
  const mods = r.mods.map((m, i) => (i === 0 ? sgn(m.value) : `${sgn(m.value)} ${m.label.toLowerCase()}`)).join(' ');
  let s = `${r.aoo ? 'Attack of opportunity: ' : ''}${u.short} ${r.attack} at ${t.short}: d20 ${r.natural} ${mods} = ${r.total} vs AC ${r.targetAc}`;
  if (r.missChance && r.missChance.roll <= r.missChance.chance) return `${s}, hit, but lost in undergrowth (d100 ${r.missChance.roll} ≤ ${r.missChance.chance}%)`;
  if (!r.hit) return `${s}, miss`;
  s += r.critConfirmed ? ', critical hit' : ', hit';
  s += `, ${r.damage} damage`;
  if (r.reduced) s += ` (${r.reduced} stopped by ${drText(t)})`;
  if (r.sneak) s += ` (incl. sneak attack ${r.sneak.join('+')})`;
  if (r.runes) s += ` (incl. ${r.runes.map((e) => `${e.label} ${e.total}`).join(', ')})`;
  if (r.extras) s += ` (incl. ${r.extras.map((e) => `${e.label} +${e.value}`).join(', ')}${r.critConfirmed ? ' each roll' : ''})`;
  if (r.downed) s += `. ${t.short} is down`;
  if (r.paralysis?.immune) s += `. ${t.short} is immune to paralysis`;
  else if (r.paralysis) s += r.paralysis.paralyzed ? `. Fort ${r.paralysis.save} vs DC ${r.paralysis.dc}: paralyzed ${r.paralysis.rounds} rounds` : `. Fort ${r.paralysis.save} vs DC ${r.paralysis.dc}: resists paralysis`;
  return s;
}

/** FNV-1a 32-bit hash of a string, as 8 hex digits. */
/** Squares between two squares, diagonals counting one (for Listen distances, D-347). */
function gap(a: Pos, b: Pos): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
