import Phaser from 'phaser';
import type { Session } from '../rpg/session';
import type { Facing, Look, WorldPos } from '../rpg/types';
import { hasNews } from '../world/dialogue';
import {
  activeNpcs,
  activeObjects,
  adjacent,
  blockersFor,
  chestLoot,
  describeLoot,
  DIRS,
  exitAt,
  exitTarget,
  facingToward,
  interactTarget,
  key,
  openChest,
  parseField,
  passable,
  path,
  pathNextTo,
  spawnPos,
  step,
  targetAt,
  terrainAt,
  triggerAt,
  walkable,
  type Field,
  type Target,
} from '../world/field';
import { ensureWorldFlags, loadWorld } from '../world/load';
import type { FieldObject, NpcPlacement, ObjectKind, Pos, Terrain, World, WorldMap } from '../world/types';
import { HATERADE_GREEN, makeTerrainTextures, TILE } from './art';

/** What the field asks the lead to do. Each call pauses the scene; call resume() when the view on top closes. */
export interface WorldHooks {
  talk(npcId: string): void;
  /** kind: sign (ref = its text), chest (ref = what was found, '' when empty), shrine (respec view id), shop (shop id), camp. */
  use(objectId: string, kind: ObjectKind, ref: string): void;
  battle(battleId: string): void;
  menu(): void;
  /** The leader moved or changed map (session.state.world is already saved). */
  moved(): void;
}

export interface WorldInit {
  session: Session;
  hooks: WorldHooks;
  /** Defaults to the YAML in proto-ts/world/. */
  world?: World;
}

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
const STEP_MS = 170;
const BTN = 68; // on-screen button size in game pixels (about 56 css px on a 390 px wide phone)

const TEX: Record<Terrain, string> = {
  grass: 't-grass', road: 't-road', floor: 'f-floor', wall: 't-wall', water: 't-water',
  tree: 't-forest', building: 'f-building', door: 'f-door', bridge: 't-bridge', shrub: 'f-shrub',
};

const color = (css: string): number => Phaser.Display.Color.HexStringToColor(css).color;
const initials = (name: string): string =>
  name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

interface Token {
  c: Phaser.GameObjects.Container;
  nose: Phaser.GameObjects.Graphics;
}

interface NpcToken extends Token {
  placement: NpcPlacement;
  at: Pos;
  facing: Facing;
  bang: Phaser.GameObjects.Text;
  moving: boolean;
}

export class WorldScene extends Phaser.Scene {
  private session!: Session;
  private hooks!: WorldHooks;
  private world!: World;
  private map!: WorldMap;
  private field!: Field;
  private pos!: WorldPos;
  private leader!: Token;
  private followers: Token[] = [];
  /** Squares the leader walked, newest first; followers stand on trail[0], trail[1] ... */
  private trail: Pos[] = [];
  private npcs = new Map<string, NpcToken>();
  private objects = new Map<string, Phaser.GameObjects.Container>();
  private ring!: Phaser.GameObjects.Graphics;
  private moving = false;
  private paused = false;
  private queue: Pos[] = [];
  /** Talk to / use this once the walk ends next to it. */
  private pending: Target | null = null;
  private held: Facing | null = null;
  private keys: Partial<Record<string, Phaser.Input.Keyboard.Key>> = {};
  private ui: Phaser.GameObjects.GameObject[] = [];
  private wanderTick = 0;
  private unsub: (() => void) | null = null;
  private quietUntil = 0;

  constructor() {
    super('world');
  }

  init(data: WorldInit): void {
    this.session = data.session;
    this.hooks = data.hooks;
    this.world = data.world ?? loadWorld();
    this.npcs = new Map();
    this.objects = new Map();
    this.followers = [];
    this.trail = [];
    this.queue = [];
    this.pending = null;
    this.held = null;
    this.moving = false;
    this.paused = false;
    this.quietUntil = 0;
    this.ui = [];
  }

  create(): void {
    if (!this.textures.exists('t-grass')) makeTerrainTextures(this);
    this.makeFieldTextures();
    const s = this.session.state;
    ensureWorldFlags(s.story, this.world);
    this.map = this.world.maps[s.world.map] ?? Object.values(this.world.maps)[0];
    this.field = parseField(this.map);
    this.pos = walkable(this.field, s.world.x, s.world.y) && s.world.map === this.map.id ? { ...s.world } : spawnPos(this.map);
    s.world = { ...this.pos };

    for (let y = 0; y < this.field.h; y++) {
      for (let x = 0; x < this.field.w; x++) {
        const t = terrainAt(this.field, x, y);
        if (t) this.add.image(x * TILE + TILE / 2, y * TILE + TILE / 2, TEX[t]).setDepth(0);
      }
    }
    this.ring = this.add.graphics().setDepth(5);
    this.tweens.add({ targets: this.ring, alpha: { from: 1, to: 0.35 }, duration: 600, yoyo: true, repeat: -1 });

    this.drawObjects();
    this.syncNpcs();
    const members = s.party.members.slice(0, 4);
    const lead = members[0];
    this.leader = this.makeToken(lead?.look ?? { color: '#2b2d42', shape: 'circle' }, initials(lead?.name ?? 'You'), true);
    this.place(this.leader, this.pos, this.pos.facing);
    for (const m of members.slice(1)) {
      const t = this.makeToken(m.look, initials(m.name), true);
      this.place(t, this.pos, this.pos.facing);
      this.followers.push(t);
    }
    this.leader.c.setDepth(10.5 + this.pos.y);

    const cam = this.cameras.main;
    const mw = this.field.w * TILE;
    const mh = this.field.h * TILE;
    cam.setBounds(Math.min(0, (mw - cam.width) / 2), Math.min(0, (mh - cam.height) / 2), Math.max(mw, cam.width), Math.max(mh, cam.height));
    cam.startFollow(this.leader.c, true, 0.2, 0.2);
    cam.centerOn(this.leader.c.x, this.leader.c.y);
    cam.fadeIn(200, 17, 18, 26);

    this.buildControls();
    this.bindKeys();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.some((o) => this.ui.includes(o))) return;
      this.onTap(p);
    });
    this.time.addEvent({ delay: 1400, loop: true, callback: () => this.wander() });
    this.unsub = this.session.on(() => this.refresh());
    this.events.once('shutdown', () => {
      this.unsub?.();
      this.unsub = null;
    });
    this.drawRing();

    const scene = this;
    (window as unknown as { __world?: unknown }).__world = {
      scene,
      get pos() {
        return scene.pos;
      },
      tileToClient: (x: number, y: number) => this.tileToClient(x, y),
      isIdle: () => !this.moving && !this.queue.length,
    };
  }

  /** Stop taking input (a menu or dialogue is open over the field). */
  pause(): void {
    this.paused = true;
    this.held = null;
    this.queue = [];
    this.pending = null;
  }

  /** Take input again and redraw NPCs and objects from the story state. */
  resume(): void {
    this.paused = false;
    // The key that closed the view on top (Enter, Esc) reaches Phaser a frame later; ignore it.
    this.quietUntil = this.time.now + 250;
    this.refresh();
  }

  /** Input is live (not paused, and not in the moment right after a resume). */
  private awake(): boolean {
    return !this.paused && this.time.now >= this.quietUntil;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  // ------------------------------------------------------------------ loop

  update(): void {
    if (this.paused || this.moving) return;
    const dir = this.time.now >= this.quietUntil ? this.heldDir() : null;
    if (dir) {
      this.queue = [];
      this.pending = null;
      this.tryStep(dir);
      return;
    }
    const next = this.queue.shift();
    if (next) {
      const d = facingToward(this.pos, next);
      if (!adjacent(this.pos, next) || !this.tryStep(d)) {
        this.queue = [];
        this.pending = null;
      }
    }
  }

  private heldDir(): Facing | null {
    const k = this.keys;
    if (k.up?.isDown || k.w?.isDown) return 'up';
    if (k.down?.isDown || k.s?.isDown) return 'down';
    if (k.left?.isDown || k.a?.isDown) return 'left';
    if (k.right?.isDown || k.d?.isDown) return 'right';
    return this.held;
  }

  private blockers(): Set<string> {
    const at = new Map<string, Pos>([...this.npcs.values()].map((n) => [n.placement.id, n.at]));
    return blockersFor(this.map, this.session.state.story, at);
  }

  /** Step one square. Returns false when the leader only turned. */
  private tryStep(dir: Facing): boolean {
    const next = step(this.field, this.pos, dir, this.blockers());
    const moved = next.x !== this.pos.x || next.y !== this.pos.y;
    if (!moved) {
      this.pos = next;
      this.setFacing(this.leader, dir);
      this.save();
      this.drawRing();
      return false;
    }
    this.trail.unshift({ x: this.pos.x, y: this.pos.y });
    this.trail.length = Math.min(this.trail.length, this.followers.length);
    this.pos = next;
    this.save();
    this.moving = true;
    this.ring.clear();
    const ms = this.session.state.settings.reducedMotion ? 60 : STEP_MS;
    this.setFacing(this.leader, dir);
    this.leader.c.setDepth(10.5 + next.y);
    this.tweens.add({
      targets: this.leader.c,
      x: next.x * TILE + TILE / 2,
      y: next.y * TILE + TILE / 2,
      duration: ms,
      onComplete: () => this.arrived(),
    });
    this.followers.forEach((f, i) => {
      const to = this.trail[i];
      if (!to) return;
      const fx = to.x * TILE + TILE / 2;
      const fy = to.y * TILE + TILE / 2;
      if (fx !== f.c.x || fy !== f.c.y) this.setFacing(f, facingToward({ x: Math.round((f.c.x - TILE / 2) / TILE), y: Math.round((f.c.y - TILE / 2) / TILE) }, to));
      f.c.setDepth(10.4 - i * 0.01 + to.y);
      this.tweens.add({ targets: f.c, x: fx, y: fy, duration: ms });
    });
    return true;
  }

  private arrived(): void {
    this.moving = false;
    this.hooks.moved();
    const exit = exitAt(this.map, this.pos.x, this.pos.y);
    if (exit) return this.changeMap(exitTarget(this.world, exit));
    const trig = triggerAt(this.map, this.session.state, this.pos.x, this.pos.y);
    if (trig) {
      this.pause();
      this.hooks.battle(trig.battle);
      return;
    }
    if (this.pending && !this.queue.length) {
      const t = this.pending;
      this.pending = null;
      const live = targetAt(this.map, this.session.state.story, t.at, this.npcAt());
      if (live && adjacent(this.pos, live.at)) {
        this.pos.facing = facingToward(this.pos, live.at);
        this.setFacing(this.leader, this.pos.facing);
        this.save();
        this.interact(live);
        return;
      }
    }
    this.drawRing();
  }

  private save(): void {
    this.session.state.world = { ...this.pos, map: this.map.id };
  }

  private changeMap(to: WorldPos): void {
    this.pause();
    this.session.state.world = { ...to };
    this.hooks.moved();
    this.cameras.main.fadeOut(180, 17, 18, 26);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.restart({ session: this.session, hooks: this.hooks, world: this.world } satisfies WorldInit);
    });
  }

  private npcAt(): Map<string, Pos> {
    return new Map([...this.npcs.values()].map((n) => [n.placement.id, n.at]));
  }

  // ------------------------------------------------------------------ input

  private bindKeys(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      // No key capture: menus over the field have text boxes that need these letters.
      up: kb.addKey(K.UP, false), down: kb.addKey(K.DOWN, false), left: kb.addKey(K.LEFT, false), right: kb.addKey(K.RIGHT, false),
      w: kb.addKey(K.W, false), a: kb.addKey(K.A, false), s: kb.addKey(K.S, false), d: kb.addKey(K.D, false),
    };
    const act = () => this.awake() && !this.moving && this.act();
    kb.on('keydown-SPACE', act);
    kb.on('keydown-ENTER', act);
    kb.on('keydown-E', act);
    const menu = () => this.awake() && this.openMenu();
    kb.on('keydown-ESC', menu);
    kb.on('keydown-M', menu);
  }

  private onTap(p: Phaser.Input.Pointer): void {
    if (this.paused) return;
    const sq = { x: Math.floor(p.worldX / TILE), y: Math.floor(p.worldY / TILE) };
    const target = targetAt(this.map, this.session.state.story, sq, this.npcAt());
    const blockers = this.blockers();
    if (target) {
      if (adjacent(this.pos, target.at) && !this.moving) {
        this.pos.facing = facingToward(this.pos, target.at);
        this.setFacing(this.leader, this.pos.facing);
        this.save();
        this.interact(target);
        return;
      }
      const route = pathNextTo(this.field, this.pos, target.at, blockers);
      if (route) {
        this.queue = route;
        this.pending = target;
      }
      return;
    }
    if (!passable(this.field, sq.x, sq.y, blockers)) return;
    const route = path(this.field, this.pos, sq, blockers);
    if (route) {
      this.queue = route;
      this.pending = null;
      this.drawRing(sq);
    }
  }

  /** The A button: talk to or use what is in front. */
  private act(): void {
    const t = interactTarget(this.map, this.session.state.story, this.pos, this.npcAt());
    if (t) this.interact(t);
  }

  private interact(t: Target): void {
    this.queue = [];
    if (t.kind === 'npc') {
      const tok = this.npcs.get(t.npc.id);
      if (tok) this.setFacing(tok, facingToward(t.at, this.pos));
      this.pause();
      this.hooks.talk(t.npc.npc);
      return;
    }
    const o = t.obj;
    let ref = o.ref ?? '';
    if (o.kind === 'sign') ref = o.text ?? '';
    if (o.kind === 'chest') {
      const loot = openChest(this.session, o);
      ref = loot ? describeLoot(loot) : '';
      this.redrawObject(o);
    }
    this.pause();
    this.hooks.use(o.id, o.kind, ref);
  }

  private openMenu(): void {
    this.pause();
    this.hooks.menu();
  }

  // ------------------------------------------------------------------ NPCs

  /** Redraw what depends on the story: which NPCs stand here, their "!" marks, chests. */
  refresh(): void {
    if (!this.map) return;
    this.syncNpcs();
    for (const o of this.map.objects) this.redrawObject(o);
    this.drawRing();
  }

  private syncNpcs(): void {
    const story = this.session.state.story;
    const live = new Set(activeNpcs(this.map, story).map((n) => n.id));
    for (const [id, tok] of this.npcs) {
      if (!live.has(id)) {
        tok.c.destroy();
        this.npcs.delete(id);
      }
    }
    for (const n of activeNpcs(this.map, story)) {
      if (!this.npcs.has(n.id)) {
        const def = this.world.npcs[n.npc];
        const tok = this.makeToken(def?.look ?? { color: '#888888', shape: 'circle' }, initials(def?.name ?? n.npc), false) as NpcToken;
        const tag = this.add.text(0, -34, def?.name ?? n.npc, {
          fontFamily: FONT, fontSize: '11px', fontStyle: 'bold', color: '#f2efe6', backgroundColor: '#1d1f2bcc', padding: { x: 4, y: 1 },
        }).setOrigin(0.5);
        const bang = this.add.text(16, -24, '!', {
          fontFamily: FONT, fontSize: '16px', fontStyle: 'bold', color: '#1d1f2b', backgroundColor: '#f4d35e', padding: { x: 6, y: 0 },
        }).setOrigin(0.5);
        if (!this.session.state.settings.reducedMotion) this.tweens.add({ targets: bang, y: -28, duration: 500, yoyo: true, repeat: -1 });
        tok.c.add([tag, bang]);
        tok.placement = n;
        tok.at = { x: n.x, y: n.y };
        tok.facing = n.facing ?? 'down';
        tok.bang = bang;
        tok.moving = false;
        this.place(tok, tok.at, tok.facing);
        this.npcs.set(n.id, tok);
      }
    }
    for (const tok of this.npcs.values()) {
      tok.bang.setVisible(hasNews(this.world, this.session.story, this.session.state, tok.placement.npc, this.map.id));
    }
  }

  /** Wandering NPCs take one step now and then, within their radius, never next to the leader. */
  private wander(): void {
    if (this.paused) return;
    const busy = this.blockers();
    busy.add(key(this.pos.x, this.pos.y));
    for (const t of this.trail) busy.add(key(t.x, t.y));
    for (const tok of this.npcs.values()) {
      const r = tok.placement.wander ?? 0;
      if (!r || tok.moving || adjacent(tok.at, this.pos)) continue;
      this.wanderTick += 1;
      const h = Math.abs(Math.sin(this.wanderTick * 12.9898 + tok.at.x * 78.233 + tok.at.y * 37.719) * 43758.5453) % 1;
      if (h < 0.35) continue; // stand still sometimes
      const dir = (['up', 'right', 'down', 'left'] as Facing[])[Math.floor(h * 1000) % 4];
      const to = { x: tok.at.x + DIRS[dir].x, y: tok.at.y + DIRS[dir].y };
      const home = tok.placement;
      if (Math.abs(to.x - home.x) + Math.abs(to.y - home.y) > r) continue;
      if (!passable(this.field, to.x, to.y, busy) || exitAt(this.map, to.x, to.y) || this.map.triggers.some((t) => t.x === to.x && t.y === to.y)) continue;
      busy.delete(key(tok.at.x, tok.at.y));
      busy.add(key(to.x, to.y));
      tok.at = to;
      tok.moving = true;
      this.setFacing(tok, dir);
      tok.c.setDepth(10 + to.y);
      this.tweens.add({
        targets: tok.c, x: to.x * TILE + TILE / 2, y: to.y * TILE + TILE / 2, duration: 320,
        onComplete: () => {
          tok.moving = false;
          this.drawRing();
        },
      });
    }
  }

  // ------------------------------------------------------------------ drawing

  private makeToken(look: Look, label: string, party: boolean): Token {
    const c = this.add.container(0, 0);
    const g = this.add.graphics();
    const r = 18;
    const fill = color(look.color);
    g.fillStyle(0x000000, 0.35).fillEllipse(0, 16, 34, 10);
    g.fillStyle(fill);
    const edge = party ? HATERADE_GREEN : 0x2b2d42;
    if (look.shape === 'square') g.fillRoundedRect(-r + 2, -r + 2, 2 * r - 4, 2 * r - 4, 7);
    else if (look.shape === 'diamond') g.fillPoints([{ x: 0, y: -r }, { x: r, y: 0 }, { x: 0, y: r }, { x: -r, y: 0 }].map((p) => new Phaser.Math.Vector2(p.x, p.y)), true);
    else if (look.shape === 'hex') g.fillPoints([0, 1, 2, 3, 4, 5].map((i) => new Phaser.Math.Vector2(Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r)), true);
    else g.fillCircle(0, 0, r);
    g.lineStyle(3, party ? edge : 0xf2efe6, party ? 1 : 0.85);
    if (look.shape === 'square') g.strokeRoundedRect(-r + 2, -r + 2, 2 * r - 4, 2 * r - 4, 7);
    else if (look.shape === 'diamond') g.strokePoints([{ x: 0, y: -r }, { x: r, y: 0 }, { x: 0, y: r }, { x: -r, y: 0 }].map((p) => new Phaser.Math.Vector2(p.x, p.y)), true, true);
    else if (look.shape === 'hex') g.strokePoints([0, 1, 2, 3, 4, 5].map((i) => new Phaser.Math.Vector2(Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r)), true, true);
    else g.strokeCircle(0, 0, r - 1);
    const text = this.add.text(0, 0, label, {
      fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#ffffff', stroke: '#2b2d42', strokeThickness: 3,
    }).setOrigin(0.5);
    const nose = this.add.graphics();
    nose.fillStyle(0xf2efe6).fillTriangle(-5, 0, 5, 0, 0, 6);
    c.add([g, text, nose]);
    return { c, nose };
  }

  private place(t: Token, p: Pos, facing: Facing): void {
    t.c.setPosition(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2).setDepth(10 + p.y);
    this.setFacing(t, facing);
  }

  private setFacing(t: Token, f: Facing): void {
    const d = DIRS[f];
    t.nose.setPosition(d.x * 21, d.y * 21).setRotation(Math.atan2(d.y, d.x) - Math.PI / 2);
    if ('facing' in t) (t as NpcToken).facing = f;
  }

  /** A ring on what the A button would use, or on a tapped destination. */
  private drawRing(dest?: Pos): void {
    if (!this.ring) return;
    this.ring.clear();
    if (dest) {
      this.ring.lineStyle(3, 0x6fb7ff).strokeEllipse(dest.x * TILE + TILE / 2, dest.y * TILE + TILE / 2 + 8, 30, 12);
      return;
    }
    if (this.paused) return;
    const t = interactTarget(this.map, this.session.state.story, this.pos, this.npcAt());
    if (!t) return;
    const cx = t.at.x * TILE + TILE / 2;
    const cy = t.at.y * TILE + TILE / 2;
    this.ring.lineStyle(3, 0xf4d35e).strokeEllipse(cx, cy + 14, 44, 16);
    this.ring.lineStyle(2, 0xf4d35e, 0.6).strokeRoundedRect(cx - TILE / 2 + 2, cy - TILE / 2 + 2, TILE - 4, TILE - 4, 8);
  }

  private drawObjects(): void {
    for (const o of this.map.objects) this.redrawObject(o);
  }

  private redrawObject(o: FieldObject): void {
    const shown = activeObjects(this.map, this.session.state.story).includes(o);
    let c = this.objects.get(o.id);
    if (!shown) {
      c?.destroy();
      this.objects.delete(o.id);
      return;
    }
    if (!c) {
      c = this.add.container(o.x * TILE + TILE / 2, o.y * TILE + TILE / 2).setDepth(10 + o.y);
      this.objects.set(o.id, c);
    }
    c.removeAll(true);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3).fillEllipse(0, 16, 36, 10);
    switch (o.kind) {
      case 'sign':
        g.fillStyle(0x5e3b1a).fillRect(-3, -2, 6, 20);
        g.fillStyle(0x8a5a2b).fillRoundedRect(-17, -18, 34, 20, 4);
        g.lineStyle(2, 0x3b2410).strokeRoundedRect(-17, -18, 34, 20, 4);
        g.lineStyle(2, 0xe8d8b0).lineBetween(-11, -12, 11, -12).lineBetween(-11, -6, 7, -6);
        break;
      case 'chest': {
        const open = chestLoot(this.session.state.story, o) === null;
        g.fillStyle(0x7a4f27).fillRoundedRect(-16, -6, 32, 20, 3);
        g.lineStyle(2, 0x3b2410).strokeRoundedRect(-16, -6, 32, 20, 3);
        if (open) {
          g.fillStyle(0x2a1a0c).fillRect(-14, -6, 28, 6);
          g.fillStyle(0x8a5a2b).fillRoundedRect(-16, -22, 32, 12, 3);
        } else {
          g.fillStyle(0x8a5a2b).fillRoundedRect(-16, -14, 32, 10, { tl: 6, tr: 6, bl: 0, br: 0 });
          g.fillStyle(0xd8b24a).fillRect(-3, -7, 6, 7);
        }
        g.fillStyle(0xd8b24a).fillRect(-16, 2, 32, 3);
        break;
      }
      case 'shrine':
        g.fillStyle(0x8c8577).fillRect(-12, -6, 24, 22);
        g.fillStyle(0xa8a8a0).fillRect(-15, -10, 30, 6).fillRect(-15, 14, 30, 4);
        g.fillStyle(0x6a4cff, 0.35).fillCircle(0, -18, 11);
        g.fillStyle(0xb7a6ff).fillCircle(0, -18, 6);
        break;
      case 'shop':
        g.fillStyle(0x8a5a2b).fillRect(-20, -2, 40, 16);
        g.lineStyle(2, 0x3b2410).strokeRect(-20, -2, 40, 16);
        for (let i = 0; i < 4; i++) g.fillStyle(i % 2 ? 0xf2efe6 : 0xd9a441).fillRect(-20 + i * 10, -20, 10, 10);
        g.fillStyle(0x63d471).fillCircle(-8, -5, 4);
        g.fillStyle(0xe5533d).fillCircle(4, -5, 4);
        break;
      case 'camp':
        g.fillStyle(0x5e3b1a).fillRoundedRect(-16, 4, 32, 6, 3);
        g.fillStyle(0x7a4f27).fillRoundedRect(-14, 8, 28, 6, 3);
        g.fillStyle(0xff7a30).fillTriangle(-9, 6, 9, 6, 0, -16);
        g.fillStyle(0xf4d35e).fillTriangle(-5, 6, 5, 6, 0, -7);
        break;
    }
    c.add(g);
  }

  private makeFieldTextures(): void {
    if (this.textures.exists('f-floor')) return;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    const noise = (i: number) => {
      const x = Math.sin(i * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    };
    const grass = () => {
      g.fillStyle(0x4f8a3c).fillRect(0, 0, TILE, TILE);
      g.fillStyle(0x3f7330);
      for (let i = 0; i < 7; i++) g.fillRect(4 + noise(i) * 38, 4 + noise(i + 9) * 38, 2, 4);
    };
    const draw = (name: string, fn: () => void) => {
      g.clear();
      fn();
      g.generateTexture(name, TILE, TILE);
    };
    draw('f-floor', () => {
      g.fillStyle(0xa39d90).fillRect(0, 0, TILE, TILE);
      g.lineStyle(2, 0x857f73);
      for (let row = 0; row < 3; row++) {
        const y = row * 16;
        g.lineBetween(0, y, TILE, y);
        for (let x = row % 2 ? 8 : 0; x < TILE; x += 16) g.lineBetween(x, y, x, y + 16);
      }
      g.fillStyle(0xb5afa2);
      for (let i = 0; i < 4; i++) g.fillRect(3 + noise(i + 40) * 38, 3 + noise(i + 44) * 38, 4, 2);
    });
    draw('f-building', () => {
      g.fillStyle(0x7a3b2e).fillRect(0, 0, TILE, TILE);
      g.lineStyle(2, 0x5e2a20);
      for (let y = 6; y < TILE; y += 8) g.lineBetween(0, y, TILE, y);
      for (let y = 0; y < TILE; y += 8) for (let x = (y / 8) % 2 ? 6 : 0; x < TILE; x += 12) g.lineBetween(x, y, x, y + 6);
      g.fillStyle(0x93503f).fillRect(0, 0, TILE, 3);
    });
    draw('f-door', () => {
      g.fillStyle(0xc9b48a).fillRect(0, 0, TILE, TILE);
      g.lineStyle(2, 0x9c8a66).strokeRect(1, 1, TILE - 2, TILE - 2);
      g.fillStyle(0x5e3b1a).fillRoundedRect(12, 8, 24, 40, { tl: 12, tr: 12, bl: 0, br: 0 });
      g.lineStyle(2, 0x3b2410).lineBetween(24, 10, 24, TILE);
      g.fillStyle(0xd8b24a).fillCircle(30, 30, 2.5);
    });
    draw('f-shrub', () => {
      grass();
      g.fillStyle(0x1f4d22).fillCircle(24, 26, 15);
      g.fillStyle(0x2d6a30).fillCircle(19, 21, 9).fillCircle(30, 23, 8);
      g.fillStyle(0xc0392b).fillCircle(16, 28, 2).fillCircle(31, 31, 2);
    });
    g.destroy();
  }

  // ------------------------------------------------------------------ on-screen controls

  private buildControls(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const touch = this.sys.game.device.input.touch || W < 640;
    const button = (x: number, y: number, label: string, size: number, onDown: () => void, onUp?: () => void, id?: string) => {
      const bg = this.add.rectangle(x, y, size, size, 0x1d1f2b, 0.72).setStrokeStyle(2, 0x3a3e55).setScrollFactor(0).setDepth(1000).setInteractive({ useHandCursor: true });
      const t = this.add.text(x, y, label, { fontFamily: FONT, fontSize: size > 60 ? '24px' : '16px', fontStyle: 'bold', color: '#f2efe6' })
        .setOrigin(0.5).setScrollFactor(0).setDepth(1001);
      bg.on('pointerdown', () => {
        bg.setFillStyle(0x2b4d7a, 0.9);
        onDown();
      });
      const up = () => {
        bg.setFillStyle(0x1d1f2b, 0.72);
        onUp?.();
      };
      bg.on('pointerup', up);
      bg.on('pointerout', up);
      if (id) bg.setName(id);
      this.ui.push(bg, t);
    };
    const pad = 14;
    if (touch) {
      const cx = pad + BTN * 1.5;
      const cy = H - pad - BTN * 1.5;
      const dirs: Array<[Facing, number, number, string]> = [['up', 0, -1, '▲'], ['down', 0, 1, '▼'], ['left', -1, 0, '◀'], ['right', 1, 0, '▶']];
      for (const [d, dx, dy, label] of dirs) {
        button(cx + dx * BTN, cy + dy * BTN, label, BTN, () => {
          if (this.paused) return;
          this.held = d;
        }, () => {
          if (this.held === d) this.held = null;
        }, `pad-${d}`);
      }
      button(W - pad - BTN / 2, H - pad - BTN * 1.2, 'A', BTN + 8, () => !this.paused && !this.moving && this.act(), undefined, 'btn-a');
      button(W - pad - BTN * 1.9, H - pad - BTN / 2, 'Menu', BTN, () => !this.paused && this.openMenu(), undefined, 'btn-menu');
    } else {
      button(W - pad - 40, pad + 28, 'Menu', 64, () => !this.paused && this.openMenu(), undefined, 'btn-menu');
    }
  }

  /** Canvas-to-page coordinates of a tile centre (headless tests tap with this). */
  private tileToClient(x: number, y: number): { x: number; y: number } {
    const cam = this.cameras.main;
    const gx = (x * TILE + TILE / 2 - cam.worldView.x) * cam.zoom + cam.x;
    const gy = (y * TILE + TILE / 2 - cam.worldView.y) * cam.zoom + cam.y;
    const rect = this.game.canvas.getBoundingClientRect();
    return { x: rect.left + (gx * rect.width) / this.scale.width, y: rect.top + (gy * rect.height) / this.scale.height };
  }
}
