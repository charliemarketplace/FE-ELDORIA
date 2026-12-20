/**
 * Terrain for one map square. Costs follow the SRD movement rules:
 * difficult terrain costs 2 squares per square (3 for a diagonal).
 * Sources: d20srd.org Combat ("Terrain and Obstacles", "Moving diagonally", "Cover"),
 * Combat Modifiers ("Concealment", "Higher ground"), Dungeons ("Walls", "Doors").
 */
export type TerrainId =
  | 'grass' | 'road' | 'forest' | 'rubble' | 'hill' | 'water' | 'wall' | 'bridge' | 'grave'
  | 'woodwall' | 'doorClosed' | 'doorOpen' | 'doorway' | 'ash' | 'charredBridge'
  | 'flagstone' | 'carpet' | 'coffin' | 'straw' | 'fallen' | 'dais' | 'shallows' | 'sand';

/** A breakable object square: a wooden wall section or a door. */
export interface ObjectStats {
  hp: number;
  hardness: number;
  /** SRD walls and gates: AC 3. */
  ac: number;
  /** Terrain left when the object is broken. */
  breaksTo: TerrainId;
}

export interface Terrain {
  id: TerrainId;
  name: string;
  passable: boolean;
  /** Squares of movement to enter orthogonally. */
  cost: number;
  /** Miss chance in percent for attacks against a creature on this square (light undergrowth: 20%). */
  concealment: number;
  /** Blocks line of sight and line of effect, so it gives cover. */
  blocksSight: boolean;
  /** +1 on melee attacks against a target on lower ground. */
  high: boolean;
  /** Catches fire (house rule HR-FIRE). */
  flammable: boolean;
  /** Terrain left when a fire on this square burns out. */
  burnsTo?: TerrainId;
  /** Breakable object (house rule HR-WALL gives the per-square values). */
  object?: ObjectStats;
  /** Doors: a closed door opens as a move action; an open door closes again. */
  door?: 'closed' | 'open';
}

const T = (t: Pick<Terrain, 'id' | 'name' | 'passable' | 'cost'> & Partial<Terrain>): Terrain => ({
  concealment: 0,
  blocksSight: false,
  high: false,
  flammable: false,
  ...t,
});

export const TERRAIN: Record<TerrainId, Terrain> = {
  grass: T({ id: 'grass', name: 'Grass', passable: true, cost: 1 }),
  road: T({ id: 'road', name: 'Road', passable: true, cost: 1 }),
  bridge: T({ id: 'bridge', name: 'Wooden bridge', passable: true, cost: 1, flammable: true, burnsTo: 'charredBridge' }),
  charredBridge: T({ id: 'charredBridge', name: 'Charred bridge', passable: true, cost: 2 }),
  forest: T({ id: 'forest', name: 'Undergrowth', passable: true, cost: 2, concealment: 20, flammable: true, burnsTo: 'ash' }),
  ash: T({ id: 'ash', name: 'Burnt ground', passable: true, cost: 1 }),
  rubble: T({ id: 'rubble', name: 'Rubble', passable: true, cost: 2 }),
  hill: T({ id: 'hill', name: 'Hill', passable: true, cost: 2, high: true }),
  grave: T({ id: 'grave', name: 'Grave mound', passable: true, cost: 2 }),
  water: T({ id: 'water', name: 'Deep water', passable: false, cost: Infinity }),
  wall: T({ id: 'wall', name: 'Stone wall', passable: false, cost: Infinity, blocksSight: true }),
  // SRD wooden wall: hardness 5, 60 hp per 10-ft. section. HR-WALL: 30 hp per 5-ft. square.
  woodwall: T({ id: 'woodwall', name: 'Wooden palisade', passable: false, cost: Infinity, blocksSight: true,
    object: { hp: 30, hardness: 5, ac: 3, breaksTo: 'rubble' } }),
  // SRD good wooden door: hardness 5, 15 hp.
  doorClosed: T({ id: 'doorClosed', name: 'Closed door', passable: false, cost: Infinity, blocksSight: true, door: 'closed',
    object: { hp: 15, hardness: 5, ac: 3, breaksTo: 'doorway' } }),
  doorOpen: T({ id: 'doorOpen', name: 'Open door', passable: true, cost: 1, door: 'open' }),
  doorway: T({ id: 'doorway', name: 'Broken door', passable: true, cost: 1 }),
  // Crypt ground (Gravewatch Crypt).
  flagstone: T({ id: 'flagstone', name: 'Stone floor', passable: true, cost: 1 }),
  // The rotted red runner up the crypt nave. Open ground, but old wool burns (HR-FIRE).
  carpet: T({ id: 'carpet', name: 'Rotted carpet', passable: true, cost: 1, flammable: true, burnsTo: 'flagstone' }),
  // A waist-high stone coffin: climbing onto the lid costs 2 squares, and from the top you have higher ground.
  coffin: T({ id: 'coffin', name: 'Stone coffin', passable: true, cost: 2, high: true }),
  // Old burial straw and grave linen heaped by the walls: hard to wade through, and it burns (HR-FIRE).
  straw: T({ id: 'straw', name: 'Dry straw', passable: true, cost: 2, flammable: true, burnsTo: 'ash' }),
  // Stone fallen from the crypt roof: dungeon rubble, as the SRD counts it.
  fallen: T({ id: 'fallen', name: 'Fallen stone', passable: true, cost: 2 }),
  // The raised floor round a tomb: a step up, so climbing it costs 2 squares and it gives higher ground.
  dais: T({ id: 'dais', name: 'Raised dais', passable: true, cost: 2, high: true }),
  // River ground (Ford Shallows). SRD: shallow water is difficult terrain.
  shallows: T({ id: 'shallows', name: 'Shallow water', passable: true, cost: 2 }),
  sand: T({ id: 'sand', name: 'Sandbar', passable: true, cost: 1 }),
};

/**
 * HR-WEB-ANCHOR (D-337): what a web can hang from. SRD Web needs "two or more solid and diametrically opposed points":
 * walls, closed doors and palisades, the trees of an undergrowth square, and stone coffins.
 */
export function isWebAnchor(t: Terrain): boolean {
  return t.blocksSight || t.id === 'forest' || t.id === 'coffin';
}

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
  w: 'woodwall',
  '+': 'doorClosed',
  '/': 'doorOpen',
  ',': 'flagstone',
  c: 'carpet',
  S: 'coffin',
  ':': 'straw',
  x: 'fallen',
  _: 'dais',
  s: 'shallows',
  a: 'sand',
  // Ash: what burnt ground turns into, and the cinder floor of trial floor 4 (src/data/depths.ts EMBER_RIFT).
  h: 'ash',
};
