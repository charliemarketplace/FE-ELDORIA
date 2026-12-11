/**
 * Terrain for one map square. Costs follow the SRD movement rules:
 * difficult terrain costs 2 squares per square (3 for a diagonal).
 * Sources: d20srd.org Combat ("Terrain and Obstacles", "Moving diagonally"),
 * Combat Modifiers ("Concealment", "Higher ground").
 */
export type TerrainId = 'grass' | 'road' | 'forest' | 'rubble' | 'hill' | 'water' | 'wall' | 'bridge' | 'grave';

export interface Terrain {
  id: TerrainId;
  name: string;
  passable: boolean;
  /** Squares of movement to enter orthogonally. */
  cost: number;
  /** Miss chance in percent for attacks against a creature on this square (light undergrowth: 20%). */
  concealment: number;
  /** Blocks line of sight and line of effect. */
  blocksSight: boolean;
  /** +1 on melee attacks against a target on lower ground. */
  high: boolean;
}

const T = (t: Omit<Terrain, 'concealment' | 'blocksSight' | 'high'> & Partial<Terrain>): Terrain => ({
  concealment: 0,
  blocksSight: false,
  high: false,
  ...t,
});

export const TERRAIN: Record<TerrainId, Terrain> = {
  grass: T({ id: 'grass', name: 'Grass', passable: true, cost: 1 }),
  road: T({ id: 'road', name: 'Road', passable: true, cost: 1 }),
  bridge: T({ id: 'bridge', name: 'Bridge', passable: true, cost: 1 }),
  forest: T({ id: 'forest', name: 'Undergrowth', passable: true, cost: 2, concealment: 20 }),
  rubble: T({ id: 'rubble', name: 'Rubble', passable: true, cost: 2 }),
  hill: T({ id: 'hill', name: 'Hill', passable: true, cost: 2, high: true }),
  grave: T({ id: 'grave', name: 'Grave mound', passable: true, cost: 2 }),
  water: T({ id: 'water', name: 'Deep water', passable: false, cost: Infinity }),
  wall: T({ id: 'wall', name: 'Ruined wall', passable: false, cost: Infinity, blocksSight: true }),
};

/** One character per square in a map's text layout. */
export const LEGEND: Record<string, TerrainId> = {
  '.': 'grass',
  '=': 'road',
  B: 'bridge',
  T: 'forest',
  r: 'rubble',
  '^': 'hill',
  g: 'grave',
  '~': 'water',
  '#': 'wall',
};
