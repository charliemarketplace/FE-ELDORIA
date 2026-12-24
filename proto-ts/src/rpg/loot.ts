/**
 * Chests on battle maps (D-348). Each field battle can list chests: a square, gold and items. The rules
 * (src/rules/battle.ts LootSpot) know only the square and what it holds; this file names the contents for the log
 * and the result window. When the last foe falls with chests still closed, the free sweep begins: the heroes take
 * their turns with no foes left and open the chests; a hero who walks onto an EXIT square leaves the field (D-354).
 * Loot bags on fallen foes come from src/rpg/purses.ts.
 *
 * Squares stand in rooms and corners off the straight line to the foes, so a chest rewards a look round the map.
 *
 * Early gear (D-349): the first chests hold the armor and bows a starting party lacks, one step above the starting
 * kits (src/rpg/items.ts STARTING_KITS): a chain shirt and a longbow at the ford, a breastplate and a heavy crossbow
 * in the crypt, banded mail in the fortress yard. Mundane gear only: magic comes from rune work (D-346).
 * Pure: no DOM, no Phaser. Tests: tests/loot.test.ts.
 */
import type { LootSpot } from '../rules/battle';
import type { Pos } from '../rules/grid';
import { item } from './items';

interface Chest {
  pos: Pos;
  gold: number;
  items?: Record<string, number>;
}

/** The chests of each field battle, by battle id. */
export const BATTLE_LOOT: Record<string, Chest[]> = {
  // Gravewatch Ford: the ferryman's shed on the west bank (door at 2,9), and the graveyard's north corner on the east bank.
  gravewatch_ford: [
    { pos: { x: 1, y: 9 }, gold: 120, items: { potionCureLight: 1, chainShirt: 1 } },
    { pos: { x: 14, y: 1 }, gold: 80, items: { alchemistsFire: 2, longbow: 1 } },
  ],
  // Gravewatch Crypt: the east aisle behind the door at 12,4, and the nook behind the fallen stone in the west.
  gravewatch_crypt: [
    { pos: { x: 12, y: 8 }, gold: 250, items: { scrollAcidArrow: 1, breastplate: 1 } },
    { pos: { x: 1, y: 8 }, gold: 150, items: { potionCureLight: 2, heavyCrossbow: 1 } },
  ],
  // The fortress yard: the north-west storeroom and the outer keep's cells in the north-east.
  fortress_yard: [
    { pos: { x: 1, y: 3 }, gold: 250, items: { potionCureLight: 2, bandedMail: 1 } },
    { pos: { x: 17, y: 3 }, gold: 300, items: { scrollAcidArrow: 1 } },
  ],
  // The inner keep: the store room behind the east door, and the cells behind the west door.
  fortress_keep: [
    { pos: { x: 14, y: 2 }, gold: 500, items: { potionCureLight: 2, alchemistsFire: 2 } },
    { pos: { x: 1, y: 1 }, gold: 300, items: { scrollAcidArrow: 1 } },
  ],
};

/** "45 gp, 2 Potions of Cure Light Wounds and an Alchemist's Fire" style text, short. */
export function lootText(gold: number, items: Record<string, number> = {}): string {
  const parts = [...(gold > 0 ? [`${gold} gp`] : []), ...Object.entries(items).filter(([, n]) => n > 0).map(([id, n]) => (n > 1 ? `${n} x ${item(id).name}` : item(id).name))];
  if (!parts.length) return 'nothing';
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The chests of a battle as the rules take them. None for a battle without chests. */
export function lootFor(battleId: string): LootSpot[] {
  return (BATTLE_LOOT[battleId] ?? []).map((c, i) => ({
    id: `${battleId}-chest${i + 1}`, pos: c.pos, gold: c.gold, items: { ...(c.items ?? {}) }, text: lootText(c.gold, c.items),
  }));
}

/**
 * What the opened chests and taken loot bags (D-354) add to the party. `spots` counts every chest and loot bag of the
 * fight. Returns the result window line, or null.
 */
export function lootLine(taken: { gold: number; items: Record<string, number>; text: string[] }, spots: number): string | null {
  if (!taken.text.length) return spots ? `${spots} ${spots === 1 ? 'chest or loot bag was' : 'chests or loot bags were'} left behind.` : null;
  const left = spots - taken.text.length;
  return `From the loot: ${lootText(taken.gold, taken.items)}.${left > 0 ? ` ${left} left behind.` : ''}`;
}
