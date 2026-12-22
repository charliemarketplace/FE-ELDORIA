/**
 * Act 2, The Stolen Fortress (story/quests.yaml stolen_fortress, D-340): the two fights in the old fortress, the yard
 * and the inner keep. The maps are in src/data/fortress.ts and the story of each fight in story/maps/fortress-yard.yaml
 * and story/maps/fortress-keep.yaml. src/rpg/battles.ts builds the battles from what is here.
 *
 * Story map actions that battle_start queues change the fight:
 * - enter_by_supply_door: the party comes in through the north-west storeroom (the dying goblin's way in). Most of
 *   the yard's goblins face the front gate and hold their places until a hero comes close.
 * - keep_alerted: the party searched every cell for the boy's mother (lost_boy ignored), so the inner keep had time
 *   to get ready. Two more hobgoblins come, and the ogre is awake.
 * - whereza_joins: Whereza Mamama, a young sorcerer, fights beside the party as a guest (story flag whereza).
 *
 * Pure: no DOM, no Phaser. Tests: tests/fortress.test.ts, tests/fortress.balance.test.ts.
 */
import { BUGBEAR, GOBLIN, HOBGOBLIN, OGRE, WORG, type MonsterBase } from '../data/bestiary';
import {
  GOBLIN_CHIEF, KEEP_ALERT_SQUARES, KEEP_CHIEF_SQUARE, KEEP_GOBLIN_SQUARES, KEEP_GUARD_SQUARES, KEEP_HERO_SQUARES, KEEP_POD_SQUARES, YARD_POD_SQUARES, KEEP_OGRE_SQUARE,
  YARD_BUGBEAR_SQUARES, YARD_GATE_HERO_SQUARES, YARD_GOBLIN_SQUARES, YARD_HOBGOBLIN_SQUARES, YARD_SUPPLY_HERO_SQUARES, YARD_WORG_SQUARES,
} from '../data/fortress';
import { monster } from '../data/roster';
import type { Pos } from '../rules/grid';
import type { UnitDef } from '../rules/units';
import { newCharacter, toUnitDef } from './character';
import type { Settings } from './types';

export const FORTRESS_BATTLES = ['fortress_yard', 'fortress_keep'] as const;
export const isFortress = (battleId: string): boolean => (FORTRESS_BATTLES as readonly string[]).includes(battleId);

type Foe = { def: UnitDef; pos: Pos; pod?: string };

/**
 * How many of a group come: `base` for seven heroes, scaled by party size like the ford (D-012). Story takes off
 * 40 percent, Hard adds `hardExtra`. Always 1 to `max`. The same rule as the trial floors (trialCount).
 */
export function fortressCount(base: number, partySize: number, difficulty: Settings['difficulty'], max: number, hardExtra = 1): number {
  const n0 = Math.round((base * Math.min(7, Math.max(1, partySize))) / 7);
  const n = difficulty === 'story' ? Math.round(n0 * 0.6) : difficulty === 'hard' ? n0 + hardExtra : n0;
  return Math.max(1, Math.min(max, n));
}

const many = (base: typeof GOBLIN, prefix: string, name: string, short: string, squares: Pos[], n: number, extra: Partial<UnitDef> = {}): Foe[] =>
  squares.slice(0, n).map((pos, i) => ({ def: { ...monster(base, `${prefix}${i + 1}`, name, `${short}${i + 1}`), ...extra }, pos }));

/** Where the party starts in a fortress fight, best first. */
export function fortressHeroSquares(battleId: string, mapActions: readonly string[] = []): Pos[] {
  if (battleId === 'fortress_keep') return KEEP_HERO_SQUARES;
  return mapActions.includes('enter_by_supply_door') ? YARD_SUPPLY_HERO_SQUARES : YARD_GATE_HERO_SQUARES;
}

/**
 * The yard: goblins (three on the watch platform), hobgoblins, two bugbear sergeants in the middle and the worgs at
 * the gate. Through the supply
 * door the party comes in behind them: every goblin and hobgoblin holds its place until a hero is within 4 squares
 * or it is hurt, and the worgs within 6.
 */
function yardFoes(partySize: number, difficulty: Settings['difficulty'], mapActions: readonly string[]): Foe[] {
  const quiet = mapActions.includes('enter_by_supply_door');
  const hold = (n: number): Partial<UnitDef> => (quiet ? { guardsWithin: n } : {});
  return [
    ...many(BUGBEAR, 'sergeant', 'Bugbear', 'S', YARD_BUGBEAR_SQUARES, fortressCount(3, partySize, difficulty, 2), hold(4)),
    ...many(HOBGOBLIN, 'hobgoblin', 'Hobgoblin', 'H', YARD_HOBGOBLIN_SQUARES, fortressCount(3, partySize, difficulty, 3), hold(4)),
    ...many(WORG, 'worg', 'Worg', 'W', YARD_WORG_SQUARES, difficulty === 'story' || partySize < 4 ? 1 : 2, hold(6)),
    ...many(GOBLIN, 'goblin', 'Goblin', 'G', YARD_GOBLIN_SQUARES, fortressCount(9, partySize, difficulty, 10, 2), hold(4)),
    ...podOf(GOBLIN, 'cellgob', 'C', YARD_POD_SQUARES, 'outer_cells', difficulty, hold(4)),
  ];
}

/**
 * The goblin chief's hit points for a party: his 27 at four heroes, scaled with the party's size like the mummy
 * (D-262, the square of the size), so a bigger party does not drop him in one round. Story takes off a third.
 */
export function chiefHp(partySize: number, difficulty: Settings['difficulty']): number {
  const share = Math.min(7, Math.max(1, partySize)) / 4;
  const hp = GOBLIN_CHIEF.hp * (difficulty === 'hard' ? share * 1.25 : share) * (difficulty === 'story' ? 0.66 : 1);
  return Math.max(16, Math.round(hp));
}

/**
 * The inner keep: the chief on his dais, the ogre beside him (Large, 2 x 2, reach 10 ft.), bugbear and hobgoblin
 * guards, and goblins in the hall. The ogre sleeps by the dais until a hero comes within 3 squares, unless the keep
 * was alerted.
 */
function keepFoes(partySize: number, difficulty: Settings['difficulty'], mapActions: readonly string[]): Foe[] {
  const alerted = mapActions.includes('keep_alerted');
  const chief: UnitDef = { ...monster(GOBLIN_CHIEF, 'goblin_chief', 'Goblin Chief', 'GC'), hp: chiefHp(partySize, difficulty), guardsWithin: alerted ? undefined : 5 };
  // On Story the ogre is underfed: about two thirds of its hit points.
  const ogre: UnitDef = { ...monster(OGRE, 'ogre', 'Ogre', 'O'), guardsWithin: alerted ? undefined : 3, ...(difficulty === 'story' ? { hp: 20 } : {}) };
  const guards = KEEP_GUARD_SQUARES.slice(0, fortressCount(3, partySize, difficulty, 3)).map((pos, i) => ({
    def: i === 0 ? monster(BUGBEAR, 'bugbear1', 'Bugbear', 'B1') : monster(HOBGOBLIN, `guard${i}`, 'Hobgoblin', `H${i}`),
    pos,
  }));
  return [
    { def: chief, pos: KEEP_CHIEF_SQUARE },
    { def: ogre, pos: KEEP_OGRE_SQUARE },
    ...guards,
    ...many(GOBLIN, 'goblin', 'Goblin', 'G', KEEP_GOBLIN_SQUARES, fortressCount(5, partySize, difficulty, 5)),
    ...(alerted ? many(HOBGOBLIN, 'alarm', 'Hobgoblin', 'A', KEEP_ALERT_SQUARES, 2) : []),
    ...podOf(GOBLIN, 'storegob', 'R', KEEP_POD_SQUARES, 'store_room', difficulty),
  ];
}

/** A hidden group (D-347): goblins asleep behind a door, two of them (one on Story). */
function podOf(base: MonsterBase, id: string, tag: string, squares: Pos[], pod: string, difficulty: Settings['difficulty'], extra: Partial<UnitDef> = {}): Foe[] {
  return squares.slice(0, difficulty === 'story' ? 1 : 2).map((pos, i) => ({ def: { ...monster(base, `${id}${i + 1}`, 'Goblin', `${tag}${i + 1}`), ...extra }, pos, pod }));
}

/** The foes of a fortress fight. */
export function fortressFoes(battleId: string, partySize: number, difficulty: Settings['difficulty'], mapActions: readonly string[] = []): Foe[] {
  return battleId === 'fortress_keep' ? keepFoes(partySize, difficulty, mapActions) : yardFoes(partySize, difficulty, mapActions);
}

/** Whereza's unit id in battle. src/rpg/castSprites.ts draws him with the lost boy's figure. */
export const WHEREZA_ID = 'whereza';

/**
 * Whereza Mamama as a guest unit (story flag whereza joined, map action whereza_joins). The lore makes him a young
 * sorcerer of the Mamama clan who casts his spells silent and still. Here he is a 6th-level human sorcerer with a
 * child's strength and a strong Charisma: few hit points and the sorcerer's battle spells for his level
 * (src/rpg/character.ts castSpells). He is not a party member: no XP, and his hit points and spells are not kept
 * after the fight (applyBattleResult matches party members only).
 */
export function wherezaDef(): UnitDef {
  const c = newCharacter({
    name: 'Whereza Mamama', id: WHEREZA_ID, race: 'human', cls: 'sorcerer', level: 6, method: 'rolled',
    base: { str: 6, dex: 14, con: 10, int: 12, wis: 10, cha: 18 }, role: 'caster',
    look: { color: '#6fb7ff', shape: 'circle', sprite: 'npc-lost-boy' },
  });
  return { ...toUnitDef(c, {}, { practice: true }), id: WHEREZA_ID, name: 'Whereza', short: 'Wz' };
}

/** Battle log lines when a fortress fight starts. */
export function fortressStartLines(battleId: string, mapActions: readonly string[] = []): string[] {
  const lines: string[] = [];
  if (battleId === 'fortress_yard') {
    lines.push(mapActions.includes('enter_by_supply_door')
      ? 'The supply door opens into a storeroom that smells of old grain. Out in the yard, the goblins are watching the front gate.'
      : 'The front gate is barred from inside. On the platform by the east wall, goblins shout and point.');
    lines.push('West of the middle of the yard stands a ring of black stone, cracked through. Frost lies on it.');
  } else {
    lines.push(mapActions.includes('keep_alerted')
      ? 'The hall is lit and the goblins are ready. The ogre stands by the dais with its club.'
      : 'The hall is dim. The chief sits on his dais, and the ogre sleeps on the floor beside him.');
  }
  if (mapActions.includes('whereza_joins')) lines.push('Whereza stays close behind the party.');
  return lines;
}

/** Result window lines after a fortress fight, after the XP line (aftermath adds it from the story map). */
export function fortressResultLines(battleId: string, won: boolean): string[] {
  if (!won) {
    return battleId === 'fortress_keep'
      ? ['The party falls back through the keep doors and holds the yard until the goblins stop chasing.', 'Rest at the camp on the road, then go back in.']
      : ['The party falls back down the road. The goblins do not follow past the trees.', 'Rest at the camp on the road, then try again.'];
  }
  return battleId === 'fortress_keep'
    ? ['The chief is down, and the last goblins run for the hills.']
    : ['The yard is clear. The doors of the inner keep are shut.'];
}
