import { GridMap } from '../rules/grid';
import { DEPTHS_MAPS } from './depths';
import { FORTRESS_MAPS } from './fortress';
import { ROAD_AMBUSH } from './bandits';

/**
 * Bridge at Gravewatch Ford. Original test map for the prototype.
 * Legend: . grass  = road  B bridge  T undergrowth  r rubble  ^ hill  g grave mound  ~ deep water  # ruined wall
 *         w wooden palisade (breakable)  + closed door  / open door
 * The graveyard on the east bank has a palisade on column 11 with a door at 11,3.
 * The ferryman's shed on the west bank (walls at columns 0-2, rows 8-10) has a door at 2,9, one move from the Haterades' start.
 */
export const GRAVEWATCH_FORD = new GridMap('Gravewatch Ford', [
  'TTT....~~..w#g.g',
  'TT.....~~..##..g',
  'T..^^..~~..wr.g#',
  '..^^^..~~..+..g.',
  '....r..~~..wrg.T',
  '=======BB=======',
  '...T...~~..T...T',
  '..TT...~~..TT...',
  '###....~~...#..r',
  '#.+....~~..#....',
  '###....~~......T',
  '^^.....~~....TTT',
]);

/**
 * The crypt under the Gravewatch graveyard, where the mummy wakes (field battle gravewatch_crypt).
 * Legend: , stone floor  c rotted carpet (burns)  # wall or pillar  S stone coffin (high ground)
 *         _ raised dais (high ground)  : dry burial straw (burns)  x fallen stone  + closed door
 * The party comes down the stair in the south (rows 10-11). The mummy stands on the dais in the north, in front of
 * its open coffin at 7,1. A stone screen crosses the nave. Its two-square arch is a straight lane from the stair to the
 * dais: a hero who stands in the lane meets the mummy's despair, and a hero who steps aside behind the screen does not.
 * The arch also makes the party come at it a few at a time. A carpet runs from the stair to the dais and straw lies
 * heaped in the corners: both burn, so fire is a weapon and a risk. Fallen stone half blocks the west aisle. The east
 * aisle is a dead end until a hero opens the door at 12,4, which leads round to the dais.
 */
export const GRAVEWATCH_CRYPT = new GridMap('Gravewatch Crypt', [
  '###############',
  '#:,,___S___,,:#',
  '#,,,_______,,:#',
  '#S,,,,,c,,,,,,#',
  '#,,#,,,c,,,#+##',
  '#S,,,,,c,,,#,S#',
  '#S,####c,###,S#',
  '#xxxx,,c,,,,,S#',
  '#,x#,,,c,,,#,S#',
  '#xxx,,,c,,,,::#',
  '####,,,c,,,####',
  '####:,,c,,,####',
]);
/** Where the party stands in the crypt, best first: the foot of the stair. */
export const CRYPT_HERO_SQUARES = [
  { x: 6, y: 10 }, { x: 8, y: 10 }, { x: 5, y: 10 }, { x: 9, y: 10 }, { x: 7, y: 11 }, { x: 4, y: 11 }, { x: 10, y: 11 },
];
/** The mummy's square, on the dais in front of its coffin. */
export const CRYPT_MUMMY_SQUARE = { x: 7, y: 2 };

/**
 * The shallows below the Gravewatch bridge, where the Haterades train new recruits (field battle training).
 * Legend: ~ deep water  s shallow water (difficult)  a sandbar  = the ford road  T undergrowth  ^ hill  r rubble
 * The ford: the road crosses the river on one row of firm ground, with shallow water on each side of it between two
 * sandbars. Deep water above and below means the road and the shallows are the only way across, so the fight teaches
 * a choke point, difficult terrain, cover in the brush and high ground on the west bank's hill in a few turns.
 */
export const FORD_SHALLOWS = new GridMap('Ford Shallows', [
  'TT.^^~~~..TT',
  'T..^.~~~...T',
  '^^T.a~~~a.rT',
  '....asssa...',
  '============',
  '...Tasssa.TT',
  '..TT.~~~..T.',
  'T....~~~.rTT',
]);
/** Where the training party stands (west bank) and where the beetles wait (east bank), best first. */
export const SHALLOWS_HERO_SQUARES = [{ x: 2, y: 4 }, { x: 3, y: 3 }, { x: 3, y: 5 }, { x: 1, y: 3 }, { x: 1, y: 5 }, { x: 2, y: 2 }, { x: 0, y: 4 }];
export const SHALLOWS_FOE_SQUARES = [{ x: 10, y: 3 }, { x: 9, y: 5 }, { x: 9, y: 1 }];

/** Every map in the game. The map test checks each one square by square. */
export const MAPS: GridMap[] = [GRAVEWATCH_FORD, GRAVEWATCH_CRYPT, FORD_SHALLOWS, ...DEPTHS_MAPS, ...FORTRESS_MAPS, ROAD_AMBUSH];
