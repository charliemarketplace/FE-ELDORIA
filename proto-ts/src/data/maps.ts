import { GridMap } from '../rules/grid';

/**
 * Bridge at Gravewatch Ford. Original test map for the prototype.
 * Legend: . grass  = road  B bridge  T undergrowth  r rubble  ^ hill  g grave mound  ~ deep water  # ruined wall
 */
export const GRAVEWATCH_FORD = new GridMap('Gravewatch Ford', [
  'TTT....~~...#g.g',
  'TT.....~~..##..g',
  'T..^^..~~...r.g#',
  '..^^^..~~..g..g.',
  '....r..~~...rg.T',
  '=======BB=======',
  '...T...~~..T...T',
  '..TT...~~..TT...',
  '.TT....~~...#..r',
  '.......~~..#....',
  '..r....~~......T',
  '^^.....~~....TTT',
]);
