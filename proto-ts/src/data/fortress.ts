/**
 * The old fortress: Act 2, The Stolen Fortress (story/quests.yaml stolen_fortress, D-340). Two battle maps, the yard
 * and the inner keep, built from the terrain the game already draws (src/rules/terrain.ts LEGEND), so they need no
 * new tile art. What each letter stands for here:
 *   . the trodden yard        , stone floor              = the road to the gate     T brush (20% concealment)
 *   # stone wall              w the goblins' palisade    + a closed door or gate    / an open door
 *   : straw bedding (burns)   x fallen stone (cost 2)    _ the cracked monster gate's stone ring, or the chief's dais
 *   ^ the watch platform      r rubble (cost 2)          c a rotted carpet (burns)
 *
 * The yard: the party comes in by the front gate in the south palisade, or by the supply door in the north-west
 * storeroom (the dying goblin's way in, story flag supply_door). The cracked monster gate stands west of the middle.
 * The outer keep's cells are in the north-east, behind a door. Goblins watch from the platform in the east.
 *
 * The inner keep: a hall with two rows of pillars, the chief's dais in the north room, cells to the west and a
 * store room to the east. The party comes in through the double doors in the south.
 *
 * Monster stat blocks are the SRD 3.5 ones in src/data/bestiary.ts (goblin, hobgoblin, worg, bugbear, ogre).
 */
import { GridMap, type Pos } from '../rules/grid';
import { BUGBEAR, type MonsterBase } from './bestiary';

export const FORTRESS_YARD = new GridMap('Fortress Yard', [
  '####################',
  '#,,:#..........#,,,#',
  '/,,,+..........+,,,#',
  '#::,#..........#,,,#',
  '#####..........#####',
  'w..................w',
  'w...xxx.....:::....w',
  'w...x__x....:::..^^w',
  'w...x__x.........^^w',
  'w....xx..........^^w',
  'w..T..........r....w',
  'w..TT.....r........w',
  'w..............T...w',
  'wwwwwwwww++wwwwwwwww',
  'TT.......==.......TT',
  'T........==........T',
]);

/** The party at the front gate: on the road south of the palisade, best first. */
export const YARD_GATE_HERO_SQUARES: Pos[] = [
  { x: 9, y: 14 }, { x: 10, y: 14 }, { x: 8, y: 14 }, { x: 11, y: 14 }, { x: 9, y: 15 }, { x: 10, y: 15 },
  { x: 7, y: 14 }, { x: 12, y: 14 }, { x: 8, y: 15 }, { x: 11, y: 15 },
];

/** The party through the supply door: in the north-west storeroom, best first. */
export const YARD_SUPPLY_HERO_SQUARES: Pos[] = [
  { x: 3, y: 2 }, { x: 2, y: 2 }, { x: 1, y: 2 }, { x: 2, y: 1 }, { x: 1, y: 1 }, { x: 3, y: 3 }, { x: 0, y: 2 },
  { x: 3, y: 1 }, { x: 2, y: 3 }, { x: 1, y: 3 },
];

/** The cracked monster gate: the stone ring west of the middle. A hero who steps onto it throws the scry tag. */
export const YARD_MONSTER_GATE: Pos[] = [{ x: 5, y: 7 }, { x: 6, y: 7 }, { x: 5, y: 8 }, { x: 6, y: 8 }];

/** The outer keep's cells, behind the door in the north-east. */
export const YARD_CELLS: Pos[] = [{ x: 16, y: 1 }, { x: 17, y: 1 }, { x: 18, y: 1 }, { x: 16, y: 2 }, { x: 17, y: 2 }, { x: 18, y: 2 }, { x: 16, y: 3 }, { x: 17, y: 3 }, { x: 18, y: 3 }];

/**
 * A hidden group (D-347): goblins asleep in the outer keep's cells, behind the north-east door. They wake when a hero
 * sees them (the door open) or when they hear the fight.
 */
export const YARD_POD_SQUARES: Pos[] = [{ x: 18, y: 1 }, { x: 18, y: 3 }];

/** Where the yard's foes stand, strongest first in each list. The bugbear sergeants hold the middle of the yard. */
export const YARD_BUGBEAR_SQUARES: Pos[] = [{ x: 10, y: 8 }, { x: 8, y: 6 }];
export const YARD_HOBGOBLIN_SQUARES: Pos[] = [{ x: 9, y: 9 }, { x: 11, y: 5 }, { x: 13, y: 9 }];
export const YARD_WORG_SQUARES: Pos[] = [{ x: 8, y: 11 }, { x: 12, y: 11 }];
/** The first three stand on the watch platform and throw javelins. */
export const YARD_GOBLIN_SQUARES: Pos[] = [
  { x: 17, y: 7 }, { x: 18, y: 8 }, { x: 17, y: 9 }, { x: 13, y: 6 }, { x: 7, y: 5 }, { x: 10, y: 3 }, { x: 14, y: 7 }, { x: 6, y: 10 },
  { x: 12, y: 2 }, { x: 15, y: 11 },
];

export const FORTRESS_KEEP = new GridMap('Inner Keep', [
  '################',
  '#,,#,,,__,,,#::#',
  '#,,+,,,__,,,+,,#',
  '#,,#,,,,,,,,#,,#',
  '####,,#,,#,,####',
  '#,,,,,,,,,,,,,,#',
  '#,,#,,,cc,,,#,,#',
  '#,,,,,,cc,,,,,,#',
  '#,,#,,,cc,,,#,,#',
  '#,,,,,,cc,,,,,,#',
  '#######//#######',
  '................',
]);

/** The party at the keep's double doors, best first. */
export const KEEP_HERO_SQUARES: Pos[] = [
  { x: 7, y: 11 }, { x: 8, y: 11 }, { x: 6, y: 11 }, { x: 9, y: 11 }, { x: 5, y: 11 }, { x: 10, y: 11 }, { x: 4, y: 11 },
  { x: 11, y: 11 }, { x: 3, y: 11 }, { x: 12, y: 11 },
];
/** The chief stands on his dais. The ogre (Large, 2 x 2) fills 9,2 to 10,3 beside him. */
export const KEEP_CHIEF_SQUARE: Pos = { x: 7, y: 1 };
export const KEEP_OGRE_SQUARE: Pos = { x: 9, y: 2 };
export const KEEP_GUARD_SQUARES: Pos[] = [{ x: 6, y: 3 }, { x: 5, y: 7 }, { x: 10, y: 7 }];
export const KEEP_GOBLIN_SQUARES: Pos[] = [{ x: 4, y: 5 }, { x: 11, y: 5 }, { x: 7, y: 5 }, { x: 14, y: 7 }, { x: 1, y: 7 }];
/** Two more hobgoblins when the keep had time to get ready (lost_boy ignored: the party searched every cell). */
export const KEEP_ALERT_SQUARES: Pos[] = [{ x: 8, y: 5 }, { x: 13, y: 5 }];
/** A hidden group (D-347): goblins asleep in the store room behind the east door, on the straw and beside it. */
export const KEEP_POD_SQUARES: Pos[] = [{ x: 14, y: 1 }, { x: 14, y: 3 }];
/** The inner keep's cells, behind the west door. */
export const KEEP_CELLS: Pos[] = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 2 }, { x: 1, y: 3 }, { x: 2, y: 3 }];

/**
 * The goblin chief. The SRD has no goblin chief, so he is an SRD Bugbear (monsters/bugbear.htm: bugbears lead goblin
 * bands) with maximum hit points for his 3 Hit Dice (3d8+3 = 27). Every other number is the SRD bugbear's.
 * src/rpg/fortress.ts scales his hit points to the party.
 */
export const GOBLIN_CHIEF: MonsterBase = { ...BUGBEAR, race: 'Bugbear', label: 'Goblin Chief (bugbear), CR 2', hp: 27 };

export const FORTRESS_MAPS: GridMap[] = [FORTRESS_YARD, FORTRESS_KEEP];
