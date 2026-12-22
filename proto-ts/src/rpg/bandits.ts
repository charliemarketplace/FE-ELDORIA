/**
 * Road bandits (D-345). A band waits by the road on three field maps (world/maps/north_road.yaml, gravewatch_approach.yaml,
 * fortress_road.yaml). Its dialogue (world/dialogue/*_bandits.yaml) offers a toll, a fight or a way out. The fight is
 * on the road ambush map (src/data/bandits.ts). Each band is bigger than the last: they open after Gravewatch Ford (rank E) and at ranks D and C.
 *
 * Band sizes are written for four heroes and scale with the party, like the fortress (fortressCount): Story takes off
 * 40 percent and Hard adds two. The SRD encounter level of each four-hero band, from its CRs:
 * - North Road (after the ford, party level about 4): leader, 2 cutthroats, 2 archers, a thug. EL 5.3.
 * - Gravewatch Approach (rank D, about level 5): 10 bandits with a hedge witch and 2 thugs. EL 6.8.
 * - The Old Fortress road (rank C, about level 6): 12 bandits with 2 leaders. EL 7.3.
 * The band spreads out over the map, so it meets the party a few at a time. Measured with both sides on the AI (40 seeds,
 * the suggested party, tests/bandits.balance.test.ts): every fight won, in about 3 to 6 rounds on Normal.
 *
 * Pure: no DOM, no Phaser. Tests: tests/bandits.test.ts.
 */
import {
  AMBUSH_HERO_SQUARES, AMBUSH_SQUARES, BANDIT_ARCHER, BANDIT_CUTTHROAT, BANDIT_LEADER, BANDIT_THUG, BANDIT_WITCH,
} from '../data/bandits';
import type { MonsterBase } from '../data/bestiary';
import { monster } from '../data/roster';
import type { Pos } from '../rules/grid';
import type { UnitDef } from '../rules/units';
import type { Settings } from './types';

export const BANDIT_BATTLES = ['bandits_north_road', 'bandits_approach', 'bandits_fortress_road'] as const;
export type BanditBattle = (typeof BANDIT_BATTLES)[number];
export const isBandits = (battleId: string): battleId is BanditBattle => (BANDIT_BATTLES as readonly string[]).includes(battleId);

type Kind = keyof typeof AMBUSH_SQUARES;
const KINDS: Record<Kind, { base: MonsterBase; name: string; short: string }> = {
  leader: { base: BANDIT_LEADER, name: 'Bandit leader', short: 'L' },
  cutthroat: { base: BANDIT_CUTTHROAT, name: 'Cutthroat', short: 'C' },
  archer: { base: BANDIT_ARCHER, name: 'Bandit archer', short: 'A' },
  thug: { base: BANDIT_THUG, name: 'Thug', short: 'T' },
  witch: { base: BANDIT_WITCH, name: 'Hedge witch', short: 'W' },
};

/**
 * Each band, most important first: a smaller party meets the first ones. `four` is the size for four heroes; the
 * rest of the list comes with more heroes or on Hard.
 */
export const BANDS: Record<BanditBattle, { four: number; kinds: Kind[] }> = {
  bandits_north_road: { four: 6, kinds: ['leader', 'cutthroat', 'archer', 'cutthroat', 'archer', 'thug', 'archer', 'cutthroat'] },
  bandits_approach: { four: 10, kinds: ['leader', 'cutthroat', 'archer', 'witch', 'cutthroat', 'archer', 'thug', 'thug', 'archer', 'cutthroat', 'leader', 'archer'] },
  bandits_fortress_road: {
    four: 12,
    kinds: ['leader', 'cutthroat', 'archer', 'witch', 'cutthroat', 'archer', 'thug', 'leader', 'archer', 'thug', 'cutthroat', 'witch', 'archer', 'cutthroat'],
  },
};

/** How many of a band come: its four-hero size scaled by party size, Story -40 percent, Hard +2; 2 to the list's length. */
export function banditCount(battleId: BanditBattle, partySize: number, difficulty: Settings['difficulty']): number {
  const band = BANDS[battleId];
  const n0 = Math.round((band.four * Math.min(7, Math.max(1, partySize))) / 4);
  const n = difficulty === 'story' ? Math.round(n0 * 0.6) : difficulty === 'hard' ? n0 + 2 : n0;
  return Math.max(2, Math.min(band.kinds.length, n));
}

/** The bandits of a fight and where they stand. Each kind takes its squares in order (src/data/bandits.ts). */
export function banditFoes(battleId: BanditBattle, partySize: number, difficulty: Settings['difficulty']): Array<{ def: UnitDef; pos: Pos }> {
  const used: Record<Kind, number> = { leader: 0, cutthroat: 0, archer: 0, thug: 0, witch: 0 };
  return BANDS[battleId].kinds.slice(0, banditCount(battleId, partySize, difficulty)).map((kind) => {
    const k = KINDS[kind];
    const i = used[kind]++;
    return { def: monster(k.base, `${kind}${i + 1}`, k.name, `${k.short}${i + 1}`), pos: AMBUSH_SQUARES[kind][i] };
  });
}

export const banditHeroSquares = (): Pos[] => AMBUSH_HERO_SQUARES;
