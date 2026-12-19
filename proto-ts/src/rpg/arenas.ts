/**
 * The market bet in the Market Square (story map market_duel): the party against Theodogre and the Haterades.
 * Theodogre bets 100 coins (the party may raise it to 150); the Haterades always join his side, for their own
 * amusement (decision D-283, replaces the one-on-one of D-115).
 * Rules on top of the normal battle rules:
 * - 0 hit points means the fighter yields. Nobody dies in the battle. The duel "to the death" of D-115 is gone.
 * - Saldana ends the fight after round 8 (story trigger saldana_stops_it). She judges by the share of each side's
 *   hit points left; a tie goes to Theodogre, because the accuser has to prove the case.
 */
import { BET_FOE_SQUARES, BET_HERO_SQUARES, marketSquare, theodogre } from '../data/arenas';
import { HATERADES } from '../data/roster';
import { Battle, Outcome, Setup } from '../rules/battle';
import { parseCrit, parseDice } from '../rules/dice';
import { GridMap, type Pos } from '../rules/grid';
import type { Side, UnitDef } from '../rules/units';
import { partyUnitDefs } from './character';
import type { Party, Settings } from './types';

export const DUEL_ROUNDS = 8;

export interface DuelTerms {
  /** The forge cart stands in the square (gone after story map action remove_forge_cart). */
  forgeCart: boolean;
}

/** Duel terms from the story map actions that battle_start queued. */
export function duelTerms(mapActions: readonly string[] = []): DuelTerms {
  return { forgeCart: !mapActions.includes('remove_forge_cart') };
}

/** Index of the hero who leads: the standing lead, else the first standing hero. Throws when all are down. */
export function duelLead(party: Party): number {
  const m = party.members;
  const lead = m.findIndex((c) => c.role === 'lead' && c.hp > 0);
  const i = lead >= 0 ? lead : m.findIndex((c) => c.hp > 0);
  if (i < 0) throw new Error('every hero is down: rest at a camp first');
  return i;
}

/** The order the Haterades step up to stand with Theodogre: Tamsin and Gorza first, as in the zone of truth scene. */
export const RIVAL_ORDER = ['tamsin', 'gorza', 'brannoc', 'wren', 'pell', 'brother', 'ilsabet'];

/**
 * How many Haterades join Theodogre against this many standing heroes: two fewer than the heroes on Normal (four
 * heroes meet Theodogre and two Haterades), three fewer on Story, one fewer on Hard (even sides). Always at least one.
 * Seeded auto-battles, 60 seeds each (tests/duel.balance.test.ts): the suggested party wins about 98 % on Story,
 * 88 % on Normal and 47 % on Hard; four premade Haterades about 95 %, 67 % and 45 %.
 */
export function rivalCount(heroes: number, difficulty: Settings['difficulty']): number {
  return Math.max(1, heroes - (difficulty === 'story' ? 3 : difficulty === 'hard' ? 1 : 2));
}

/**
 * The Haterades who stand with Theodogre, as foes. A custom party meets them in RIVAL_ORDER. A party that plays as the
 * Haterades meets the ones who are not in it (the three on the bench). An old save with all seven in the party has
 * nobody left to join him.
 */
export function betRivals(party: Party, difficulty: Settings['difficulty'], heroes: number): UnitDef[] {
  const inParty = new Set(party.mode === 'haterades' ? party.members.map((m) => m.premadeId) : []);
  const pool = RIVAL_ORDER.filter((id) => !inParty.has(id)).map((id) => HATERADES.find((h) => h.id === id)!);
  return pool.slice(0, rivalCount(heroes, difficulty)).map((h) => ({ ...h, id: `rival_${h.id}`, side: 'monsters' as Side }));
}

/** Every standing hero on the west side, the lead first; Theodogre and the Haterades who join him on the east side. */
export function duelSetup(party: Party, difficulty: Settings['difficulty']): Setup[] {
  const lead = duelLead(party);
  const defs = partyUnitDefs(party);
  const order = [lead, ...party.members.map((_, i) => i).filter((i) => i !== lead && party.members[i].hp > 0)];
  const heroes = order.slice(0, BET_HERO_SQUARES.length).map((i, n) => ({ def: defs[i], pos: BET_HERO_SQUARES[n] }));
  const foes = [theodogre(difficulty), ...betRivals(party, difficulty, heroes.length)];
  return [...heroes, ...foes.slice(0, BET_FOE_SQUARES.length).map((def, n) => ({ def, pos: BET_FOE_SQUARES[n] }))];
}

/** Saldana's call when time runs out: the side with the larger share of its hit points left wins; a tie goes to Theodogre. */
export function judgeDuel(units: ReadonlyArray<{ side: Side; hp: number; maxHp: number; down: boolean }>): Outcome {
  const share = (side: Side): number => {
    const all = units.filter((x) => x.side === side);
    const left = all.filter((x) => !x.down).reduce((n, x) => n + Math.max(0, x.hp), 0);
    const max = all.reduce((n, x) => n + x.maxHp, 0);
    return max > 0 ? left / max : 0;
  };
  return share('haterades') > share('monsters') ? 'haterades' : 'monsters';
}

export class DuelBattle extends Battle {
  constructor(map: GridMap, setup: Setup[], seed: number, readonly terms: DuelTerms, readonly rounds = DUEL_ROUNDS) {
    super(map, setup, seed);
  }

  /** Saldana stepped in: the last round is over and both sides still have someone standing. */
  get judged(): boolean {
    return this.round > this.rounds && this.living('haterades').length > 0 && this.living('monsters').length > 0;
  }

  outcome(): Outcome {
    const out = super.outcome();
    if (out) return out;
    // During the constructor (first turn) round is 1, so this never fires before the battle is built.
    return this.round > this.rounds ? judgeDuel(this.units) : null;
  }

  /** Same as Battle.undo, but the copy keeps the duel rules. */
  undo(): Battle {
    if (!this.canUndo()) throw new Error('nothing to undo this turn');
    const b = new DuelBattle(this.mapSource(), this.setup, this.seed, this.terms, this.rounds);
    for (const c of this.history.slice(0, -1)) b.exec(c);
    return b;
  }
}

export function startDuel(
  party: Party,
  difficulty: Settings['difficulty'],
  seed: number,
  mapActions: readonly string[] = [],
  supports: Record<string, Record<string, number>> = {},
): DuelBattle {
  const terms = duelTerms(mapActions);
  return new DuelBattle(marketSquare({ forgeCart: terms.forgeCart }), withSupports(duelSetup(party, difficulty), supports), seed, terms);
}

/** Lines for the result window after the market fight. */
export function duelResultLines(b: DuelBattle, won: boolean): string[] {
  const foe = b.units.find((u) => u.id === 'theodogre') ?? b.units.find((u) => u.side === 'monsters')!;
  const lines: string[] = [];
  if (b.judged) {
    lines.push(`Saldana stops the fight after round ${b.rounds}. Her back is to the referee's sandglass, and its last grain falls as she raises her hand. Both sides still stand.`);
    lines.push(won ? `She judges your party the winner: ${foe.name}'s side is worse hurt.` : `She judges ${foe.name}'s side the winner: your party did not prove the case.`);
  } else if (won) {
    lines.push(`${foe.name} and the Haterades yield.`);
  } else {
    lines.push(`Your party goes down and yields. Saldana's healers keep everyone alive.`);
  }
  lines.push(won ? `The axe from ${foe.name}'s forge is yours to keep or sell.` : `${foe.name} keeps his axe and walks away.`);
  // A won duel sets blessing_coordination (story/maps/market-duel.yaml). In the diary Saldana calls the Haterades
  // embarrassing and hands it over; in the lore a god gives a blessing for a deed that amused it.
  if (won) {
    lines.push('Saldana: "The Haterades have embarrassed themselves. Kneel, all of you."');
    lines.push("Saldana puts a hand on each hero's shoulder. The party now holds the Blessing of Eldorian Coordination.");
  }
  return lines;
}

// ---- The owl roost (field battle owl_roost, quest The Giant Owl Egg) ----

/**
 * The cliff ledge below the giant owl's nest. Original small arena, 10 x 8:
 *   # cliff rock   ^ the nest ledge and rocky slope (high ground)   T brush (cover)   r fallen rock   = the trail
 * The hen starts on her nest at the top (5,1). The party comes up the trail in the south-west.
 */
const OWL_ROWS = [
  '####^^^###',
  '##.^^^^^##',
  '#T....^^.#',
  '#..r.....#',
  'TT...r..T#',
  'T.......TT',
  '==....T..T',
  '===..TTTTT',
];

export const OWL_ROOST = new GridMap('Owl Roost', OWL_ROWS);
export const OWL_NEST_SQUARE: Pos = { x: 5, y: 1 };
/** Where the heroes stand, best first. */
export const OWL_HERO_SQUARES: Pos[] = [
  { x: 3, y: 6 }, { x: 2, y: 6 }, { x: 4, y: 6 }, { x: 3, y: 7 }, { x: 1, y: 6 }, { x: 4, y: 7 }, { x: 2, y: 7 },
];

/**
 * The giant owl hen, from the SRD giant owl (CR 3): a Large magical beast, 4 Hit Dice (26 hit points).
 * Str 18, Dex 17, Con 12. AC 15 (-1 size, +3 Dex, +3 natural), touch 12, flat-footed 12. Init +3.
 * Fort +5, Ref +7, Will +3. Feats: Alertness, Wingover. Two claws +7 (1d6+4) and a bite +2 (1d8+2).
 * The rules have no flying or Large creatures yet: she fills one square and moves her fly speed (70 ft) over the ground.
 * She guards her nest until a hero comes within 3 squares or she is hurt.
 * Difficulty: Story 18 hp and -2 to hit; Hard 34 hp and +1 to hit.
 */
export function giantOwl(difficulty: Settings['difficulty']): UnitDef {
  const hp = difficulty === 'story' ? 18 : difficulty === 'hard' ? 34 : 26;
  const plus = difficulty === 'story' ? -2 : difficulty === 'hard' ? 1 : 0;
  const claw = { name: 'Claw', bonus: 7 + plus, dice: parseDice('1d6'), dmgMod: 4, crit: parseCrit('x2'), mode: 'melee' as const };
  const bite = { name: 'Bite', bonus: 2 + plus, dice: parseDice('1d8'), dmgMod: 2, crit: parseCrit('x2'), mode: 'melee' as const };
  return {
    id: 'owl_hen',
    name: 'Giant Owl',
    short: 'Owl',
    side: 'monsters',
    type: 'vermin', // a magical beast in the SRD; the rules only tell undead apart, and an owl can be critically hit
    race: 'Giant Owl',
    size: 'large', // SRD: Large magical beast, space 10 ft., reach 5 ft. (D-332)
    reachFt: 5,
    alignment: 'NG', // SRD giant owl: not evil, so a smite does nothing (D-299)
    label: 'Giant Owl, CR 3',
    hp,
    ac: 15,
    touchAc: 12,
    flatFootedAc: 12,
    dexMod: 3,
    strMod: 4,
    init: 3,
    speedFt: 70,
    fort: 5,
    ref: 7,
    will: 3,
    feats: ['Alertness', 'Wingover'],
    guardsWithin: 3,
    attacks: [claw],
    fullAttack: [claw, { ...claw }, bite],
  };
}

/** The standing heroes on the trail, the hen on her nest. Throws when every hero is down. */
export function owlRoostSetup(party: Party, difficulty: Settings['difficulty']): Setup[] {
  const heroes = partyUnitDefs(party).filter((_, i) => party.members[i].hp > 0);
  if (!heroes.length) throw new Error('every hero is down: rest at a camp first');
  const setup: Setup[] = heroes.slice(0, OWL_HERO_SQUARES.length).map((def, i) => ({ def, pos: OWL_HERO_SQUARES[i] }));
  setup.push({ def: giantOwl(difficulty), pos: OWL_NEST_SQUARE });
  return setup;
}

/** Camp supports (src/rpg/camp.ts supportTable): give each hero its table of ally bonuses. */
export function withSupports(setup: Setup[], supports: Record<string, Record<string, number>> = {}): Setup[] {
  return setup.map((s) => (supports[s.def.id] ? { ...s, def: { ...s.def, supports: supports[s.def.id] } } : s));
}

export function startOwlRoost(party: Party, difficulty: Settings['difficulty'], seed: number, supports: Record<string, Record<string, number>> = {}): Battle {
  return new Battle(OWL_ROOST, withSupports(owlRoostSetup(party, difficulty), supports), seed);
}
