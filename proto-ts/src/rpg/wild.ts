/**
 * Roaming foe groups on the field (D-355). Each group stands on a field map as a figure (a battle trigger with `near`
 * and `foe`, world/maps/*.yaml). When the party steps to within 3 squares of it, the fight starts. A beaten group is
 * gone for good (the trigger fires once).
 *
 * Every group fights on the road ambush map (src/data/bandits.ts ROAD_AMBUSH): the party on the road at the west
 * edge, the group in the east half. Group sizes are written for four heroes and scale like the bandits: a bigger
 * party meets more, Story takes off 40 percent, Hard adds one. SRD encounter levels for four heroes are in the table;
 * the seven new maps sit at about the party levels of ranks E and D (3 to 5).
 *
 * Pure: no DOM, no Phaser. Tests: tests/wild.test.ts.
 */
import { AMBUSH_HERO_SQUARES, AMBUSH_SQUARES } from '../data/bandits';
import { BLACK_BEAR, GNOLL, HOBGOBLIN, KOBOLD, ORC, SKELETON, WOLF, WORG, type MonsterBase } from '../data/bestiary';
import { DIRE_RAT, GIANT_CROCODILE } from '../data/depths';
import { FIRE_BEETLE, GHOUL, monster } from '../data/roster';
import type { Pos } from '../rules/grid';
import type { UnitDef } from '../rules/units';
import type { Settings } from './types';
import type { WildBattle } from './wildIds';

export { isWild, WILD_BATTLE_IDS, type WildBattle } from './wildIds';

interface WildGroup {
  title: string;
  /** The kind of foe, its unit id stem, name and short tag. */
  base: MonsterBase;
  stem: string;
  name: string;
  short: string;
  /** How many come for four heroes. */
  four: number;
  /** XP for each hero on a win: about the SRD award for the group's EL at party level 4. */
  xpEach: number;
}

export const WILD: Record<WildBattle, WildGroup> = {
  // Reedwater Crossing: gnolls by the north bridge (EL 4), kobolds fishing the south bank (EL 2).
  wild_reedwater_gnolls: { title: 'Gnolls at the bridge', base: GNOLL, stem: 'gnoll', name: 'Gnoll', short: 'N', four: 3, xpEach: 300 },
  wild_reedwater_kobolds: { title: 'Kobolds by the river', base: KOBOLD, stem: 'kobold', name: 'Kobold', short: 'K', four: 5, xpEach: 150 },
  // Mirefen Marsh: dire rats in the reeds (EL 2), a giant crocodile by the hut (EL 4).
  wild_mirefen_rats: { title: 'Dire rats', base: DIRE_RAT, stem: 'rat', name: 'Dire rat', short: 'R', four: 6, xpEach: 150 },
  wild_mirefen_crocodile: { title: 'Giant crocodile', base: GIANT_CROCODILE, stem: 'croc', name: 'Giant crocodile', short: 'C', four: 1, xpEach: 400 },
  // The Sealed Ruin: skeletons in the courtyard (EL 3), ghouls by the west wall (EL 3).
  wild_ruin_skeletons: { title: 'Skeletons in the ruin', base: SKELETON, stem: 'skeleton', name: 'Skeleton', short: 'S', four: 5, xpEach: 200 },
  wild_ruin_ghouls: { title: 'Ghouls in the ruin', base: GHOUL, stem: 'ghoul', name: 'Ghoul', short: 'G', four: 2, xpEach: 250 },
  // The Old Copper Mine: kobolds in the tunnels (EL 3), fire beetles by the mine mouth (EL 2).
  wild_mine_kobolds: { title: 'Kobolds in the mine', base: KOBOLD, stem: 'kobold', name: 'Kobold', short: 'K', four: 6, xpEach: 200 },
  wild_mine_beetles: { title: 'Fire beetles', base: FIRE_BEETLE, stem: 'beetle', name: 'Giant fire beetle', short: 'B', four: 3, xpEach: 150 },
  // The Hill-Fort Approach: hobgoblins in the ring (EL 3), orcs on the road (EL 3).
  wild_hillfort_hobgoblins: { title: 'Hobgoblins at the hill fort', base: HOBGOBLIN, stem: 'hobgoblin', name: 'Hobgoblin', short: 'H', four: 4, xpEach: 200 },
  wild_hillfort_orcs: { title: 'Orcs on the road', base: ORC, stem: 'orc', name: 'Orc', short: 'O', four: 4, xpEach: 200 },
  // Bandit Woods: a wolf pack (EL 4), worgs in the clearing (EL 4).
  wild_woods_wolves: { title: 'Wolf pack', base: WOLF, stem: 'wolf', name: 'Wolf', short: 'W', four: 3, xpEach: 300 },
  wild_woods_worgs: { title: 'Worgs', base: WORG, stem: 'worg', name: 'Worg', short: 'W', four: 2, xpEach: 300 },
  // The Empty Hamlet: skeletons among the houses (EL 2), a black bear by the well (EL 2).
  wild_hamlet_skeletons: { title: 'Skeletons in the hamlet', base: SKELETON, stem: 'skeleton', name: 'Skeleton', short: 'S', four: 4, xpEach: 150 },
  wild_hamlet_bear: { title: 'Black bear', base: BLACK_BEAR, stem: 'bear', name: 'Black bear', short: 'B', four: 1, xpEach: 150 },
};

/** How many come: the four-hero size scaled by party size, Story -40 percent, Hard +1; at least 1, at most twice the size (one for a huge creature). */
export function wildCount(battleId: WildBattle, partySize: number, difficulty: Settings['difficulty']): number {
  const g = WILD[battleId];
  const n0 = Math.round((g.four * Math.min(7, Math.max(1, partySize))) / 4);
  const n = difficulty === 'story' ? Math.round(n0 * 0.6) : difficulty === 'hard' ? n0 + 1 : n0;
  // A huge creature (the crocodile) comes alone on any setting: two would be a fight the party is not ready for.
  return Math.max(1, Math.min(g.base.size === 'huge' ? 1 : g.four * 2, n));
}

/** Foe squares in the east half of the road ambush map, the first ones nearest the middle. */
const FOE_SQUARES: Pos[] = [
  ...AMBUSH_SQUARES.cutthroat, ...AMBUSH_SQUARES.thug, ...AMBUSH_SQUARES.leader, ...AMBUSH_SQUARES.archer, ...AMBUSH_SQUARES.witch,
];

/** The foes of a roaming group's fight and where they stand. A large or huge creature takes the leader's square. */
export function wildFoes(battleId: WildBattle, partySize: number, difficulty: Settings['difficulty']): Array<{ def: UnitDef; pos: Pos }> {
  const g = WILD[battleId];
  const n = wildCount(battleId, partySize, difficulty);
  const big = g.base.size === 'large' || g.base.size === 'huge';
  return Array.from({ length: n }, (_, i) => ({
    def: monster(g.base as Parameters<typeof monster>[0], `${g.stem}${i + 1}`, g.name, `${g.short}${i + 1}`),
    pos: big ? (i === 0 ? { x: 12, y: 4 } : FOE_SQUARES[i]) : FOE_SQUARES[i],
  }));
}

export const wildHeroSquares = (): Pos[] => AMBUSH_HERO_SQUARES;
