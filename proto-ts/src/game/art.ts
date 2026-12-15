import Phaser from 'phaser';
import { crispTexture } from './hidpi';
import { TerrainId } from '../rules/terrain';

/** Placeholder art, drawn in code. Original shapes only; no copied game assets. */
export { TILE } from './layout';
import { TILE } from './layout';
import { canTurn, spritePixels, type Facing } from '../rpg/sprites';
export const HATERADE_GREEN = 0x9be22d; // the crew's acid-green sashes

/** Small deterministic noise so tiles vary but every load looks the same. */
const noise = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

export function makeTerrainTextures(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const draw = (id: TerrainId, fn: (g: Phaser.GameObjects.Graphics) => void) => {
    g.clear();
    fn(g);
    g.generateTexture(`t-${id}`, TILE, TILE);
    crispTexture(scene, `t-${id}`);
  };
  const grassBase = (g: Phaser.GameObjects.Graphics, color = 0x4f8a3c) => {
    g.fillStyle(color).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x3f7330);
    for (let i = 0; i < 7; i++) g.fillRect(4 + noise(i) * 38, 4 + noise(i + 9) * 38, 2, 4);
  };
  draw('grass', (g) => grassBase(g));
  draw('road', (g) => {
    g.fillStyle(0xb99a68).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x9c7f52);
    for (let i = 0; i < 6; i++) g.fillCircle(5 + noise(i + 3) * 38, 5 + noise(i + 30) * 38, 2);
  });
  draw('bridge', (g) => {
    g.fillStyle(0x2f6fa8).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x8a5a2b).fillRect(0, 4, TILE, TILE - 8);
    g.lineStyle(2, 0x5e3b1a);
    for (let x = 6; x < TILE; x += 9) g.lineBetween(x, 4, x, TILE - 4);
    g.fillStyle(0x5e3b1a).fillRect(0, 2, TILE, 3).fillRect(0, TILE - 5, TILE, 3);
  });
  draw('forest', (g) => {
    grassBase(g, 0x3e7431);
    const trees: Array<[number, number, number]> = [[14, 16, 11], [34, 14, 10], [24, 33, 12]];
    for (const [x, y, r] of trees) {
      g.fillStyle(0x5a3a1e).fillRect(x - 2, y + r - 4, 4, 7);
      g.fillStyle(0x1f4d22).fillCircle(x, y, r);
      g.fillStyle(0x2d6a30).fillCircle(x - 3, y - 3, r * 0.55);
    }
  });
  draw('rubble', (g) => {
    grassBase(g, 0x6b7a4a);
    g.fillStyle(0x8c8577);
    for (let i = 0; i < 6; i++) g.fillRect(4 + noise(i + 50) * 34, 4 + noise(i + 70) * 34, 7 + noise(i) * 5, 5 + noise(i + 1) * 4);
    g.fillStyle(0x6f695d).fillRect(20, 22, 10, 8);
  });
  draw('hill', (g) => {
    grassBase(g, 0x77a447);
    g.lineStyle(2, 0x5d8a35);
    g.strokeEllipse(24, 28, 40, 26).strokeEllipse(24, 26, 24, 14);
    g.fillStyle(0x8fbd57).fillEllipse(24, 24, 10, 6);
  });
  draw('grave', (g) => {
    grassBase(g, 0x55703f);
    g.fillStyle(0x6b5a40).fillEllipse(24, 36, 30, 10);
    g.fillStyle(0xa8a8a0).fillRoundedRect(16, 10, 16, 24, { tl: 8, tr: 8, bl: 1, br: 1 });
    g.lineStyle(2, 0x77776f).lineBetween(24, 16, 24, 26).lineBetween(20, 19, 28, 19);
  });
  draw('water', (g) => {
    g.fillStyle(0x2f6fa8).fillRect(0, 0, TILE, TILE);
    g.lineStyle(2, 0x5b9bd0);
    for (let y = 10; y < TILE; y += 14) {
      g.beginPath();
      g.moveTo(4, y);
      for (let x = 4; x <= 44; x += 4) g.lineTo(x, y + Math.sin(x / 4) * 2);
      g.strokePath();
    }
  });
  draw('wall', (g) => {
    g.fillStyle(0x6e6a64).fillRect(0, 0, TILE, TILE);
    g.lineStyle(2, 0x4a4743);
    for (let row = 0; row < 4; row++) {
      const y = row * 12;
      g.lineBetween(0, y, TILE, y);
      for (let x = row % 2 ? 0 : 12; x < TILE; x += 24) g.lineBetween(x, y, x, y + 12);
    }
  });
  const planks = (g: Phaser.GameObjects.Graphics, color: number, dark: number) => {
    g.fillStyle(color).fillRect(0, 0, TILE, TILE);
    g.lineStyle(2, dark);
    for (let x = 0; x <= TILE; x += 8) g.lineBetween(x, 0, x, TILE);
  };
  draw('woodwall', (g) => {
    grassBase(g);
    g.fillStyle(0x7a4f27);
    for (let x = 3; x < TILE; x += 9) {
      g.fillRect(x, 6, 7, TILE - 8);
      g.fillTriangle(x, 6, x + 7, 6, x + 3.5, 0);
    }
    g.lineStyle(2, 0x4a2e14);
    for (let x = 3; x < TILE; x += 9) g.strokeRect(x, 6, 7, TILE - 8);
    g.fillStyle(0x4a2e14).fillRect(0, 16, TILE, 4).fillRect(0, 34, TILE, 4);
  });
  draw('doorClosed', (g) => {
    planks(g, 0x8a5a2b, 0x5e3b1a);
    g.lineStyle(4, 0x3b2410).strokeRect(2, 2, TILE - 4, TILE - 4);
    g.fillStyle(0x3b2410).fillRect(0, 12, TILE, 4).fillRect(0, 32, TILE, 4);
    g.fillStyle(0xd8b24a).fillCircle(36, 25, 3);
  });
  draw('doorOpen', (g) => {
    g.fillStyle(0xb99a68).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x8a5a2b).fillRect(0, 0, 10, TILE);
    g.lineStyle(2, 0x3b2410).strokeRect(0, 0, 10, TILE).lineBetween(10, 0, 10, TILE);
  });
  draw('doorway', (g) => {
    g.fillStyle(0xb99a68).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x6e4a25);
    for (let i = 0; i < 5; i++) g.fillRect(4 + noise(i + 90) * 36, 6 + noise(i + 95) * 34, 9, 3);
  });
  draw('ash', (g) => {
    g.fillStyle(0x3b3733).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x56504a);
    for (let i = 0; i < 9; i++) g.fillCircle(4 + noise(i + 120) * 40, 4 + noise(i + 140) * 40, 2 + noise(i) * 2);
    g.fillStyle(0x1f1c1a).fillRect(14, 20, 3, 12).fillRect(30, 12, 3, 10);
  });
  draw('charredBridge', (g) => {
    g.fillStyle(0x2f6fa8).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x3a2a1e).fillRect(0, 4, TILE, TILE - 8);
    g.lineStyle(2, 0x1a120c);
    for (let x = 6; x < TILE; x += 9) g.lineBetween(x, 4, x, TILE - 4);
    g.fillStyle(0x2f6fa8).fillRect(18, 18, 8, 10);
  });
  // Crypt and river ground. These draw only when the tile atlas has no frame for the terrain.
  const stone = (g: Phaser.GameObjects.Graphics) => {
    g.fillStyle(0x6d6a72).fillRect(0, 0, TILE, TILE);
    g.lineStyle(2, 0x4f4c55).strokeRect(1, 1, 22, 22).strokeRect(25, 1, 22, 22).strokeRect(1, 25, 22, 22).strokeRect(25, 25, 22, 22);
  };
  draw('flagstone', stone);
  draw('carpet', (g) => {
    g.fillStyle(0x8a1d22).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0xb0843a).fillRect(0, 0, 3, TILE).fillRect(TILE - 3, 0, 3, TILE);
    g.fillStyle(0x6a141a);
    for (let i = 0; i < 4; i++) g.fillRect(8 + noise(i + 160) * 28, 6 + noise(i + 170) * 34, 6, 3);
  });
  draw('coffin', (g) => {
    stone(g);
    g.fillStyle(0x9a96a0).fillRoundedRect(8, 4, 32, 40, 4);
    g.lineStyle(2, 0x56525c).strokeRoundedRect(8, 4, 32, 40, 4).lineBetween(24, 10, 24, 38).lineBetween(16, 18, 32, 18);
  });
  draw('straw', (g) => {
    stone(g);
    g.lineStyle(2, 0xd4b45a);
    for (let i = 0; i < 12; i++) {
      const x = 4 + noise(i + 180) * 38, y = 6 + noise(i + 200) * 36;
      g.lineBetween(x, y, x + 8, y - 3 + noise(i) * 6);
    }
  });
  draw('fallen', (g) => {
    stone(g);
    g.fillStyle(0x8c8577);
    for (let i = 0; i < 5; i++) g.fillRect(4 + noise(i + 220) * 32, 4 + noise(i + 240) * 32, 8 + noise(i) * 6, 6 + noise(i + 1) * 5);
  });
  draw('dais', (g) => {
    g.fillStyle(0x5a3f6e).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x47325a);
    for (let y = 0; y < TILE; y += 12) for (let x = (y / 12) % 2 ? 12 : 0; x < TILE; x += 24) g.fillRect(x, y, 12, 12);
  });
  draw('shallows', (g) => {
    g.fillStyle(0x4d97c4).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0xd9c48f, 0.35).fillEllipse(24, 30, 34, 16);
    g.lineStyle(2, 0x9ccbe6).lineBetween(6, 14, 18, 14).lineBetween(26, 34, 40, 34);
  });
  draw('sand', (g) => {
    g.fillStyle(0xdcc58d).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0xc4ab72);
    for (let i = 0; i < 6; i++) g.fillCircle(5 + noise(i + 260) * 38, 5 + noise(i + 280) * 38, 1.5);
  });
  g.destroy();
}

export function makeUnitTexture(scene: Phaser.Scene, key: string, side: 'haterades' | 'monsters', race: string): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const r = 19;
  const c = TILE / 2;
  g.fillStyle(0x000000, 0.35).fillEllipse(c, c + 16, 34, 10);
  if (side === 'haterades') {
    g.fillStyle(0x2b2d42).fillCircle(c, c, r);
    g.lineStyle(4, HATERADE_GREEN).strokeCircle(c, c, r - 1);
    // the acid-green sash, across one shoulder
    g.lineStyle(5, HATERADE_GREEN).lineBetween(c - 17, c + 2, c - 3, c + 16);
  } else if (race === 'Ghoul') {
    g.fillStyle(0x8b7fa8).fillCircle(c, c, r);
    g.lineStyle(3, 0x3b2f4f).strokeCircle(c, c, r - 1);
    g.fillStyle(0xf4e04d).fillCircle(c - 7, c - 5, 3).fillCircle(c + 7, c - 5, 3);
    g.lineStyle(2, 0x3b2f4f).lineBetween(c - 8, c + 8, c + 8, c + 8);
    for (let x = -6; x <= 6; x += 4) g.lineBetween(c + x, c + 6, c + x, c + 10);
  } else if (race === 'Mummy') {
    // linen wrappings, with two dark eye slits
    g.fillStyle(0xd8cfae).fillCircle(c, c, r);
    g.lineStyle(3, 0x5b5137).strokeCircle(c, c, r - 1);
    g.lineStyle(2, 0x9c916f);
    for (const y of [-10, -3, 4, 11]) g.lineBetween(c - 15, c + y - 2, c + 15, c + y + 2);
    g.fillStyle(0x1b1408).fillRect(c - 10, c - 6, 7, 3).fillRect(c + 3, c - 6, 7, 3);
  } else if (!/beetle/i.test(race)) {
    // A humanoid foe (a duelist, a guard): a dark red disc with a helmet band and a raised blade.
    g.fillStyle(0x7a2430).fillCircle(c, c, r);
    g.lineStyle(3, 0x2a0a10).strokeCircle(c, c, r - 1);
    g.fillStyle(0xd9c7a0).fillCircle(c, c - 3, 8);
    g.lineStyle(3, 0x4a4a55).lineBetween(c - 9, c - 8, c + 9, c - 8);
    g.lineStyle(3, 0xcfd6e0).lineBetween(c + 10, c + 14, c + 16, c - 12);
  } else {
    g.fillStyle(0xb5381f).fillEllipse(c, c + 2, 34, 30);
    g.lineStyle(2, 0x5a1a0e).lineBetween(c, c - 12, c, c + 16).strokeEllipse(c, c + 2, 34, 30);
    g.fillStyle(0xff7a30).fillCircle(c - 6, c - 9, 4).fillCircle(c + 6, c - 9, 4); // glowing glands
    g.lineStyle(2, 0x2a0d06);
    for (const s of [-1, 1]) for (const y of [-2, 6, 14]) g.lineBetween(c + s * 15, c + y, c + s * 22, c + y + 3);
  }
  g.generateTexture(key, TILE, TILE);
  crispTexture(scene, key);
  g.destroy();
}

/** A hero token with no art: the party look (colour and shape) inside the crew's acid-green edge, with the sash. */
export function makeHeroTexture(scene: Phaser.Scene, key: string, color: number, shape: string): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const r = 19;
  const c = TILE / 2;
  g.fillStyle(0x000000, 0.35).fillEllipse(c, c + 16, 34, 10);
  g.fillStyle(color).lineStyle(4, HATERADE_GREEN);
  if (shape === 'square') {
    g.fillRect(c - r + 2, c - r + 2, 2 * r - 4, 2 * r - 4).strokeRect(c - r + 2, c - r + 2, 2 * r - 4, 2 * r - 4);
  } else if (shape === 'diamond' || shape === 'hex') {
    const n = shape === 'diamond' ? 4 : 6;
    const pts = Array.from({ length: n }, (_, i) => {
      const a = (Math.PI * 2 * i) / n - Math.PI / 2;
      return new Phaser.Math.Vector2(c + (r + 1) * Math.cos(a), c + (r + 1) * Math.sin(a));
    });
    g.fillPoints(pts, true).strokePoints(pts, true);
  } else {
    g.fillCircle(c, c, r).strokeCircle(c, c, r - 1);
  }
  // a dark centre so the white initials read on any colour
  g.fillStyle(0x11121a, 0.45).fillCircle(c, c, 11);
  g.lineStyle(5, HATERADE_GREEN).lineBetween(c - 17, c + 2, c - 3, c + 16);
  g.generateTexture(key, TILE, TILE);
  crispTexture(scene, key);
  g.destroy();
}

/** Sheets (public/sprites/<id>.png + <id>.json) this build has; vite.config.ts writes the list in at build time. */
export const SPRITE_SHEETS: string[] = typeof __SPRITE_FILES__ === 'undefined' ? [] : __SPRITE_FILES__.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));

/** Queue every sprite sheet this build has. Call from a scene's preload(). */
export function preloadSpriteSheets(scene: Phaser.Scene): void {
  for (const id of SPRITE_SHEETS) {
    if (!scene.textures.exists(`sheet-${id}`)) scene.load.atlas(`sheet-${id}`, `sprites/${id}.png`, `sprites/${id}.json`);
  }
}

export interface FigureImage {
  key: string;
  frame?: string;
  /** Scale that makes the figure one square wide. */
  scale: number;
}

/**
 * A figure, ready to draw: a sprite sheet from public/sprites when this build has one for the id (frames named
 * down, up, left, right; only down is needed), otherwise the code-drawn pixel figure (src/rpg/sprites.ts and
 * src/rpg/castSprites.ts), 3 screen pixels to one art pixel. Null for an unknown id.
 * The image's feet are at its bottom edge: draw it with origin (0.5, 1).
 */
export function figureImage(scene: Phaser.Scene, id: string, facing: Facing = 'down'): FigureImage | null {
  const sheet = `sheet-${id}`;
  if (scene.textures.exists(sheet)) {
    const tex = scene.textures.get(sheet);
    const frame = tex.has(facing) ? facing : tex.has('down') ? 'down' : undefined;
    const f = tex.get(frame);
    // One square wide, at most one and a half squares tall.
    return { key: sheet, frame, scale: Math.min(TILE / f.width, (TILE * 1.5) / f.height) };
  }
  const f = canTurn(id) ? facing : 'down';
  const key = `fig-${id}-${f}`;
  if (!scene.textures.exists(key)) {
    const px = spritePixels(id, f);
    if (!px.length) return null;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    for (const p of px) g.fillStyle(Phaser.Display.Color.HexStringToColor(p.color).color).fillRect(p.x * 3, p.y * 3, 3, 3);
    g.generateTexture(key, TILE, TILE);
    crispTexture(scene, key);
    g.destroy();
  }
  return { key, scale: 1 };
}

/**
 * A standing figure for the field or a battle: a shadow, a coloured ring under the feet (none for townsfolk),
 * and the figure. The container's origin is the centre of the square.
 */
export function addFigure(scene: Phaser.Scene, id: string, ring: number | null, facing: Facing = 'down'): { c: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image } | null {
  const fi = figureImage(scene, id, facing);
  if (!fi) return null;
  const c = scene.add.container(0, 0);
  const base = scene.add.graphics();
  base.fillStyle(0x000000, 0.35).fillEllipse(0, TILE / 2 - 5, 34, 9);
  if (ring !== null) base.lineStyle(3, ring, 0.95).strokeEllipse(0, TILE / 2 - 5, 34, 9);
  const img = scene.add.image(0, TILE / 2 - 2, fi.key, fi.frame).setOrigin(0.5, 1).setScale(fi.scale);
  c.add([base, img]);
  return { c, img };
}

/** Turn a figure made by addFigure (a person turns; creatures and places do not). */
export function turnFigure(scene: Phaser.Scene, img: Phaser.GameObjects.Image, id: string, facing: Facing): void {
  const fi = figureImage(scene, id, facing);
  if (fi) img.setTexture(fi.key, fi.frame).setScale(fi.scale);
}

/**
 * A square head-and-shoulders portrait of a figure (the battle HUD): the sheet's "portrait" frame (or its
 * "down" frame), or a crop of the code-drawn figure. Null for an unknown id.
 */
export function figurePortrait(scene: Phaser.Scene, id: string): { key: string; frame?: string } | null {
  const sheet = `sheet-${id}`;
  if (scene.textures.exists(sheet)) {
    const tex = scene.textures.get(sheet);
    return { key: sheet, frame: tex.has('portrait') ? 'portrait' : tex.has('down') ? 'down' : undefined };
  }
  const key = `figp-${id}`;
  if (!scene.textures.exists(key)) {
    const px = spritePixels(id);
    if (!px.length) return null;
    const top = Math.max(0, Math.min(...px.map((p) => p.y)) - 1);
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xdfe6f2).fillRect(0, 0, 48, 48);
    for (const p of px) if (p.x >= 2 && p.x < 14 && p.y >= top && p.y < top + 12) g.fillStyle(Phaser.Display.Color.HexStringToColor(p.color).color).fillRect((p.x - 2) * 4, (p.y - top) * 4, 4, 4);
    g.generateTexture(key, 48, 48);
    crispTexture(scene, key);
    g.destroy();
  }
  return { key };
}
