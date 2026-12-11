import { GridMap } from '../rules/grid';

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

/** Every map in the game. The map test checks each one square by square. */
export const MAPS: GridMap[] = [GRAVEWATCH_FORD];
