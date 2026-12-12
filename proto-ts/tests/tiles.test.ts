import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { TERRAIN } from '../src/rules/terrain';
import { TERRAINS } from '../src/world/types';

vi.mock('phaser', () => ({ default: {} }));
const { pickTile } = await import('../src/game/tiles');

const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/tiles/${f}`, import.meta.url), 'utf8'));
const modules = read('modules.json') as { tileSize: number; terrain: Record<string, Array<[string, number]>> };
const atlas = read('tiles.json') as { frames: Record<string, { frame: { w: number; h: number } }> };

describe('map tile set', () => {
  it('has tiles for every battle and field terrain, and every tile is in the atlas', () => {
    for (const id of [...Object.keys(TERRAIN), ...TERRAINS]) {
      expect(modules.terrain[id]?.length, id).toBeGreaterThan(0);
      for (const [frame, w] of modules.terrain[id]) {
        expect(atlas.frames[frame], frame).toBeDefined();
        expect(w).toBeGreaterThan(0);
      }
    }
  });

  it('cuts every tile to one 48 px map square', () => {
    expect(modules.tileSize).toBe(48);
    for (const f of Object.values(atlas.frames)) expect([f.frame.w, f.frame.h]).toEqual([48, 48]);
  });

  it('picks the same tile for a square as the slicer preview does', () => {
    const opts: Array<[string, number]> = [['a', 12], ['b', 1], ['c', 1], ['d', 1]];
    let got = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 20; x++) got += pickTile(opts, x, y);
    // Made by pick() in scripts/slice_tiles.py with the same options.
    expect(got).toBe('aadadaaaaaadacaaaaaaaaaaacaaaaadaaabaaaaddaaaaaaacbaaaaaaaaaaaaaabaadaaaaadaaaabdadaaaabaaaaaaaaacaacaaabaabcaaaaaaaaaaacaaaaaacaaaaaaaaaaaacaaabaaaaaaaaaaaaaaa');
  });
});
