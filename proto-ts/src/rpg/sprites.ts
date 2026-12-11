/**
 * The twelve hero figures a new hero can pick (decision D-240). Original pixel art, drawn here as text:
 * each figure is a 16 x 16 grid built from a body, a hair style and race features, then coloured from a small palette.
 * Shown at 3x it fills one 48 px battle square. Pure data (no DOM, no Phaser): the HTML token uses spriteSvg(),
 * the scenes draw spritePixels() square by square.
 *
 * A figure carries no class: classes come after the training fight. The race is part of the figure.
 */
import type { RaceId } from './types';

export const SPRITE_SIZE = 16;

/**
 * Grid letters. '.' is empty. Upper case is the shade of the lower case colour.
 * o outline, s/S skin, h/H hair, c/C clothes, t belt, b boots, w tusks and eye shine.
 */
type Px = '.' | 'o' | 's' | 'S' | 'h' | 'H' | 'c' | 'C' | 't' | 'b' | 'w';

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

/** The figure as 16 rows of grid letters. */
export function spriteRows(def: SpriteDef): string[] {
  const body = BODY[SMALL.includes(def.race) ? 'small' : 'medium'];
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
  // Beards go on before hair so long hair frames them; ears go on last, outside the head.
  for (const f of def.features) if (f === 'beard' || f === 'longBeard' || f === 'tusks' || f === 'bigNose') paint(FEATURES[f]);
  paint(HAIR[def.hair]);
  for (const f of def.features) if (f === 'elfEars' || f === 'halfEars') paint(FEATURES[f]);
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
  };
}

/** Every filled pixel of the figure: x, y and colour. */
export function spritePixels(id: string): Array<{ x: number; y: number; color: string }> {
  const def = spriteDef(id);
  if (!def) return [];
  const pal = spritePalette(def);
  const out: Array<{ x: number; y: number; color: string }> = [];
  spriteRows(def).forEach((row, y) => row.split('').forEach((ch, x) => {
    if (ch !== '.') out.push({ x, y, color: pal[ch] });
  }));
  return out;
}

const svgCache = new Map<string, string>();

/** The figure as an SVG data URL (crisp at any size), for HTML tokens. Empty string for an unknown id. */
export function spriteSvg(id: string): string {
  const hit = svgCache.get(id);
  if (hit !== undefined) return hit;
  const px = spritePixels(id);
  if (!px.length) return '';
  const rects = px.map((p) => `<rect x="${p.x}" y="${p.y}" width="1" height="1" fill="${p.color}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${rects}</svg>`;
  const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  svgCache.set(id, url);
  return url;
}
