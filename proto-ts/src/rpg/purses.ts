/**
 * What foes carry (D-354). A foe with a purse leaves its body on the battle map when it falls, with a loot bag on it;
 * a hero who steps on the bag, or takes it from the next square, gets the purse. A foe with no purse fades out.
 *
 * Bandits carry the gold that the road fights used to pay out at the end (their old victory gold, about 80, 140 and
 * 220 for four heroes), now spread over the band: a bigger band carries more. The hedge witch and the leader each
 * carry a healing potion. Goblins carry a few coins and the goblin chief his hoard money and a potion. Beasts,
 * vermin and the undead carry nothing.
 *
 * Pure: no DOM, no Phaser. Tests: tests/loot-bags.test.ts.
 */
import type { Setup } from '../rules/battle';
import type { UnitDef } from '../rules/units';
import { lootText } from './loot';
import { WILD_BATTLE_IDS } from './wildIds';

interface Purse {
  gold: number;
  items?: Record<string, number>;
}

/** By the unit id's stem (the bandit kinds of src/rpg/bandits.ts, the fortress foes of src/rpg/fortress.ts). */
const PURSES: Record<string, Purse> = {
  leader: { gold: 30, items: { potionCureLight: 1 } },
  witch: { gold: 20, items: { potionCureLight: 1 } },
  thug: { gold: 12 },
  cutthroat: { gold: 8 },
  archer: { gold: 8 },
  goblin_chief: { gold: 60, items: { potionCureModerate: 1 } },
  goblin: { gold: 3 },
  cellgob: { gold: 3 },
  storegob: { gold: 3 },
  hobgoblin: { gold: 6 },
  guard: { gold: 6 },
  alarm: { gold: 6 },
  sergeant: { gold: 10 },
  bugbear: { gold: 10 },
  // Roaming groups (D-355): the humanoids carry a little; beasts and the undead carry nothing.
  kobold: { gold: 2 },
  gnoll: { gold: 5 },
  orc: { gold: 6 },
};

/** Battles whose foes carry purses. Other fights (the ford, the crypt, the arenas, the trial floors) leave no bags. */
const WITH_PURSES: readonly string[] = ['bandits_north_road', 'bandits_approach', 'bandits_fortress_road', 'fortress_yard', 'fortress_keep', ...WILD_BATTLE_IDS];

/** The purse a foe carries in this battle, or undefined. */
export function purseFor(battleId: string, def: UnitDef): Setup['purse'] {
  if (!WITH_PURSES.includes(battleId)) return undefined;
  const stem = def.id.replace(/\d+$/, '');
  const p = PURSES[stem];
  if (!p) return undefined;
  return { gold: p.gold, items: { ...(p.items ?? {}) }, text: lootText(p.gold, p.items) };
}
