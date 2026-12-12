/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { newGameState, Session } from '../src/rpg/session';
import { buildStory } from '../src/story/load';
import { activeNpcs } from '../src/world/field';
import { controlsLayout, DECK_CSS, fieldGameSize, fieldView, fitFont, overlaps, WING_CSS, type Box } from '../src/world/camera';
import { placeLabels, type LabelItem } from '../src/world/labels';
import { buildWorld, withWorldFlags } from '../src/world/load';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);
const TILE = 48;

const PHONE = { w: 480, h: 1039 };
const DESK = { w: 1280, h: 800 };

describe('field game size', () => {
  it('is 480 wide on a portrait phone and matches the window shape elsewhere', () => {
    expect(fieldGameSize(390, 844)).toEqual(PHONE);
    expect(fieldGameSize(1280, 800)).toEqual(DESK);
    const big = fieldGameSize(2560, 1440);
    expect(big.h).toBe(1100);
    expect(Math.abs(big.w / big.h - 2560 / 1440)).toBeLessThan(0.01);
    const landscapePhone = fieldGameSize(844, 390);
    expect(landscapePhone.h).toBe(600);
    expect(Math.abs(landscapePhone.w / 600 - 844 / 390)).toBeLessThan(0.01);
  });
});

describe('field camera', () => {
  const view = (canvas: { w: number; h: number }, mapId: string, touch: boolean) => {
    const m = world.maps[mapId];
    const c = controlsLayout(canvas.w, canvas.h, touch);
    return { c, v: fieldView({ canvasW: canvas.w, canvasH: canvas.h, mapW: m.tiles[0].length * TILE, mapH: m.tiles.length * TILE, top: c.top, bottom: c.bottom }), m };
  };

  it('on every map and device, the map fills the space between the reserves, no empty band', () => {
    for (const mapId of ['eldoria_market', 'north_road', 'gravewatch_approach']) {
      for (const [name, canvas, touch] of [['phone', PHONE, true], ['desktop', DESK, false]] as const) {
        const at = `${mapId} on ${name}`;
        const { c, v, m } = view(canvas, mapId, touch);
        const mapW = m.tiles[0].length * TILE;
        const mapH = m.tiles.length * TILE;
        // Squares are a comfortable size: 48 to 72 game pixels.
        expect(v.zoom, at).toBeGreaterThanOrEqual(1);
        expect(v.zoom, at).toBeLessThanOrEqual(1.5);
        // The view always covers the visible band with map or drawn border squares (the margin), never black.
        const vw = canvas.w / v.zoom;
        const vh = canvas.h / v.zoom;
        expect(v.bounds.w, at).toBeGreaterThanOrEqual(vw - 0.01);
        expect(v.bounds.h, at).toBeGreaterThanOrEqual(vh - 0.01);
        expect(v.margin.left * TILE, at).toBeGreaterThanOrEqual(-v.bounds.x);
        expect(v.margin.right * TILE, at).toBeGreaterThanOrEqual(v.bounds.x + v.bounds.w - mapW);
        expect(v.margin.top * TILE, at).toBeGreaterThanOrEqual(-v.bounds.y);
        expect(v.margin.bottom * TILE, at).toBeGreaterThanOrEqual(v.bounds.y + v.bounds.h - mapH);
        // Every square of the map can be brought into the band between the reserves.
        const bandH = (canvas.h - c.top - c.bottom) / v.zoom;
        const lowestTop = v.bounds.y + v.bounds.h - vh; // highest scroll
        expect(v.bounds.y + c.top / v.zoom, at).toBeLessThanOrEqual(0.01); // top row reachable below the top reserve
        expect(lowestTop + c.top / v.zoom + bandH, at).toBeGreaterThanOrEqual(mapH - 0.01); // bottom row above the deck
      }
    }
  });

  it('fills the width of the market on a phone and the width of the market on a 1280 x 800 desktop', () => {
    const phone = view(PHONE, 'eldoria_market', true).v;
    const band = PHONE.h - controlsLayout(PHONE.w, PHONE.h, true).bottom;
    expect(band).toBeGreaterThan(0); // the deck leaves room for the map, so the next check is not met by a zero band
    expect(phone.zoom * 720).toBeGreaterThanOrEqual(band - 0.5);
    const desk = view(DESK, 'eldoria_market', false).v;
    expect(desk.zoom * 960).toBeGreaterThanOrEqual(DESK.w - 0.5);
  });

  it('puts the leader in the middle of the band between the reserves', () => {
    const { c, v } = view(PHONE, 'eldoria_market', true);
    const band = (c.top + PHONE.h - c.bottom) / 2;
    // Phaser centres the camera on follow - offset; the leader then shows at band height.
    const screenY = PHONE.h / 2 + v.followY * v.zoom;
    expect(screenY).toBeCloseTo(band, 5);
  });
});

describe('game pad layout', () => {
  it('auto: split screen on a phone held upright, the pad over the map on its side, keyboard on a desktop', () => {
    expect(controlsLayout(480, 1039, true).kind).toBe('deck');
    expect(controlsLayout(1298, 600, true).kind).toBe('side');
    expect(controlsLayout(1280, 800, false).kind).toBe('desk');
  });

  it('split screen: the map ends above the deck; the deck room follows the pad size and the canvas scale', () => {
    const c = controlsLayout(480, 1039, true, 'split', 390 / 480);
    expect(c.kind).toBe('deck');
    expect(c.bottom).toBe(Math.round(DECK_CSS / (390 / 480)));
    expect(controlsLayout(480, 1039, true, 'split', 390 / 480, 240).bottom).toBe(Math.round(240 / (390 / 480)));
    expect(controlsLayout(1280, 800, false, 'split').kind).toBe('deck');
  });

  it('split screen on a phone on its side puts a pad column each side of the map', () => {
    const c = controlsLayout(1298, 600, true, 'split', 844 / 1298);
    expect(c.kind).toBe('wings');
    expect(c.side).toBe(Math.round(WING_CSS / (844 / 1298)));
    expect(c.bottom).toBe(0);
  });

  it('over the map: no room is kept for the pad', () => {
    for (const [w, h, touch] of [[480, 1039, true], [1298, 600, true], [1280, 800, false]] as const) {
      const c = controlsLayout(w, h, touch, 'over');
      expect(c.kind).toBe('side');
      expect(c.bottom + c.side).toBe(0);
    }
  });

  it('desktop keeps the top reserve for hints and no bottom reserve', () => {
    const c = controlsLayout(1280, 800, false);
    expect(c.bottom).toBe(0);
    expect(c.top).toBeGreaterThan(0);
  });

  it('shrinks a long label until it fits', () => {
    expect(fitFont('Menu', 104, 20)).toBe(20);
    expect(fitFont('A much longer label', 104, 20)).toBeLessThan(20);
  });
});

describe('name labels', () => {
  const item = (id: string, x: number, y: number, text: string, badge = true): LabelItem => ({
    id, ax: x * TILE + TILE / 2, ay: y * TILE + TILE / 2, w: text.length * 7.4 + 8 + (badge ? 20 : 0), h: 18,
  });

  it('keeps every market label apart, off the tokens, and inside the map', () => {
    const s = new Session(newGameState(story, { seed: 7, party: { mode: 'custom', members: [], bag: {} } }), story);
    const m = world.maps.eldoria_market;
    const items: LabelItem[] = [
      ...activeNpcs(m, s.state.story).map((n) => item(n.id, n.x, n.y, world.npcs[n.npc].name)),
      ...m.objects.filter((o) => o.label).map((o) => item(o.id, o.x, o.y, o.name, false)),
    ];
    expect(items.map((i) => i.id)).toEqual(expect.arrayContaining(['tamsin', 'gorza', 'oriel', 'stillwater_font']));
    const obstacles: Box[] = [...activeNpcs(m, s.state.story), ...m.objects].map((p) => ({ x: p.x * TILE + 6, y: p.y * TILE + 6, w: TILE - 12, h: TILE - 12 }));
    const placed = placeLabels(items, { w: 960, h: 720 }, obstacles);
    const boxes = placed.map((p) => ({ x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h }));
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      expect(b.x, placed[i].id).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w, placed[i].id).toBeLessThanOrEqual(960);
      expect(b.y, placed[i].id).toBeGreaterThanOrEqual(0);
      for (let j = i + 1; j < boxes.length; j++) expect(overlaps(b, boxes[j]), `${placed[i].id} / ${placed[j].id}`).toBe(false);
      for (const o of obstacles) expect(overlaps(b, o), `${placed[i].id} on a token`).toBe(false);
    }
  });

  it('puts the label above by default, below when the space above is taken, and clamps at the map edge', () => {
    const [a, b] = placeLabels([item('a', 3, 5, 'Tamsin'), item('b', 4, 5, 'Gorza')], { w: 960, h: 720 });
    expect(a.above).toBe(true);
    expect(b.above).toBe(false);
    const [edge] = placeLabels([item('e', 0, 3, 'Theodogre the smith')], { w: 960, h: 720 });
    expect(edge.x - edge.w / 2).toBeGreaterThanOrEqual(0);
    const [top] = placeLabels([item('t', 5, 0, 'Saldana')], { w: 960, h: 720 });
    expect(top.above).toBe(false);
  });

  it('is deterministic', () => {
    const items = [item('a', 3, 5, 'Tamsin'), item('b', 4, 5, 'Gorza'), item('c', 4, 4, 'Veras')];
    expect(placeLabels(items, { w: 960, h: 720 })).toEqual(placeLabels(items, { w: 960, h: 720 }));
  });
});

describe('field camera keeps the leader centred on a phone (D-269)', () => {
  it('on a corner square the camera can still put the leader in the middle of the band', () => {
    const m = world.maps.eldoria_market;
    const c = controlsLayout(PHONE.w, PHONE.h, true);
    const mapW = m.tiles[0].length * TILE;
    const mapH = m.tiles.length * TILE;
    const v = fieldView({ canvasW: PHONE.w, canvasH: PHONE.h, mapW, mapH, top: c.top, bottom: c.bottom, center: true });
    const vw = PHONE.w / v.zoom;
    const vh = PHONE.h / v.zoom;
    for (const [lx, ly] of [[TILE / 2, TILE / 2], [mapW - TILE / 2, mapH - TILE / 2]]) {
      const sx = lx - vw / 2;
      const sy = ly - v.followY - vh / 2;
      expect(sx).toBeGreaterThanOrEqual(v.bounds.x - 0.01);
      expect(sx + vw).toBeLessThanOrEqual(v.bounds.x + v.bounds.w + 0.01);
      expect(sy).toBeGreaterThanOrEqual(v.bounds.y - 0.01);
      expect(sy + vh).toBeLessThanOrEqual(v.bounds.y + v.bounds.h + 0.01);
    }
    // The dimmed border covers everything the bounds can show.
    expect(v.margin.top * TILE).toBeGreaterThanOrEqual(-v.bounds.y);
    expect(v.margin.left * TILE).toBeGreaterThanOrEqual(-v.bounds.x);
    expect(v.margin.bottom * TILE).toBeGreaterThanOrEqual(v.bounds.y + v.bounds.h - mapH);
    expect(v.margin.right * TILE).toBeGreaterThanOrEqual(v.bounds.x + v.bounds.w - mapW);
  });
});
