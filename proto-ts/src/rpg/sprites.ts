/**
 * The twelve hero figures a new hero can pick (decision D-240). Original pixel art, drawn here as text:
 * each figure is a 16 x 16 grid built from a body, a hair style and race features, then coloured from a small palette.
 * Shown at 3x it fills one 48 px battle square. Pure data (no DOM, no Phaser): the HTML token uses spriteSvg(),
 * the scenes draw spritePixels() square by square.
 *
 * A figure carries no class: classes come after the training fight. The race is part of the figure.
 */
import type { RaceId } from './types';
import { CAST_FIGURES, PIXEL_ARTS } from './castSprites';

export const SPRITE_SIZE = 16;

/**
 * Grid letters. '.' is empty. Upper case is the shade of the lower case colour.
 * o outline, s/S skin, h/H hair, c/C clothes, t belt, b boots, w tusks and eye shine,
 * k/K a second garment (cloak, hood, hat, apron), a/A trim (sash, circlet, hem), m/M metal (armour, helm).
 */
type Px = '.' | 'o' | 's' | 'S' | 'h' | 'H' | 'c' | 'C' | 't' | 'b' | 'w' | 'k' | 'K' | 'a' | 'A' | 'm' | 'M';

/** Which way a figure looks. The field turns figures as they walk; battles show them facing down. */
export type Facing = 'down' | 'up' | 'left' | 'right';

/** Two body builds. Small folk (gnome, halfling, dwarf) have the same head on a shorter body. Rows are 16 wide. */
const BODY: Record<'medium' | 'small', { rows: string[]; headTop: number }> = {
  medium: {
    headTop: 2,
    rows: [
      '................',
      '................',
      '.....oooooo.....',
      '....osssssso....',
      '....osssssso....',
      '....osossoso....',
      '....osssssso....',
      '.....oSSSSo.....',
      '....occcccco....',
      '...occcccccco...',
      '...ocCccccCco...',
      '...osCttttCso...',
      '....oCccccCo....',
      '....occoocco....',
      '....obboobbo....',
      '.....oo..oo.....',
    ],
  },
  small: {
    headTop: 4,
    rows: [
      '................',
      '................',
      '................',
      '................',
      '.....oooooo.....',
      '....osssssso....',
      '....osssssso....',
      '....osossoso....',
      '....osssssso....',
      '.....oSSSSo.....',
      '...occcccccco...',
      '...osCttttCso...',
      '....oCccccCo....',
      '....occoocco....',
      '....obboobbo....',
      '.....oo..oo.....',
    ],
  },
};

/** An overlay: rows from `from` (head-relative: 0 is the head's top outline row). '.' keeps what is under it. */
interface Layer {
  from: number;
  rows: string[];
}

export type HairStyle = 'short' | 'long' | 'bun' | 'crest' | 'bald';
export type Feature = 'beard' | 'longBeard' | 'elfEars' | 'halfEars' | 'tusks' | 'bigNose';

const HAIR: Record<HairStyle, Layer | null> = {
  short: { from: -1, rows: ['.....oooooo.....', '....ohhhhhho....', '....oHhhhhHo....', '....oh....ho....'] },
  long: {
    from: -1,
    rows: [
      '.....oooooo.....',
      '....ohhhhhho....',
      '...ohHhhhhHho...',
      '...oh......ho...',
      '...oh......ho...',
      '...oH......Ho...',
      '...oH......Ho...',
      '...oh......ho...',
      '...oo......oo...',
    ],
  },
  bun: { from: -2, rows: ['......ohho......', '.....oohhoo.....', '....ohhhhhho....', '....oHhhhhHo....', '....oh....ho....'] },
  crest: { from: -1, rows: ['......ohho......', '.....oohhoo.....', '.......hH.......'] },
  bald: null,
};

const FEATURES: Record<Feature, Layer> = {
  beard: { from: 4, rows: ['....oh....ho....', '.....ohhhho.....', '......ohho......'] },
  longBeard: { from: 4, rows: ['....oh....ho....', '.....ohhhho.....', '.....ohHHho.....', '......ohho......', '.......oo.......'] },
  elfEars: { from: 1, rows: ['..o..........o..', '..os........so..', '...o........o...'] },
  halfEars: { from: 2, rows: ['...s........s...', '...o........o...'] },
  tusks: { from: 4, rows: ['......w..w......'] },
  bigNose: { from: 4, rows: ['.......SS.......'] },
};

export type Outfit = 'tunic' | 'robe' | 'apron' | 'armor' | 'cloak';
export type Hat = 'hood' | 'cap' | 'helm' | 'circlet';

/** Body rows from the collar down (8 rows), replacing the tunic. Same width at the shoulders so heads sit the same. */
const OUTFIT: Record<Exclude<Outfit, 'tunic'>, string[]> = {
  robe: [
    '....occaacco....',
    '...occcaaccco...',
    '...ocCcaacCco...',
    '...osCcaacCso...',
    '...oCccaaccCo...',
    '...oCccaaccCo...',
    '..oCcccaacccCo..',
    '..oAAAAAAAAAAo..',
  ],
  apron: [
    '....occcccco....',
    '...ockkkkkkco...',
    '...oCkkkkkkCo...',
    '...oskttttkso...',
    '....okkkkkko....',
    '....okKooKko....',
    '....obboobbo....',
    '.....oo..oo.....',
  ],
  armor: [
    '....ommmmmmo....',
    '...ommammmmmo...',
    '...omMmammMmo...',
    '...osMttatMso...',
    '....oMccccMo....',
    '....occoocco....',
    '....obboobbo....',
    '.....oo..oo.....',
  ],
  cloak: [
    '...okccccccko...',
    '..okkccccccKko..',
    '..okKcCccCcKko..',
    '..okKsttttsKko..',
    '..okKCccccCKko..',
    '..okKccoocckko..',
    '..ookbboobbkoo..',
    '...oooo..oooo...',
  ],
};

/** Head coverings, head-relative like hair. They go on over the hair. */
const HAT: Record<Hat, Layer> = {
  hood: {
    from: -1,
    rows: ['.....oooooo.....', '....okkkkkko....', '...okkkkkkkko...', '...okk....kko...', '...ok......ko...', '...ok......ko...', '...oKk....kKo...', '....oKkkkkKo....'],
  },
  cap: { from: -2, rows: ['......oooo......', '.....okkkko.....', '...ookkkkkkoo...', '..oKKKKKKKKKKo..', '...oooooooooo...'] },
  helm: { from: -1, rows: ['.....oooooo.....', '....ommmmmmo....', '....oMmmmmMo....', '....om....mo....', '....oM.mm.Mo....'] },
  circlet: { from: 1, rows: ['....oaaAaaao....'] },
};

export interface SpriteDef {
  id: string;
  /** What the picker says about the figure, in a few words. */
  label: string;
  race: RaceId;
  hair: HairStyle;
  features: Feature[];
  skin: string;
  hairColor: string;
  clothes: string;
  /** Body: tunic (default), robe, apron, armour or cloak. */
  outfit?: Outfit;
  hat?: Hat;
  /** Colour of the cloak, hood, hat or apron (k). */
  garment?: string;
  /** Colour of the trim: a sash, a hem, a circlet (a). */
  trim?: string;
  /** Force the short body (a child). */
  small?: boolean;
}

/** Small folk use the short body. */
const SMALL: RaceId[] = ['dwarf', 'gnome', 'halfling'];

/** Six skin tones and a grey-green for half-orcs. */
const SKIN = { fair: '#f2d2b4', peach: '#e8b48f', tan: '#c98e62', brown: '#9a6440', deep: '#6b432a', olive: '#c9a274', orc: '#8fa36a', grey: '#9aa088' };

export const SPRITES: SpriteDef[] = [
  { id: 'human-1', label: 'Human, short brown hair', race: 'human', hair: 'short', features: [], skin: SKIN.peach, hairColor: '#6b4226', clothes: '#4f86c6' },
  { id: 'human-2', label: 'Human, long black hair', race: 'human', hair: 'long', features: [], skin: SKIN.tan, hairColor: '#2a2230', clothes: '#c0503c' },
  { id: 'human-3', label: 'Human, hair in a bun', race: 'human', hair: 'bun', features: [], skin: SKIN.deep, hairColor: '#1f1a1a', clothes: '#3fb8b0' },
  { id: 'elf-1', label: 'Elf, long fair hair', race: 'elf', hair: 'long', features: ['elfEars'], skin: SKIN.fair, hairColor: '#e8d27a', clothes: '#6bbf59' },
  { id: 'elf-2', label: 'Elf, short silver hair', race: 'elf', hair: 'short', features: ['elfEars'], skin: SKIN.olive, hairColor: '#d8dce6', clothes: '#8a6fe0' },
  { id: 'halfelf-1', label: 'Half-elf, red hair in a bun', race: 'halfElf', hair: 'bun', features: ['halfEars'], skin: SKIN.peach, hairColor: '#b5492a', clothes: '#e0b84a' },
  { id: 'dwarf-1', label: 'Dwarf, bald, long red beard', race: 'dwarf', hair: 'bald', features: ['longBeard'], skin: SKIN.tan, hairColor: '#c2552b', clothes: '#5b7896' },
  { id: 'dwarf-2', label: 'Dwarf, black hair and beard', race: 'dwarf', hair: 'short', features: ['beard'], skin: SKIN.brown, hairColor: '#241c1c', clothes: '#8a5a2b' },
  { id: 'halfling-1', label: 'Halfling, curly brown hair', race: 'halfling', hair: 'short', features: [], skin: SKIN.fair, hairColor: '#8a5a2b', clothes: '#e07f3c' },
  { id: 'gnome-1', label: 'Gnome, white crest, big nose', race: 'gnome', hair: 'crest', features: ['bigNose'], skin: SKIN.peach, hairColor: '#f4f1ea', clothes: '#c46fc4' },
  { id: 'halforc-1', label: 'Half-orc, black crest, tusks', race: 'halfOrc', hair: 'crest', features: ['tusks'], skin: SKIN.orc, hairColor: '#1f1a1a', clothes: '#6d7a3a' },
  { id: 'halforc-2', label: 'Half-orc, long dark hair, tusks', race: 'halfOrc', hair: 'long', features: ['tusks'], skin: SKIN.grey, hairColor: '#5a2a2a', clothes: '#4a5568' },
];

export const spriteDef = (id: string | undefined): SpriteDef | undefined => SPRITES.find((s) => s.id === id);

/** A darker version of a #rrggbb colour (for shades). */
function shade(hex: string, f = 0.72): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** The figure as 16 rows of grid letters, looking the given way (down by default). */
export function spriteRows(def: SpriteDef, facing: Facing = 'down'): string[] {
  const small = def.small || SMALL.includes(def.race);
  const body = BODY[small ? 'small' : 'medium'];
  const grid = body.rows.map((r) => r.split('') as Px[]);
  const paint = (layer: Layer | null): void => {
    if (!layer) return;
    layer.rows.forEach((row, i) => {
      const y = body.headTop + layer.from + i;
      if (y < 0 || y >= SPRITE_SIZE) return;
      row.split('').forEach((ch, x) => {
        if (ch !== '.') grid[y][x] = ch as Px;
      });
    });
  };
  // The outfit replaces the body from the collar down (small folk lose the top rows of a long outfit).
  if (def.outfit && def.outfit !== 'tunic') {
    const full = OUTFIT[def.outfit];
    // Small folk have six body rows: drop the collar row and one torso row.
    const rows = small ? [full[1], full[3], full[4], full[5], full[6], full[7]] : full;
    const collar = SPRITE_SIZE - rows.length;
    rows.forEach((row, i) => (grid[collar + i] = row.split('') as Px[]));
  }
  const back = facing === 'up';
  // From behind: no face. The head fills with hair (or stays bare skin with no eyes when bald).
  if (back) {
    for (let y = body.headTop + 1; y <= body.headTop + 4; y++) {
      for (let x = 5; x <= 10; x++) {
        const edge = y === body.headTop + 1 || x === 5 || x === 10;
        if (def.hat === 'hood') grid[y][x] = edge ? 'K' : 'k';
        else if (def.hat === 'helm') grid[y][x] = edge ? 'M' : 'm';
        else if (def.hair === 'bald') grid[y][x] = 's';
        else grid[y][x] = edge ? 'H' : 'h';
      }
    }
  } else {
    // Beards go on before hair so long hair frames them.
    for (const f of def.features) if (f === 'beard' || f === 'longBeard' || f === 'tusks' || f === 'bigNose') paint(FEATURES[f]);
  }
  paint(HAIR[def.hair]);
  if (def.hat) paint(HAT[def.hat]);
  // Ears go on last, outside the head.
  for (const f of def.features) if (f === 'elfEars' || f === 'halfEars') paint(FEATURES[f]);
  // Looking sideways: the eyes move one square that way.
  if (facing === 'left' || facing === 'right') {
    const eyes = body.headTop + 3;
    const row = grid[eyes];
    const dx = facing === 'left' ? -1 : 1;
    const marks = [6, 9].filter((x) => row[x] === 'o');
    for (const x of marks) row[x] = 's';
    for (const x of marks) row[x + dx] = 'o';
  }
  return grid.map((r) => r.join(''));
}

/** Colour for each grid letter of this figure. */
export function spritePalette(def: SpriteDef): Record<string, string> {
  return {
    o: '#1e1a24',
    s: def.skin,
    S: shade(def.skin, 0.8),
    h: def.hairColor,
    H: shade(def.hairColor),
    c: def.clothes,
    C: shade(def.clothes),
    t: '#5a3b22',
    b: '#3a2a1e',
    w: '#f4f1ea',
    k: def.garment ?? def.clothes,
    K: shade(def.garment ?? def.clothes),
    a: def.trim ?? '#d8b24a',
    A: shade(def.trim ?? '#d8b24a'),
    m: '#a7b0bd',
    M: '#6c7480',
  };
}

/** A fixed 16 x 16 picture with its own colours: a creature or a place you talk to (src/rpg/castSprites.ts). */
export interface PixelArt {
  id: string;
  label: string;
  rows: string[];
  palette: Record<string, string>;
}

/** Any figure or picture by id: the 12 hero figures, the townsfolk and rivals, creatures and places. */
export function figureDef(id: string | undefined): SpriteDef | undefined {
  return spriteDef(id) ?? CAST_FIGURES.find((s) => s.id === id);
}

/** Every filled pixel of the figure or picture: x, y and colour. Empty for an unknown id. */
export function spritePixels(id: string, facing: Facing = 'down'): Array<{ x: number; y: number; color: string }> {
  const def = figureDef(id);
  const art = def ? null : PIXEL_ARTS[id];
  if (!def && !art) return [];
  const pal = def ? spritePalette(def) : art!.palette;
  const rows = def ? spriteRows(def, facing) : art!.rows;
  const out: Array<{ x: number; y: number; color: string }> = [];
  rows.forEach((row, y) => row.split('').forEach((ch, x) => {
    if (ch !== '.' && pal[ch]) out.push({ x, y, color: pal[ch] });
  }));
  return out;
}

/** True for a figure that can turn (a person). Creatures and places always face the viewer. */
export const canTurn = (id: string): boolean => !!figureDef(id);

const svgCache = new Map<string, string>();

/**
 * The figure as an SVG data URL (crisp at any size), for HTML tokens. Empty string for an unknown id.
 * `portrait` crops to the head and shoulders, for the dialogue face.
 */
export function spriteSvg(id: string, portrait = false): string {
  const key = `${id}|${portrait}`;
  const hit = svgCache.get(key);
  if (hit !== undefined) return hit;
  const px = spritePixels(id);
  if (!px.length) return '';
  const top = Math.min(...px.map((p) => p.y));
  const box = portrait ? `2 ${Math.max(0, top - 1)} 12 12` : '0 0 16 16';
  const rects = px.map((p) => `<rect x="${p.x}" y="${p.y}" width="1" height="1" fill="${p.color}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" shape-rendering="crispEdges">${rects}</svg>`;
  const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  svgCache.set(key, url);
  return url;
}
