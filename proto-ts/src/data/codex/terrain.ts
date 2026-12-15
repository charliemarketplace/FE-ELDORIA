import type { CodexEntry } from '../../rpg/codex';

const terrain = (e: Omit<CodexEntry, 'category' | 'locked'>): CodexEntry => ({ ...e, category: 'terrain', locked: 'always-open' });

/** Battle map terrain (src/rules/terrain.ts). Always open. */
export const TERRAIN_ENTRIES: CodexEntry[] = [
  terrain({
    id: 'terrain.open-ground',
    title: 'Open ground',
    summary: 'Grass, road, stone floor, sand and burnt ground: 1 square of movement, no cover, nothing to hide behind.',
    body: [
      'Grass, roads, stone floors, sandbars and the burnt ground a fire leaves behind are open ground. Each square costs 1 square of movement.',
      'Nothing here hides you or blocks attacks.',
    ],
    keywords: ['grass', 'road', 'burnt ground', 'ash', 'plain', 'stone floor', 'flagstones', 'sandbar', 'sand'],
    see: ['rule.diagonals', 'house.fire'],
    srd: 'Combat: terrain and obstacles',
  }),
  terrain({
    id: 'terrain.undergrowth',
    title: 'Undergrowth',
    summary: 'Bushes and saplings: difficult terrain, 20% concealment, and it burns.',
    body: [
      'Light undergrowth costs 2 squares of movement to enter (3 on a diagonal).',
      'A creature standing in it has 20% concealment: attacks that hit it still miss on a d100 roll of 20 or less.',
      'Undergrowth catches fire. A fire burns for 3 rounds, can spread to the next squares, and leaves burnt ground.',
    ],
    keywords: ['bushes', 'brush', 'forest', 'trees', 'light undergrowth'],
    see: ['rule.difficult-terrain', 'rule.concealment', 'house.fire'],
    srd: 'Wilderness: forest terrain (light undergrowth)',
  }),
  terrain({
    id: 'terrain.hill',
    title: 'Hill',
    summary: 'A rise in the ground: difficult terrain, +1 on melee attacks against foes below.',
    body: [
      'Climbing a hill costs 2 squares of movement per square.',
      'From the top you get +1 on melee attacks against foes on lower ground.',
    ],
    keywords: ['hills', 'slope', 'rise'],
    see: ['rule.higher-ground', 'rule.difficult-terrain'],
    srd: 'Wilderness: hills terrain; Combat modifiers: higher ground',
  }),
  terrain({
    id: 'terrain.rubble',
    title: 'Rubble',
    summary: 'Broken stone and wood: difficult terrain.',
    body: [
      'Rubble costs 2 squares of movement per square, and you cannot take a 5-foot step through it.',
      'A smashed palisade becomes rubble. Stone fallen from a crypt roof counts as rubble too.',
    ],
    keywords: ['debris', 'broken wall', 'boulders', 'fallen stone'],
    see: ['rule.difficult-terrain', 'house.wall'],
    srd: 'Dungeons: dungeon terrain (rubble)',
  }),
  terrain({
    id: 'terrain.grave-mound',
    title: 'Grave mound',
    summary: 'A heaped grave: difficult terrain. Ghouls lurk among them.',
    body: [
      'Old grave mounds are uneven and soft. Each one costs 2 squares of movement to enter.',
      'Where there are graves, there may be ghouls.',
    ],
    keywords: ['grave', 'graves', 'graveyard', 'grave mounds'],
    see: ['rule.difficult-terrain', 'monster.ghoul', 'place.gravewatch-ford'],
    srd: 'Combat: terrain and obstacles',
  }),
  terrain({
    id: 'terrain.deep-water',
    title: 'Deep water',
    summary: 'A river too deep to wade. Nobody can enter it.',
    body: [
      'Deep water cannot be crossed on foot in battle. Find a bridge or a ford.',
      'Water does not block sight, so you can still shoot across it.',
    ],
    keywords: ['water', 'river', 'stream'],
    see: ['terrain.bridge'],
    srd: 'Wilderness: aquatic terrain',
  }),
  terrain({
    id: 'terrain.walls',
    title: 'Walls',
    summary: 'Stone walls and wooden palisades block movement and sight. A palisade can be smashed.',
    body: [
      'A wall square cannot be entered. It blocks sight and gives cover to anyone behind its corner.',
      'A stone wall is too strong to break in battle. A wooden palisade section can be smashed: hardness 5, 30 hit points, AC 3. It falls into rubble.',
    ],
    keywords: ['wall', 'stone wall', 'wooden palisade', 'palisade', 'fence'],
    see: ['rule.cover', 'rule.breaking-objects', 'house.wall', 'rule.doors'],
    srd: 'Dungeons: walls',
  }),
  terrain({
    id: 'terrain.bridge',
    title: 'Bridge',
    summary: 'A wooden bridge: open ground across water. It burns into a charred bridge.',
    body: [
      'A wooden bridge is normal ground, 1 square of movement per square. It is often the only way across a river, so it makes a choke point.',
      'Wood burns. After a fire the bridge is charred: still passable, but difficult terrain.',
    ],
    keywords: ['wooden bridge', 'charred bridge', 'crossing', 'ford'],
    see: ['terrain.deep-water', 'house.fire', 'place.gravewatch-ford'],
    srd: 'Combat: terrain and obstacles',
  }),
  terrain({
    id: 'terrain.crypt-fuel',
    title: 'Straw and carpet',
    summary: 'Dry burial straw and an old carpet in the crypt. Both burn; the straw is also difficult terrain.',
    body: [
      'Old burial straw is heaped by the crypt walls. It costs 2 squares of movement to enter.',
      'A rotted carpet runs up the middle of the crypt. It is open ground, 1 square of movement per square.',
      'Both catch fire. A fire burns for 3 rounds, can spread to the next squares, and leaves burnt ground or bare stone.',
    ],
    keywords: ['straw', 'dry straw', 'carpet', 'rotted carpet', 'grave linen'],
    see: ['house.fire', 'rule.difficult-terrain', 'place.gravewatch-crypt'],
    srd: 'Combat: terrain and obstacles',
  }),
  terrain({
    id: 'terrain.coffin-and-dais',
    title: 'Coffins and dais',
    summary: 'Stone coffins and the raised floor round a tomb: difficult terrain, +1 on melee attacks against foes below.',
    body: [
      'Climbing onto a stone coffin lid or the raised dais costs 2 squares of movement per square.',
      'From the top you get +1 on melee attacks against foes on lower ground.',
    ],
    keywords: ['coffin', 'stone coffin', 'coffins', 'dais', 'raised dais', 'tomb'],
    see: ['rule.higher-ground', 'rule.difficult-terrain', 'place.gravewatch-crypt'],
    srd: 'Dungeons: dungeon terrain; Combat modifiers: higher ground',
  }),
  terrain({
    id: 'terrain.shallow-water',
    title: 'Shallow water',
    summary: 'Water shallow enough to wade: difficult terrain.',
    body: [
      'Wading through shallow water costs 2 squares of movement per square.',
      'It does not block sight, and you cannot take a 5-foot step into it.',
    ],
    keywords: ['shallows', 'shallow water', 'wade', 'wading'],
    see: ['terrain.deep-water', 'rule.difficult-terrain', 'place.gravewatch-ford'],
    srd: 'Wilderness: aquatic terrain',
  }),
];
