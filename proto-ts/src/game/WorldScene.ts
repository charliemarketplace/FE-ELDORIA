import Phaser from 'phaser';
import type { Session } from '../rpg/session';
import type { Facing, Look, WorldPos } from '../rpg/types';
import { controlsLayout, fieldGameSize, fieldView, type Box, type ControlsLayout, type FieldView } from '../world/camera';
import { setPadField, setPadLayout } from '../ui/gbaPad';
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
  foeGroups,
  facingToward,
  interactTarget,
  key,
  openChest,
  parseField,
  passable,
  path,
  pathNextTo,
  legendOf,
  spawnPos,
  step,
  targetAt,
  terrainAt,
  triggerAt,
  walkable,
  type Field,
  type Target,
} from '../world/field';
import { FieldGate } from '../world/gate';
import { LABEL_GAP, placeLabels, type LabelItem } from '../world/labels';
import { ensureWorldFlags, loadWorld } from '../world/load';
import type { FieldObject, NpcPlacement, ObjectKind, Pos, Terrain, World, WorldMap } from '../world/types';
import { lookFigure } from '../rpg/castSprites';
import { crispTexture } from './hidpi';
import { preloadTiles, TilePainter } from './tiles';
import { addPaintedMap, CHANGED_TILE_DEPTH, preloadPaintedMap } from './paintedMap';
import { addFigure, HATERADE_GREEN, makeTerrainTextures, preloadSpriteSheets, TILE, turnFigure } from './art';

/**
 * What the field asks the lead to do. talk, use, battle and menu pause the scene first; call resume()
 * when the view on top closes. moved() does not pause and needs no resume.
 */
export interface WorldHooks {
  talk(npcId: string): void;
  /** kind: sign (ref = its text), chest (ref = what was found, '' when empty), shrine (respec view id), shop (shop id), camp. */
  use(objectId: string, kind: ObjectKind, ref: string): void;
  battle(battleId: string): void;
  menu(): void;
  /**
   * The leader finished a step, or arrived on a new map. session.state.world already holds the new
   * position (and the new map, which is drawn and taking input). Does not pause the scene.
   */
  moved(): void;
}

export interface WorldInit {
  session: Session;
  hooks: WorldHooks;
  /** Defaults to the YAML in proto-ts/world/. */
  world?: World;
  /** Set by the scene itself when it restarts after taking an exit: call hooks.moved() once the new map is up. */
  arrived?: boolean;
}

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
const STEP_MS = 170;
const RUN_MS = 95;
/** Windows and dialogue boxes over the field (the lead's main.ts pauses the field while one is open). */
const OVERLAY = '#ui > .scrim, #ui > .dlg';
const LABEL_DEPTH = 900;

const TEX: Record<Terrain, string> = {
  grass: 't-grass', road: 't-road', floor: 'f-floor', wall: 't-wall', water: 't-water',
  tree: 't-forest', building: 'f-building', door: 'f-door', bridge: 't-bridge', shrub: 'f-shrub',
};

const color = (css: string): number => Phaser.Display.Color.HexStringToColor(css).color;
const initials = (name: string): string =>
  name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
const overlayOpen = (): boolean => typeof document !== 'undefined' && !!document.querySelector(OVERLAY);
const capFirst = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * The field changes the game canvas to the window's shape while it runs and puts the old size back
 * when it sleeps (a battle starts) or is removed, because the battle layout keeps its own size.
 */
let sizeBefore: { w: number; h: number } | null = null;
let sizeOwner: WorldScene | null = null;

interface Token {
  c: Phaser.GameObjects.Container;
  nose: Phaser.GameObjects.Graphics;
  /** A pixel figure (or sprite sheet) that turns to face where it walks; none for the old shape tokens. */
  fig?: { img: Phaser.GameObjects.Image; id: string };
}

/** A name label over an NPC or a landmark: its own object above every token, so nothing covers it. */
interface Label {
  c: Phaser.GameObjects.Container;
  text: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Container | null;
  news: boolean;
  /** Offset from the anchor (token centre), set by layoutLabels. */
  dx: number;
  dy: number;
}

interface NpcToken extends Token {
  placement: NpcPlacement;
  at: Pos;
  facing: Facing;
  label: Label;
  moving: boolean;
}

export class WorldScene extends Phaser.Scene {
  private session!: Session;
  private hooks!: WorldHooks;
  private world!: World;
  private frontEl: HTMLElement | null = null;
  private map!: WorldMap;
  private field!: Field;
  private pos!: WorldPos;
  private leader!: Token;
  private followers: Token[] = [];
  /** Squares the leader walked, newest first; followers stand on trail[0], trail[1] ... */
  private trail: Pos[] = [];
  private npcs = new Map<string, NpcToken>();
  private objects = new Map<string, Phaser.GameObjects.Container>();
  private objectLabels = new Map<string, Label>();
  private ring!: Phaser.GameObjects.Graphics;
  private gate = new FieldGate(false);
  private queue: Pos[] = [];
  /** Talk to / use this once the walk ends next to it. */
  private pending: Target | null = null;
  private held: Facing | null = null;
  private keys: Partial<Record<string, Phaser.Input.Keyboard.Key>> = {};
  private ui: Phaser.GameObjects.GameObject[] = [];
  private wanderTick = 0;
  private unsub: (() => void) | null = null;
  private quietUntil = 0;
  /** performance.now() of the last pause or resume: key presses from before it belong to the view that closed. */
  private inputFrom = 0;
  private arrivedByExit = false;
  /** Roaming foe groups drawn on the map (D-355), by trigger id. */
  private foes = new Map<string, { tok: Token; label: Label; at: Pos }>();
  /** The leader's square before the last step: a roaming group attacks on a step into its range (D-355). */
  private prevPos: Pos | null = null;
  private restarting = false;
  private controls!: ControlsLayout;
  private view!: FieldView;
  /** The game size this layout was built for. */
  private builtFor = { w: 0, h: 0 };
  /** The pad layout setting the scene was built with; a change in Settings rebuilds the scene. */
  private builtPref = 'auto';
  /** B is held on the pad. */
  private running = false;
  private onWindowResize: (() => void) | null = null;
  /** Draws the on-screen controls at zoom 1; the main camera draws the zoomed world. */
  private uiCam!: Phaser.Cameras.Scene2D.Camera;
  private buildingUi = false;
  /** A staged cutscene is playing (src/ui/stagedCutscene.ts drives it through the Stage methods below). */
  private staging = false;
  /** Tokens that a staged cutscene brought on (cast members not standing on the map). */
  private extras = new Map<string, Token>();
  /** Party tokens that a staged cutscene moved on their own: they stop trailing the leader. */
  private placed = new Set<Token>();
  /** Finish the running staged moves and camera pans at once (a tap during the scene). */
  private finishers = new Set<() => void>();
  private resizeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    super('world');
  }

  init(data: WorldInit): void {
    this.session = data.session;
    this.hooks = data.hooks;
    this.world = data.world ?? loadWorld();
    this.npcs = new Map();
    this.objects = new Map();
    this.objectLabels = new Map();
    this.followers = [];
    this.trail = [];
    this.queue = [];
    this.pending = null;
    this.held = null;
    // After a map change under an open window (or a relayout), stay paused until the lead resumes.
    this.gate = new FieldGate(overlayOpen());
    this.quietUntil = 0;
    this.inputFrom = performance.now();
    this.ui = [];
    this.arrivedByExit = !!data.arrived;
    this.foes = new Map();
    this.prevPos = null;
    this.restarting = false;
  }

  preload(): void {
    preloadSpriteSheets(this);
    preloadTiles(this);
    const map = this.world.maps[this.session.state.world.map] ?? Object.values(this.world.maps)[0];
    if (map) preloadPaintedMap(this, 'field', map.id);
  }

  create(): void {
    if (!this.textures.exists('t-grass')) makeTerrainTextures(this);
    this.makeFieldTextures();
    this.applyFieldSize();
    const s = this.session.state;
    ensureWorldFlags(s.story, this.world);
    this.map = this.world.maps[s.world.map] ?? Object.values(this.world.maps)[0];
    this.field = parseField(this.map);
    this.pos = walkable(this.field, s.world.x, s.world.y) && s.world.map === this.map.id ? { ...s.world } : spawnPos(this.map);
    s.world = { ...this.pos };

    const W = this.scale.width;
    const H = this.scale.height;
    this.builtFor = { w: W, h: H };
    // Two cameras: the main one zooms the world, the UI one draws the buttons unzoomed.
    // Every object added from here on is shown by exactly one of them.
    this.uiCam = this.cameras.add(0, 0, W, H, false, 'ui');
    this.buildingUi = false;
    this.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, this.sortToCamera, this);
    // The game pad is HTML (src/ui/gbaPad.ts). Its layout decides how much of the canvas the map may use.
    const touch = this.sys.game.device.input.touch;
    const pref = this.session.state.settings.controls ?? 'auto';
    const cssPerGame = Math.min(window.innerWidth / W, window.innerHeight / H) || 1;
    this.builtPref = pref;
    this.controls = controlsLayout(W, H, touch, pref, cssPerGame);
    const room = setPadLayout(this.controls.kind);
    if (this.controls.kind === 'deck' && room.deck) this.controls = controlsLayout(W, H, touch, pref, cssPerGame, room.deck);
    setPadField({
      dir: (d) => {
        if (d && !this.gate.live) return;
        this.held = d;
      },
      a: () => {
        if (this.gate.live && !this.gate.moving) this.act();
      },
      b: (down) => {
        this.running = down;
      },
      start: () => {
        if (this.gate.live) this.requestMenu();
      },
    });
    const mapW = this.field.w * TILE;
    const mapH = this.field.h * TILE;
    this.view = fieldView({ canvasW: W, canvasH: H, mapW, mapH, top: this.controls.top, bottom: this.controls.bottom, tile: TILE, center: this.controls.kind !== 'desk' });

    // The map, and a border of its own edge squares (dimmed) so the view is never empty.
    const m = this.view.margin;
    const painter = new TilePainter(this);
    const field = this.field;
    const at = (x: number, y: number): string | null =>
      terrainAt(field, Math.min(field.w - 1, Math.max(0, x)), Math.min(field.h - 1, Math.max(0, y))) ?? null;
    // The painted layer covers the map itself; the dimmed border keeps its tiles.
    const paintedAt = addPaintedMap(this, 'field', this.map.id, field.w, field.h, TILE);
    const legend = legendOf(this.map);
    for (let y = -m.top; y < this.field.h + m.bottom; y++) {
      for (let x = -m.left; x < this.field.w + m.right; x++) {
        const inside = x >= 0 && y >= 0 && x < this.field.w && y < this.field.h;
        const cx = Math.min(this.field.w - 1, Math.max(0, x));
        const cy = Math.min(this.field.h - 1, Math.max(0, y));
        const t = terrainAt(this.field, cx, cy);
        if (!t) continue;
        const slot = painter.paint(null, t, x, y, at, x * TILE + TILE / 2, y * TILE + TILE / 2, TEX[t]);
        if (!inside) {
          slot.base.setTint(0x8f8f9a);
          slot.edge?.setTint(0x8f8f9a);
        }
        // Over a painting, a square whose terrain differs from the painted layout shows its tile on top.
        if (inside && paintedAt) {
          const ch = paintedAt(x, y);
          const depth = ch !== null && legend[ch] === t ? 0 : CHANGED_TILE_DEPTH;
          slot.base.setDepth(depth);
          slot.edge?.setDepth(depth);
        }
      }
    }
    this.ring = this.add.graphics().setDepth(5);
    this.tweens.add({ targets: this.ring, alpha: { from: 1, to: 0.35 }, duration: 600, yoyo: true, repeat: -1 });

    this.drawObjects();
    this.syncNpcs();
    this.syncFoes();
    const members = s.party.members.slice(0, 4);
    const lead = members[0];
    this.leader = this.makeToken(lead?.look ?? { color: '#2b2d42', shape: 'circle' }, initials(lead?.name ?? 'You'), true);
    this.place(this.leader, this.pos, this.pos.facing);
    for (const mem of members.slice(1)) {
      const t = this.makeToken(mem.look, initials(mem.name), true);
      this.place(t, this.pos, this.pos.facing);
      this.followers.push(t);
    }
    this.leader.c.setDepth(10.5 + this.pos.y);

    const cam = this.cameras.main;
    const v = this.view;
    cam.setZoom(v.zoom);
    cam.setBounds(v.bounds.x, v.bounds.y, v.bounds.w, v.bounds.h);
    cam.startFollow(this.leader.c, true, 0.2, 0.2, 0, v.followY);
    cam.centerOn(this.leader.c.x, this.leader.c.y - v.followY);
    cam.fadeIn(200, 223, 230, 242);

    this.bindKeys();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.some((o) => this.ui.includes(o))) return;
      this.onTap(p);
    });
    this.time.addEvent({ delay: 1400, loop: true, callback: () => this.wander() });
    this.unsub = this.session.on(() => this.refresh());
    const stop = (): void => {
      setPadField(null);
      this.running = false;
      this.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, this.sortToCamera, this);
      this.unsub?.();
      this.unsub = null;
      if (this.onWindowResize) window.removeEventListener('resize', this.onWindowResize);
      this.onWindowResize = null;
      if (this.resizeTimer) clearTimeout(this.resizeTimer);
      this.resizeTimer = null;
      this.frontEl?.remove();
      this.frontEl = null;
    };
    // A restart emits SHUTDOWN; game.scene.remove (quit, load) emits only DESTROY in Phaser 3.90.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stop();
      if (!this.restarting) this.restoreGameSize();
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      stop();
      this.restoreGameSize();
    });
    this.events.off(Phaser.Scenes.Events.SLEEP, this.onSleep, this);
    this.events.off(Phaser.Scenes.Events.WAKE, this.onWake, this);
    this.events.on(Phaser.Scenes.Events.SLEEP, this.onSleep, this);
    this.events.on(Phaser.Scenes.Events.WAKE, this.onWake, this);
    this.onWindowResize = () => {
      if (this.resizeTimer) clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => this.relayoutIfNeeded(), 200);
    };
    window.addEventListener('resize', this.onWindowResize);
    this.layoutLabels();
    this.positionLabels();
    this.drawRing();

    const scene = this;
    (window as unknown as { __world?: unknown }).__world = {
      scene,
      get pos() {
        return scene.pos;
      },
      tileToClient: (x: number, y: number) => this.tileToClient(x, y),
      isIdle: () => !this.gate.moving && !this.queue.length,
      /** Test hook: walk to a square as if it was tapped (it need not be on screen). */
      walkTo: (x: number, y: number) => this.walkTo({ x, y }),
      layout: () => ({ zoom: this.view.zoom, controls: this.controls.kind, size: { ...this.builtFor } }),
    };

    if (this.arrivedByExit) {
      this.arrivedByExit = false;
      // The new map is drawn and session.state.world holds it: now the lead may save and count the step.
      this.hooks.moved();
      // An ambush (D-355): a bandit band on this map steps out and demands its toll as the party comes in. Only on
      // arrival, so a band that won a fight does not ask again the moment the party is back on its feet.
      const ambush = activeNpcs(this.map, this.session.state.story).find((n) => n.ambush);
      if (ambush) {
        this.time.delayedCall(450, () => {
          if (!this.gate.live || this.staging || this.restarting) return;
          const tok = this.npcs.get(ambush.id);
          if (tok) this.setFacing(tok, facingToward(tok.at, this.pos));
          this.hooks.talk(ambush.npc);
        });
      }
    }
  }

  private sortToCamera(go: Phaser.GameObjects.GameObject): void {
    if (this.buildingUi) this.cameras.main.ignore(go);
    else this.uiCam.ignore(go);
  }

  /** Stop taking input (a menu or dialogue is open over the field). */
  pause(): void {
    this.gate.pause();
    this.held = null;
    this.queue = [];
    this.pending = null;
    this.inputFrom = performance.now();
  }

  /** Take input again and redraw NPCs and objects from the story state. Does nothing during a map change. */
  resume(): void {
    if (this.gate.changing) return;
    if ((this.session.state.settings.controls ?? 'auto') !== this.builtPref) {
      this.restartHere(false);
      return;
    }
    const after = this.gate.resume();
    // The key that closed the view on top (Enter, Esc) reaches Phaser a frame later; ignore it.
    this.quietUntil = this.time.now + 250;
    this.inputFrom = performance.now();
    this.refresh();
    if (after === 'arrive') this.runSquare();
  }

  /** Input is live (not paused, no map change, and not in the moment right after a resume). */
  private awake(e?: KeyboardEvent): boolean {
    if (e && e.timeStamp && e.timeStamp < this.inputFrom) return false;
    return this.gate.live && this.time.now >= this.quietUntil;
  }

  get isPaused(): boolean {
    return this.gate.paused;
  }

  // ------------------------------------------------------------------ canvas size

  private applyFieldSize(): void {
    const want = fieldGameSize(window.innerWidth, window.innerHeight);
    const sc = this.scale;
    if (!sizeBefore) sizeBefore = { w: sc.width, h: sc.height };
    sizeOwner = this;
    if (sc.width !== want.w || sc.height !== want.h) sc.setGameSize(want.w, want.h);
  }

  private restoreGameSize(): void {
    if (sizeOwner !== this || !sizeBefore) return;
    const b = sizeBefore;
    sizeBefore = null;
    sizeOwner = null;
    if (this.scale.width !== b.w || this.scale.height !== b.h) this.scale.setGameSize(b.w, b.h);
  }

  private onSleep(): void {
    this.restoreGameSize();
  }

  private onWake(): void {
    this.applyFieldSize();
    if (this.scale.width !== this.builtFor.w || this.scale.height !== this.builtFor.h) this.restartHere(false);
  }

  /** The window changed shape: rebuild the layout if the field's canvas size changes. */
  private relayoutIfNeeded(): void {
    if (!this.sys.isActive() || this.gate.changing) return;
    const want = fieldGameSize(window.innerWidth, window.innerHeight);
    if (want.w === this.builtFor.w && want.h === this.builtFor.h) return;
    this.applyFieldSize();
    this.restartHere(false);
  }

  private restartHere(arrived: boolean): void {
    this.restarting = true;
    this.scene.restart({ session: this.session, hooks: this.hooks, world: this.world, arrived } satisfies WorldInit);
  }

  // ------------------------------------------------------------------ loop

  update(): void {
    this.positionLabels();
    if (!this.gate.live || this.gate.moving) return;
    if (this.gate.takeMenu()) return this.openMenu();
    if (!this.gate.canStep()) return;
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
    this.prevPos = { x: this.pos.x, y: this.pos.y };
    this.pos = next;
    this.save();
    this.gate.startStep();
    this.ring.clear();
    // B held on the pad: the party walks at about twice the pace.
    const ms = this.session.state.settings.reducedMotion ? 60 : this.running || this.keys.shift?.isDown ? RUN_MS : STEP_MS;
    this.setFacing(this.leader, dir);
    this.leader.c.setDepth(10.5 + next.y);
    this.hop(this.leader, ms);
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
      if (fx !== f.c.x || fy !== f.c.y) this.hop(f, ms);
      this.tweens.add({ targets: f.c, x: fx, y: fy, duration: ms });
    });
    return true;
  }

  private arrived(): void {
    // Paused mid-step (a window opened): the square's exit or trigger runs when the field resumes.
    if (this.gate.arrive() === 'wait') return;
    this.runSquare();
  }

  /** What the square under the leader does: exit, then the step report, battle trigger, a waiting menu, a walk-to target. */
  private runSquare(): void {
    const exit = exitAt(this.map, this.pos.x, this.pos.y);
    if (exit) return this.changeMap(exitTarget(this.world, exit));
    this.hooks.moved();
    const trig = triggerAt(this.map, this.session.state, this.pos.x, this.pos.y, this.prevPos ?? undefined);
    if (trig) {
      this.pause();
      this.hooks.battle(trig.battle);
      return;
    }
    if (this.gate.takeMenu()) return this.openMenu();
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
    if (!this.gate.canSave()) return;
    this.session.state.world = { ...this.pos, map: this.map.id };
  }

  /**
   * Take an exit: pause, store the new position, fade, restart on the new map. hooks.moved() runs only
   * from the new map's create(), when it is drawn and saved, never during the fade.
   */
  private changeMap(to: WorldPos): void {
    this.pause();
    this.gate.beginChange();
    this.session.state.world = { ...to };
    this.cameras.main.fadeOut(180, 223, 230, 242);
    this.uiCam.fadeOut(180, 223, 230, 242);
    this.cameras.main.once('camerafadeoutcomplete', () => this.restartHere(true));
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
      // Hold Shift to walk faster, as holding B does on the game pad.
      shift: kb.addKey(K.SHIFT, false),
    };
    const act = (e: KeyboardEvent) => this.awake(e) && !this.gate.moving && this.act();
    kb.on('keydown-SPACE', act);
    kb.on('keydown-ENTER', act);
    kb.on('keydown-E', act);
    const menu = (e: KeyboardEvent) => this.awake(e) && this.requestMenu();
    kb.on('keydown-ESC', menu);
    kb.on('keydown-M', menu);
  }

  private onTap(p: Phaser.Input.Pointer): void {
    if (!this.gate.live) return;
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    const sq = { x: Math.floor(w.x / TILE), y: Math.floor(w.y / TILE) };
    const target = targetAt(this.map, this.session.state.story, sq, this.npcAt());
    if (target && adjacent(this.pos, target.at) && !this.gate.moving) {
      this.pos.facing = facingToward(this.pos, target.at);
      this.setFacing(this.leader, this.pos.facing);
      this.save();
      this.interact(target);
      return;
    }
    this.walkTo(sq);
  }

  /** Walk to a square, or next to the NPC or object on it. */
  private walkTo(sq: Pos): void {
    if (!this.gate.live) return;
    const target = targetAt(this.map, this.session.state.story, sq, this.npcAt());
    const blockers = this.blockers();
    if (target) {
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

  /** Menu key or button: open now, or stop at the next square and open it there. */
  private requestMenu(): void {
    const r = this.gate.requestMenu();
    if (r === 'open') this.openMenu();
    else if (r === 'later') {
      this.queue = [];
      this.pending = null;
      this.held = null;
    }
  }

  private openMenu(): void {
    this.pause();
    this.hooks.menu();
  }

  // ------------------------------------------------------------------ NPCs and labels

  /** Redraw what depends on the story: which NPCs stand here, their "!" marks, chests. */
  refresh(): void {
    if (!this.map || !this.ring) return;
    this.syncNpcs();
    this.syncFoes();
    for (const o of this.map.objects) this.redrawObject(o);
    this.layoutLabels();
    this.drawRing();
  }

  /** Roaming foe groups (D-355): a figure and a red name for each group still on the map; a beaten one goes. */
  private syncFoes(): void {
    const live = foeGroups(this.map, this.session.state);
    const ids = new Set(live.map((t) => t.id));
    for (const [id, f] of this.foes) {
      if (ids.has(id)) continue;
      f.tok.c.destroy();
      f.label.c.destroy();
      this.foes.delete(id);
    }
    for (const t of live) {
      if (this.foes.has(t.id)) continue;
      const tok = this.makeToken({ color: '#b8322b', shape: 'diamond', sprite: t.foe }, '', false);
      const at = { x: t.x, y: t.y };
      this.place(tok, at, 'left');
      const label = this.makeLabel(t.name ?? 'Foes');
      label.text.setColor('#8a1c1c');
      this.foes.set(t.id, { tok, label, at });
    }
  }

  private syncNpcs(): void {
    const story = this.session.state.story;
    const live = new Set(activeNpcs(this.map, story).map((n) => n.id));
    for (const [id, tok] of this.npcs) {
      if (!live.has(id)) {
        tok.c.destroy();
        tok.label.c.destroy();
        this.npcs.delete(id);
      }
    }
    for (const n of activeNpcs(this.map, story)) {
      if (!this.npcs.has(n.id)) {
        const def = this.world.npcs[n.npc];
        const tok = this.makeToken(def?.look ?? { color: '#888888', shape: 'circle' }, initials(def?.name ?? n.npc), false) as NpcToken;
        tok.placement = n;
        tok.at = { x: n.x, y: n.y };
        tok.facing = n.facing ?? 'down';
        tok.label = this.makeLabel(def?.name ?? n.npc);
        tok.moving = false;
        this.place(tok, tok.at, tok.facing);
        this.npcs.set(n.id, tok);
      }
    }
    for (const tok of this.npcs.values()) {
      this.setNews(tok.label, hasNews(this.world, this.session.story, this.session.state, tok.placement.npc, this.map.id));
    }
  }

  private makeLabel(name: string): Label {
    const c = this.add.container(0, 0).setDepth(LABEL_DEPTH);
    const text = this.add.text(0, 0, name, {
      fontFamily: FONT, fontSize: '13px', fontStyle: 'bold', color: '#1c2342', backgroundColor: '#fffdf6e8', padding: { x: 5, y: 2 }, resolution: 2,
    }).setOrigin(0.5);
    c.add(text);
    return { c, text, badge: null, news: false, dx: 0, dy: -LABEL_GAP };
  }

  /** The "!" sits at the left end of the name, inside the label, so it never covers the name. */
  private setNews(l: Label, news: boolean): void {
    if (l.news === news && (l.badge !== null) === news) return;
    l.news = news;
    l.badge?.destroy();
    l.badge = null;
    if (news) {
      const g = this.add.graphics();
      g.fillStyle(0xf4d35e).fillCircle(0, 0, 9);
      g.lineStyle(2, 0x1d1f2b).strokeCircle(0, 0, 9);
      const t = this.add.text(0, 0, '!', { fontFamily: FONT, fontSize: '14px', fontStyle: 'bold', color: '#1d1f2b', resolution: 2 }).setOrigin(0.5);
      l.badge = this.add.container(0, 0, [g, t]);
      l.c.add(l.badge);
      if (!this.session.state.settings.reducedMotion) this.tweens.add({ targets: l.badge, y: -3, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const w = this.labelWidth(l);
    l.text.setX(news ? 10 : 0);
    l.badge?.setX(-w / 2 + 9);
  }

  private labelWidth(l: Label): number {
    return l.text.width + (l.news ? 20 : 0);
  }

  /** Landmarks with `label: true` (the Stillwater Font) show their name. */
  private syncObjectLabels(): void {
    const shown = new Set(activeObjects(this.map, this.session.state.story).filter((o) => o.label).map((o) => o.id));
    for (const [id, l] of this.objectLabels) {
      if (!shown.has(id)) {
        l.c.destroy();
        this.objectLabels.delete(id);
      }
    }
    for (const o of this.map.objects) {
      if (shown.has(o.id) && !this.objectLabels.has(o.id)) {
        const l = this.makeLabel(capFirst(o.name));
        l.text.setColor('#5a3fb0');
        this.objectLabels.set(o.id, l);
      }
    }
  }

  /** Choose above or below for every label so none overlap and none leave the map. */
  private layoutLabels(): void {
    if (!this.field) return;
    this.syncObjectLabels();
    const items: LabelItem[] = [];
    const anchor = new Map<string, { x: number; y: number; l: Label }>();
    const at = (p: Pos) => ({ x: p.x * TILE + TILE / 2, y: p.y * TILE + TILE / 2 });
    for (const [id, tok] of this.npcs) {
      const a = at(tok.at);
      items.push({ id: `npc:${id}`, ax: a.x, ay: a.y, w: this.labelWidth(tok.label), h: tok.label.text.height });
      anchor.set(`npc:${id}`, { ...a, l: tok.label });
    }
    for (const [id, f] of this.foes) {
      const a = at(f.at);
      items.push({ id: `foe:${id}`, ax: a.x, ay: a.y, w: this.labelWidth(f.label), h: f.label.text.height });
      anchor.set(`foe:${id}`, { ...a, l: f.label });
    }
    const objs = activeObjects(this.map, this.session.state.story);
    for (const [id, l] of this.objectLabels) {
      const o = objs.find((x) => x.id === id);
      if (!o) continue;
      const a = at(o);
      items.push({ id: `obj:${id}`, ax: a.x, ay: a.y, w: this.labelWidth(l), h: l.text.height });
      anchor.set(`obj:${id}`, { ...a, l });
    }
    const tokens: Box[] = [...[...this.npcs.values()].map((t) => t.at), ...[...this.foes.values()].map((f) => f.at), ...objs].map((p) => ({ x: p.x * TILE + 6, y: p.y * TILE + 6, w: TILE - 12, h: TILE - 12 }));
    for (const p of placeLabels(items, { w: this.field.w * TILE, h: this.field.h * TILE }, tokens)) {
      const a = anchor.get(p.id)!;
      a.l.dx = p.x - a.x;
      a.l.dy = p.y - a.y;
    }
  }

  /** Labels follow their NPC while it walks, and slide back inside the view when their NPC is on screen. */
  private positionLabels(): void {
    const v = this.cameras.main.worldView;
    const fit = (l: Label, ax: number, ay: number): void => {
      // A label whose NPC is off screen hides (no stray letters at the edge); one whose NPC is on screen stays whole.
      const onScreen = ax > v.x && ax < v.right && ay > v.y && ay < v.bottom;
      // A staged cutscene shows speech over the heads, so the name labels step aside.
      l.c.setVisible(onScreen && !this.staging);
      const half = this.labelWidth(l) / 2;
      const x = onScreen ? Math.min(v.right - half - 2, Math.max(v.x + half + 2, ax + l.dx)) : ax + l.dx;
      l.c.setPosition(x, ay + l.dy);
    };
    for (const tok of this.npcs.values()) fit(tok.label, tok.c.x, tok.c.y);
    for (const f of this.foes.values()) fit(f.label, f.tok.c.x, f.tok.c.y);
    for (const [id, l] of this.objectLabels) {
      const o = this.map.objects.find((x) => x.id === id);
      if (o) fit(l, o.x * TILE + TILE / 2, o.y * TILE + TILE / 2);
    }
  }

  /** Wandering NPCs take one step now and then, within their radius, never next to the leader. */
  private wander(): void {
    if (!this.gate.live) return;
    const busy = this.blockers();
    busy.add(key(this.pos.x, this.pos.y));
    for (const t of this.trail) busy.add(key(t.x, t.y));
    let stepped = false;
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
      stepped = true;
      this.setFacing(tok, dir);
      tok.c.setDepth(10 + to.y);
      this.hop(tok, 320);
      this.tweens.add({
        targets: tok.c, x: to.x * TILE + TILE / 2, y: to.y * TILE + TILE / 2, duration: 320,
        onComplete: () => {
          tok.moving = false;
          this.drawRing();
        },
      });
    }
    if (stepped) this.layoutLabels();
  }

  // ------------------------------------------------------------------ drawing

  private makeToken(look: Look, label: string, party: boolean): Token {
    // A pixel figure (src/rpg/sprites.ts, src/rpg/castSprites.ts) or its sprite sheet. Heroes stand on the
    // crew's green ring; townsfolk stand on a plain shadow. The figure turns to show where it faces.
    const figId = lookFigure(look);
    const fig = figId ? addFigure(this, figId, party ? HATERADE_GREEN : null) : null;
    if (fig && figId) {
      const nose = this.add.graphics().setVisible(false);
      fig.c.add(nose);
      return { c: fig.c, nose, fig: { img: fig.img, id: figId } };
    }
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
    if (t.fig) turnFigure(this, t.fig.img, t.fig.id, f);
    t.nose.setPosition(d.x * 21, d.y * 21).setRotation(Math.atan2(d.y, d.x) - Math.PI / 2);
    if ('facing' in t) (t as NpcToken).facing = f;
  }
  /** A small hop while a figure walks one square, so the field reads as people walking. */
  private hop(t: Token, ms: number): void {
    if (!t.fig || this.session.state.settings.reducedMotion) return;
    const img = t.fig.img;
    this.tweens.killTweensOf(img);
    img.y = TILE / 2 - 2;
    this.tweens.add({ targets: img, y: TILE / 2 - 5, duration: ms / 2, yoyo: true, ease: 'Sine.easeOut' });
  }


  /** A ring on what the A button would use, or on a tapped destination. */
  /**
   * The box for what stands in front of the leader (D-276), as Fire Emblem names whatever the cursor is on: the
   * person's name and a line from their entry, or the object's name, and what A does. Out of combat A talks or uses.
   */
  private showFront(t: Target | null): void {
    const ui = document.getElementById('ui');
    if (!ui) return;
    if (!t) {
      if (this.frontEl) this.frontEl.hidden = true;
      return;
    }
    if (!this.frontEl) {
      this.frontEl = document.createElement('div');
      this.frontEl.className = 'f-info';
      this.frontEl.dataset.testid = 'front-info';
      ui.append(this.frontEl);
    }
    const el = this.frontEl;
    const name = document.createElement('div');
    name.className = 'f-info-name';
    const sub = document.createElement('div');
    sub.className = 'f-info-sub';
    const act = document.createElement('div');
    act.className = 'f-info-act';
    if (t.kind === 'npc') {
      const def = this.world.npcs[t.npc.npc];
      name.textContent = def?.name ?? t.npc.npc;
      sub.textContent = def?.bio ? def.bio.split(/(?<=[.!?])\s/)[0] : '';
      act.textContent = 'A Talk';
    } else {
      name.textContent = t.obj.name;
      sub.textContent = '';
      act.textContent = `A ${t.obj.kind === 'sign' ? 'Read' : t.obj.kind === 'chest' ? 'Open' : t.obj.kind === 'arena' ? 'Enter' : 'Use'}`;
    }
    el.replaceChildren(name, ...(sub.textContent ? [sub] : []), act);
    el.hidden = false;
  }

  private drawRing(dest?: Pos): void {
    if (!this.ring) return;
    this.ring.clear();
    if (!dest && this.gate.live) this.showFront(interactTarget(this.map, this.session.state.story, this.pos, this.npcAt()));
    else this.showFront(null);
    if (dest) {
      this.ring.lineStyle(3, 0x6fb7ff).strokeEllipse(dest.x * TILE + TILE / 2, dest.y * TILE + TILE / 2 + 8, 30, 12);
      return;
    }
    if (!this.gate.live) return;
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
      case 'inn':
        // A hanging inn sign with a lantern: post, arm, board, warm light.
        g.fillStyle(0x5e3b1a).fillRect(-14, -22, 4, 36).fillRect(-14, -22, 26, 4);
        g.fillStyle(0x8a5a2b).fillRoundedRect(-6, -16, 20, 14, 3);
        g.lineStyle(2, 0x3b2410).strokeRoundedRect(-6, -16, 20, 14, 3);
        g.fillStyle(0xf2efe6).fillRect(-3, -11, 14, 4);
        g.fillStyle(0xf4d35e, 0.45).fillCircle(4, 6, 8);
        g.fillStyle(0xf4d35e).fillRect(1, 2, 6, 8);
        break;
      case 'arena':
        // The Tutorial Arena's gate: two stone posts, a wooden beam, and a red banner with crossed swords.
        g.fillStyle(0x8c8577).fillRect(-20, -18, 8, 34).fillRect(12, -18, 8, 34);
        g.fillStyle(0xa8a8a0).fillRect(-22, -20, 12, 4).fillRect(10, -20, 12, 4);
        g.fillStyle(0x5e3b1a).fillRect(-22, -24, 44, 6);
        g.lineStyle(2, 0x3b2410).strokeRect(-22, -24, 44, 6);
        g.fillStyle(0xb8322a).fillRect(-9, -18, 18, 20);
        g.fillTriangle(-9, 2, 9, 2, 0, 8);
        g.lineStyle(2, 0xf2efe6).lineBetween(-5, -14, 5, -2).lineBetween(5, -14, -5, -2);
        g.lineStyle(2, 0xd8b24a).lineBetween(-7, -5, -3, -1).lineBetween(7, -5, 3, -1);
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
      crispTexture(this, name);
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


  // ------------------------------------------------------------------ staged cutscenes

  /** Start a staged cutscene: the camera stops following, the controls and name labels hide. */
  stageBegin(enter: Array<{ who: string; at: [number, number]; facing?: Facing }> = [], cast: string[] = []): void {
    this.pause();
    this.staging = true;
    this.placed.clear();
    this.cameras.main.stopFollow();
    for (const o of this.ui) (o as unknown as { setVisible(v: boolean): void }).setVisible(false);
    this.ring.clear();
    for (const e of enter) {
      if (this.actor(e.who)) continue;
      const def = this.world.npcs[e.who];
      if (!def) continue;
      const t = this.makeToken(def.look, initials(def.name), false);
      this.place(t, { x: e.at[0], y: e.at[1] }, e.facing ?? 'down');
      this.extras.set(e.who, t);
    }
    // A cast member who is in the party but not one of the four on the field (the Haterades have seven heroes)
    // steps out beside the leader for the scene.
    for (const who of cast) {
      if (this.actor(who)) continue;
      const m = this.session.state.party.members.find((c) => c.name.split(/\s+/)[0]?.toLowerCase() === who.toLowerCase());
      if (!m) continue;
      const t = this.makeToken(m.look, initials(m.name), true);
      this.place(t, this.pos, this.pos.facing);
      this.extras.set(who, t);
    }
  }

  /**
   * The token for a cast member: an NPC on this map (by NPC id), one the scene brought on, a party slot
   * (party.lead, party.scout ...) or a party member whose first name is the id (the Haterades' own heroes).
   */
  private actor(who: string): Token | null {
    const party = [this.leader, ...this.followers];
    const members = this.session.state.party.members.slice(0, party.length);
    if (who.startsWith('party.')) {
      const role = who.slice(6);
      const i = members.findIndex((m) => m.role === role);
      return party[i >= 0 ? i : 0] ?? null;
    }
    for (const tok of this.npcs.values()) if (tok.placement.npc === who) return tok;
    const extra = this.extras.get(who);
    if (extra) return extra;
    const i = members.findIndex((m) => m.name.split(/\s+/)[0]?.toLowerCase() === who.toLowerCase());
    return i >= 0 ? party[i] : null;
  }

  private squareOf(t: Token): Pos {
    return { x: Math.round((t.c.x - TILE / 2) / TILE), y: Math.round((t.c.y - TILE / 2) / TILE) };
  }

  /** Page coordinates of the point just over a cast member's head, for a speech bubble; null when not on the map or off screen. */
  stageHead(who: string): { x: number; y: number } | null {
    const t = this.actor(who);
    if (!t) return null;
    const p = this.worldToClient(t.c.x, t.c.y - TILE / 2 - 6);
    const r = this.game.canvas.getBoundingClientRect();
    if (p.x < r.left || p.x > r.right || p.y < r.top - 20 || p.y > r.bottom) return null;
    return p;
  }

  /** Walk a cast member to a square (shortest way round walls) or along squares. The party trails its leader. */
  stageMove(who: string, to: { to?: [number, number]; path?: [number, number][] }): Promise<void> {
    const t = this.actor(who);
    if (!t) return Promise.resolve();
    const from = this.squareOf(t);
    const route: Pos[] = to.path
      ? to.path.map(([x, y]) => ({ x, y }))
      : (to.to && path(this.field, from, { x: to.to[0], y: to.to[1] })) ?? (to.to ? [{ x: to.to[0], y: to.to[1] }] : []);
    const isLeader = t === this.leader;
    if (!isLeader) this.placed.add(t);
    const trailing = isLeader ? this.followers.filter((f) => !this.placed.has(f)) : [];
    const trail: Pos[] = trailing.map(() => from);
    const ms = this.session.state.settings.reducedMotion ? 80 : 260;
    return new Promise<void>((done) => {
      let fast = false;
      const finish = (): void => {
        fast = true;
      };
      this.finishers.add(finish);
      let prev = from;
      const stepTo = (n: number): void => {
        const sq = route[n];
        if (!sq) {
          this.finishers.delete(finish);
          done();
          return;
        }
        trail.unshift(prev);
        trail.length = trailing.length;
        const moveOne = (tok: Token, a: Pos, b: Pos, last: boolean): void => {
          if (a.x !== b.x || a.y !== b.y) this.setFacing(tok, facingToward(a, b));
          tok.c.setDepth(10.5 + b.y);
          const x = b.x * TILE + TILE / 2;
          const y = b.y * TILE + TILE / 2;
          if (fast) {
            tok.c.setPosition(x, y);
            if (last) stepTo(n + 1);
            return;
          }
          this.hop(tok, ms);
          this.tweens.add({ targets: tok.c, x, y, duration: ms, onComplete: last ? () => stepTo(n + 1) : undefined });
        };
        trailing.forEach((f, i) => moveOne(f, this.squareOf(f), trail[i], false));
        moveOne(t, prev, sq, true);
        prev = sq;
      };
      stepTo(0);
    });
  }

  /** Turn a cast member toward a way, or toward another cast member. */
  stageFace(who: string, to: string): void {
    const t = this.actor(who);
    if (!t) return;
    if (to === 'up' || to === 'down' || to === 'left' || to === 'right') return this.setFacing(t, to);
    const o = this.actor(to);
    if (o) this.setFacing(t, facingToward(this.squareOf(t), this.squareOf(o)));
  }

  /** Pan the camera to a cast member or a square. */
  stageCamera(to: string | [number, number], ms = 600): Promise<void> {
    const cam = this.cameras.main;
    let x: number;
    let y: number;
    if (typeof to === 'string') {
      const t = this.actor(to);
      if (!t) return Promise.resolve();
      x = t.c.x;
      y = t.c.y;
    } else {
      x = to[0] * TILE + TILE / 2;
      y = to[1] * TILE + TILE / 2;
    }
    y -= this.view.followY;
    if (this.session.state.settings.reducedMotion) ms = 0;
    return new Promise<void>((done) => {
      const finish = (): void => {
        this.finishers.delete(finish);
        cam.panEffect.reset();
        cam.centerOn(x, y);
        done();
      };
      if (ms <= 0) return finish();
      this.finishers.add(finish);
      cam.pan(x, y, ms, 'Sine.easeInOut', true, (_c: Phaser.Cameras.Scene2D.Camera, progress: number) => {
        if (progress >= 1 && this.finishers.has(finish)) finish();
      });
    });
  }

  /** The screen flashes a colour (a spell, a blow). */
  stageFlash(css: string): void {
    if (this.session.state.settings.reducedMotion) return;
    const c = Phaser.Display.Color.HexStringToColor(css);
    this.cameras.main.flash(380, c.red, c.green, c.blue);
  }

  /** A tap during the scene: every walk and pan in progress ends where it was going. */
  stageHurry(): void {
    for (const f of [...this.finishers]) f();
  }

  /**
   * End a staged cutscene. The leader stays where the scene left them (the party gathers on that square);
   * NPCs go back to their places on the map; the camera follows the leader again.
   */
  stageEnd(): void {
    this.stageHurry();
    this.finishers.clear();
    const lead = this.squareOf(this.leader);
    if (walkable(this.field, lead.x, lead.y)) {
      this.pos = { ...this.pos, x: lead.x, y: lead.y };
      this.save();
    }
    this.place(this.leader, this.pos, this.pos.facing);
    this.leader.c.setDepth(10.5 + this.pos.y);
    for (const f of this.followers) this.place(f, this.pos, this.pos.facing);
    this.trail = [];
    for (const t of this.extras.values()) t.c.destroy();
    this.extras.clear();
    for (const tok of this.npcs.values()) {
      tok.c.destroy();
      tok.label.c.destroy();
    }
    this.npcs.clear();
    this.placed.clear();
    this.staging = false;
    for (const o of this.ui) (o as unknown as { setVisible(v: boolean): void }).setVisible(true);
    const cam = this.cameras.main;
    cam.startFollow(this.leader.c, true, 0.2, 0.2, 0, this.view.followY);
    this.refresh();
  }

  /** Canvas-to-page coordinates of a tile centre (headless tests tap with this). */
  private tileToClient(x: number, y: number): { x: number; y: number } {
    return this.worldToClient(x * TILE + TILE / 2, y * TILE + TILE / 2);
  }

  private worldToClient(wx: number, wy: number): { x: number; y: number } {
    const cam = this.cameras.main;
    const gx = (wx - cam.worldView.x) * cam.zoom + cam.x;
    const gy = (wy - cam.worldView.y) * cam.zoom + cam.y;
    const rect = this.game.canvas.getBoundingClientRect();
    return { x: rect.left + (gx * rect.width) / this.scale.width, y: rect.top + (gy * rect.height) / this.scale.height };
  }
}
