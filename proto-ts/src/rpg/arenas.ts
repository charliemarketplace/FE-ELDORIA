/**
 * The honor duel in the Market Square (story map market_duel): the party's lead hero against Theodogre.
 * Rules on top of the normal battle rules:
 * - 0 hit points means the duelist yields. Nobody dies in the battle, even in a duel "to the death"
 *   (terms.lethal); the result text says what happens to Theodogre then.
 * - Saldana ends the duel after round 6 (story trigger saldana_stops_it). She judges by the share of
 *   hit points left; a tie goes to Theodogre, because the accuser has to prove the case.
 */
import { DUEL_FOE_SQUARE, DUEL_HERO_SQUARE, marketSquare, theodogre } from '../data/arenas';
import { Battle, Outcome, Setup } from '../rules/battle';
import { GridMap } from '../rules/grid';
import type { Side } from '../rules/units';
import { partyUnitDefs } from './character';
import type { Party, Settings } from './types';

export const DUEL_ROUNDS = 6;

export interface DuelTerms {
  /** The party refused the death exemption (story map action lethal_duel). */
  lethal: boolean;
  /** The forge cart stands in the square (gone after story map action remove_forge_cart). */
  forgeCart: boolean;
}

/** Duel terms from the story map actions that battle_start queued. */
export function duelTerms(mapActions: readonly string[] = []): DuelTerms {
  return { lethal: mapActions.includes('lethal_duel'), forgeCart: !mapActions.includes('remove_forge_cart') };
}

/** Index of the hero who fights: the standing lead, else the first standing hero. Throws when all are down. */
export function duelLead(party: Party): number {
  const m = party.members;
  const lead = m.findIndex((c) => c.role === 'lead' && c.hp > 0);
  const i = lead >= 0 ? lead : m.findIndex((c) => c.hp > 0);
  if (i < 0) throw new Error('every hero is down: rest at a camp first');
  return i;
}

export function duelSetup(party: Party, difficulty: Settings['difficulty']): Setup[] {
  const i = duelLead(party);
  return [
    { def: partyUnitDefs(party)[i], pos: DUEL_HERO_SQUARE },
    { def: theodogre(difficulty), pos: DUEL_FOE_SQUARE },
  ];
}

/** Saldana's call when time runs out: the larger share of hit points left wins; a tie goes to Theodogre. */
export function judgeDuel(units: ReadonlyArray<{ side: Side; hp: number; maxHp: number; down: boolean }>): Outcome {
  const share = (side: Side): number => {
    const u = units.filter((x) => x.side === side && !x.down);
    return u.reduce((n, x) => n + Math.max(0, x.hp) / x.maxHp, 0);
  };
  return share('haterades') > share('monsters') ? 'haterades' : 'monsters';
}

export class DuelBattle extends Battle {
  constructor(map: GridMap, setup: Setup[], seed: number, readonly terms: DuelTerms, readonly rounds = DUEL_ROUNDS) {
    super(map, setup, seed);
  }

  /** Saldana stepped in: round 6 is over and both duelists still stand. */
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

export function startDuel(party: Party, difficulty: Settings['difficulty'], seed: number, mapActions: readonly string[] = []): DuelBattle {
  const terms = duelTerms(mapActions);
  return new DuelBattle(marketSquare({ forgeCart: terms.forgeCart }), duelSetup(party, difficulty), seed, terms);
}

/** Lines for the result window after the duel. */
export function duelResultLines(b: DuelBattle, won: boolean): string[] {
  const hero = b.units.find((u) => u.side === 'haterades')!;
  const foe = b.units.find((u) => u.side === 'monsters')!;
  const lines: string[] = [];
  if (b.judged) {
    lines.push(`Saldana stops the duel after round ${b.rounds}. Both fighters still stand.`);
    lines.push(won ? `She judges ${hero.short} the winner: ${foe.name} is worse hurt.` : `She judges ${foe.name} the winner: ${hero.short} did not prove the case.`);
  } else if (won) {
    lines.push(b.terms.lethal ? `${foe.name} falls. The duel was to the death, and Saldana lets the law take its course.` : `${foe.name} drops to one knee and yields.`);
  } else {
    lines.push(`${hero.short} goes down and yields. Saldana's healers keep ${hero.short} alive.`);
  }
  lines.push(won ? `The axe from ${foe.name}'s forge is yours to keep or sell.` : `${foe.name} keeps his axe and walks away.`);
  return lines;
}
