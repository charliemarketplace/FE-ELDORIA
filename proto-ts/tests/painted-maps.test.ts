import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { MARKET_SQUARE } from '../src/data/arenas';
import { FORD_SHALLOWS, GRAVEWATCH_CRYPT, GRAVEWATCH_FORD } from '../src/data/maps';
import { OWL_ROOST } from '../src/rpg/arenas';
import { loadWorld } from '../src/world/load';

vi.mock('phaser', () => ({ default: {} }));
const { paintedMapFor, paintingFile } = await import('../src/game/paintedMap');

const dir = new URL('../public/maps/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('maps.json', dir), 'utf8')) as Record<string, { kind: string; name: string; file: string; small: string; rows: string[] }>;

/** WebP image size, from a lossy (VP8) or extended (VP8X) header. */
function webpSize(file: URL): [number, number] {
  const b = readFileSync(file);
  expect(b.toString('ascii', 0, 4)).toBe('RIFF');
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  expect(chunk).toBe('VP8 ');
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe('painted map layers', () => {
  it('paint the five battle maps and the town field, each from the layout the game uses', () => {
    const want: Record<string, string[]> = {
      'Gravewatch Ford': GRAVEWATCH_FORD.rows,
      'Gravewatch Crypt': GRAVEWATCH_CRYPT.rows,
      'Ford Shallows': FORD_SHALLOWS.rows,
      'Market Square': MARKET_SQUARE.rows,
      'Owl Roost': OWL_ROOST.rows,
      eldoria_market: loadWorld().maps.eldoria_market.tiles,
    };
    for (const [name, rows] of Object.entries(want)) {
      const p = paintedMapFor(name === 'eldoria_market' ? 'field' : 'battle', name);
      expect(p, name).not.toBeNull();
      expect(p!.map.rows, name).toEqual(rows);
    }
  });

  it('has both image sizes for every painting, at 128 and 64 px a square', () => {
    for (const m of Object.values(index)) {
      const w = m.rows[0].length, h = m.rows.length;
      for (const [file, px] of [[m.file, 128], [m.small, 64]] as const) {
        const url = new URL(file, dir);
        expect(existsSync(url), file).toBe(true);
        expect(webpSize(url), file).toEqual([w * px, h * px]);
      }
    }
  });

  it('gives high-density screens the full-size image', () => {
    const m = Object.values(index)[0] as Parameters<typeof paintingFile>[0];
    expect(paintingFile(m, 3)).toBe(m.file);
    expect(paintingFile(m, 1)).toBe(m.small);
  });

  it('has no painting for a map it was not made for', () => {
    expect(paintedMapFor('battle', 'Some clip arena')).toBeNull();
  });
});
