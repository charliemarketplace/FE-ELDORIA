// The look pass: pixel figures for every person on the field and in battle, and staged cutscenes.
import { describe, expect, it } from 'vitest';
import { CAST_FIGURES, PIXEL_ARTS } from '../src/rpg/castSprites';
import { SPRITES, spritePalette, spriteRows, type Facing } from '../src/rpg/sprites';
import { buildStory } from '../src/story/load';
import { validate } from '../src/story/validate';
import type { Cutscene } from '../src/story/types';
import { buildWorld } from '../src/world/load';
import { validateWorld } from '../src/world/validate';

const story = buildStory(import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>);
const world = buildWorld(import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>);

describe('pixel figures', () => {
  it('draw every hero, townsperson and rival as 16 by 16 in all four facings, with a colour for every pixel', () => {
    const facings: Facing[] = ['down', 'up', 'left', 'right'];
    for (const def of [...SPRITES, ...CAST_FIGURES]) {
      const pal = spritePalette(def);
      for (const f of facings) {
        const rows = spriteRows(def, f);
        expect(rows.map((r) => r.length), `${def.id} ${f}`).toEqual(Array(16).fill(16));
        const unknown = rows.join('').split('').filter((ch) => ch !== '.' && !pal[ch]);
        expect(unknown, `${def.id} ${f}`).toEqual([]);
      }
    }
    for (const art of Object.values(PIXEL_ARTS)) {
      expect(art.rows.map((r) => r.length), art.id).toEqual(Array(16).fill(16));
      expect(art.rows.join('').split('').filter((ch) => ch !== '.' && !art.palette[ch]), art.id).toEqual([]);
    }
  });

  it('gives every NPC on the field a figure, so no lettered disc stands in for a person', () => {
    for (const [id, npc] of Object.entries(world.npcs)) expect(npc.look.sprite, id).toBeTruthy();
  });
});

describe('staged cutscenes', () => {
  const zone = story.cutscenes.find((c) => c.id === 'zone_of_truth')!;
  const withScene = (cs: Cutscene) => ({ ...story, cutscenes: [...story.cutscenes.filter((c) => c.id !== cs.id), cs] });

  it('stages the Zone of Truth on the market map', () => {
    expect(zone.staged).toBe(true);
    expect(zone.map).toBe('eldoria_market');
    expect(zone.lines.some((l) => 'move' in l)).toBe(true);
  });

  it('reports staging lines that a writer gets wrong', () => {
    const bad: Cutscene = {
      ...zone,
      lines: [
        { move: { who: 'oswin', to: [10, 8] } },
        { move: { who: 'saldana', to: [1, 1] } },
        { face: { who: 'veras', to: 'sideways' } },
        { wait: 9000 },
      ],
    };
    const story2 = withScene(bad);
    const errors = [...validate(story2, { fieldFlags: world.flags }), ...validateWorld(world, story2)].join('\n');
    expect(errors).toContain('"oswin" is not in the cast');
    expect(errors).toContain('"sideways" is not in the cast');
    expect(errors).toContain('wait is 0 to 5000 ms');
    expect(errors).toContain('move saldana [1, 1] is not a square a character can stand on');
    const unstaged = validate(withScene({ ...zone, staged: false }), { fieldFlags: world.flags }).join('\n');
    expect(unstaged).toContain('need staged: true');
  });
});
