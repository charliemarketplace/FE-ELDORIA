import Phaser from 'phaser';
import { takeAiTurn } from '../rules/ai';
import { AttackResult, Battle, BattleEvent, closeRange, Command, CURES, enlargeRounds, Outcome, SPELLS } from '../rules/battle';
import { distanceFeet, key, lineOfSight, Pos, Reach, samePos } from '../rules/grid';
import { Attack, casterLevelOf, drText, FAVORED_SHORT, favoredBonus, immuneToCrits, isEvil, isReserve, missileCount, reachOf, RESERVE, reservePower, SIZE_NAME, SPELL_KIND, spaceOf, SpellId, Unit } from '../rules/units';
import { preloadTiles, TilePainter, type TileSlot } from './tiles';
import { LEGEND } from '../rules/terrain';
import { addPaintedMap, CHANGED_TILE_DEPTH, preloadPaintedMap } from './paintedMap';
import { addFigure, figurePortrait, HATERADE_GREEN, makeHeroTexture, makeTerrainTextures, makeUnitTexture, preloadSpriteSheets, turnFigure } from './art';
import { cursorKey, cursorStep, facingFor, outline, pointVerb, roundBanner, rushSpeed, shakeFor, type CursorKey } from './juice';
import { CONFIRM_MS, padKind, pushPadField, setPadHint, setPadShortcutLabel, type PadShortcut } from '../ui/gbaPad';
import { unitFigure } from '../rpg/castSprites';
import { ACTION, clampScroll as clampAxis, COMMANDS, damagePopup, deskHud, flagSquares, frameUnits, MORE, phoneHud, type PhoneHud, turnZoom } from './battleUx';
import { MINI_COLOR, miniFrame, miniLayout, miniRoom, miniSquare } from './minimap';
import { duel, type Side } from './forecastCard';
import { equipRows, nextSpeed, rollLine, SPEED_NAME, SPEEDS, statusLines, unitRows } from './battleScreens';
import { actLabel, actParts, backStep, damageText, isCastSpell, type AbilityId, nextAct, nextTarget, openingSpell, padHintParts, ringNeighbour, ringPlace, sameAct, targetOrder, undoPress, type Act } from './actionBar';
import { knownSpells, noteCast, SCHOOLS, schoolsOf, SORT_LABEL, SORTS, sortOf, SPELL_INFO } from './spellBook';
import { attackOn, squareMenu, type MenuItem } from './squareMenu';
import { actKey, actRows, actTabLabel, actTabOf, actTabs, actValue, allActs, autoStarred, ringActs, starKeys, starredSpells, swapActStar, tabRows, toggleActStar, type ActionKey, type ActRow, type ActTab } from './actionBook';
import { h, openWindow } from '../ui/dom';
import { goRoundPlan, noAttackReason, noStepReason, planAt, planCommands, plansFullAttack, planTap, skipsPreview, type Plan, type TapMode } from './tapPlan';
import { Layout, TILE } from './layout';
import { extendTrail } from './route';
import { snapshotOf, type HpSnapshot } from './hpSnapshot';
import { FIGHTS, FightId, newBattle, nextFight } from '../scenario';
import { animMs, type BattleSpeed, type Facing, type SpellPrefs } from '../rpg/types';

export { layoutFor } from './layout';
export type { Layout };

/** HUD objects live far below the map in world space; a second camera shows them. */
const HUD_Y = 10000;
/** Phone zoom buttons live further down; a third camera shows them over the map's bottom-right corner. */
const OVER_Y = 20000;

/** Where the HUD's portrait, HP bar and button grid sit, on every layout. All y values are from the top of the HUD panel. */
interface HudGeo {
  pX: number;
  pSize: number;
  pTop: number;
  nx: number;
  hpBarY: number;
  /** Top of the button grid: the forecast panel must end above it. */
  btnTop: number;
}

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
// HUD colours: the light GBA look (cream panel, navy text). FL: brighter colours for numbers that float over the map.
/** The note while B waits for its second press to undo (D-356). */
const UNDO_NOTE = 'Press B again to undo your last action.';
const C = { panel: 0xfffdf6, panelEdge: 0x8794c4, text: '#1c2342', dim: '#5a6182', good: '#2c8a1c', bad: '#c0362a', gold: '#a26f00', warn: '#b45f00' };
const FL = { bad: '#ff6b5b', gold: '#f4d35e', warn: '#ffa53d' };

type Mode = TapMode;

interface Token {
  c: Phaser.GameObjects.Container;
  hp: Phaser.GameObjects.Graphics;
  tag: Phaser.GameObjects.Text;
  /** The figure itself, inside the container: it hops, bobs and flashes; the container moves square to square. */
  body: Phaser.GameObjects.Image | Phaser.GameObjects.Container;
  /** The images that flash white on a hit. */
  imgs: Phaser.GameObjects.Image[];
  /** A pixel figure that can turn (heroes, Haterades, townsfolk): its id and image. */
  turn?: { id: string; img: Phaser.GameObjects.Image; facing: Facing };
  /** The body's resting y inside the container. */
  by: number;
}

/** The map's zoom row: faded out while the forecast card is up (D-361). */
const ZOOM_BUTTONS = ['mapView', 'zoomOut', 'zoomIn', 'zoomFit'] as const;

interface Button {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  enabled: boolean;
  w: number;
}

/** Optional links from a battle to the RPG layer (src/main.ts). The battle runs the same without them. */
export interface BattleHooks {
  /** A moment in the fight, for tutorial hints: battle:previewed, battle:moved, battle:aoo-warned, battle:attacked, battle:turn-ended. */
  event?(name: string): void;
  /** The fight ended. Called once, a moment after the outcome shows. */
  end?(outcome: Outcome, battle: Battle): void;
  /** Undo rebuilt the fight as a new Battle object: the game must follow it, or the end of the fight goes unseen. */
  replaced?(battle: Battle): void;
  /** The fight changed (called with each HUD refresh, so often): the game fires in-battle story events (src/rpg/battleStory.ts). */
  story?(battle: Battle): void;
  /** The Battle speed setting, read each time so a change in Settings counts at once. Default normal. */
  speed?(): BattleSpeed;
  /** Change the Battle speed setting (Options in the map menu, the Speed shortcut on the pad deck). */
  setSpeed?(speed: BattleSpeed): void;
  /** The Fight menu setting: Expanded (true) or Simple. The View button and Start change it (D-257). */
  view?: { get(): boolean; set(expanded: boolean): void };
  /** Each caster's spell picker (D-286): stars, the book's tab, filters and sort. Kept in the hero's save. */
  spellPrefs?: { get(unitId: string): SpellPrefs | undefined; set(unitId: string, prefs: SpellPrefs): void };
}

/** What the scene starts (and restarts) with. Only battle and layout are needed; the rest has defaults. */
export interface BattleInit {
  battle: Battle;
  layout: Layout;
  /** Which Gravewatch Ford fight this is (the plain prototype's Next fight / Play again button). Default ghouls. */
  fight?: FightId;
  hooks?: BattleHooks;
  avoidAoO?: boolean;
  /** Settings > Confirm moves (D-319). Off: a tap on a square the hero can walk to without provoking moves there at once. Default on. */
  confirmMoves?: boolean;
  /** Left-hand phone layout (Settings): buttons and zoom mirrored. Default off. */
  leftHand?: boolean;
  sideName?: string;
  /** The fight's name, for the Status screen. */
  title?: string;
  /** Optional: each hero's token look by unit id (Character.look), drawn when the hero has no art. */
  looks?: Record<string, { color: string; shape: string; sprite?: string }>;
  /** The camera to keep when the scene restarts for a new layout (a phone turns, the browser bar hides): D-330. */
  camera?: CameraKeep;
}

/** The map camera across a scene restart: zoom, the world point at the view's center, and whether the player zoomed. */
export interface CameraKeep {
  zoom: number;
  cx: number;
  cy: number;
  userZoomed: boolean;
}

/** The spellbook sheet while it is open (D-286). */
interface BookState {
  u: Unit;
  /** The foe under the cursor or the plan's target: max damage counts against it. */
  target: Unit | null;
  /** The plan that was up when the book opened: a pick aims at the same square. */
  at: Pos | null;
  tab: ActTab;
  sel: number;
  /** The school grid is open, with the cursor on this school. */
  grid: number | null;
  /** The starred list is full: which star to drop for this action (D-359). */
  swap: { add: ActionKey; name: string; sel: number } | null;
  note: string;
  el: HTMLElement;
  give: () => void;
}


export class BattleScene extends Phaser.Scene {
  battle!: Battle;
  fight: FightId = 'ghouls';
  private hooks: BattleHooks = {};
  private sideName = 'The Haterades';
  private ended = false;
  /** The banner that says hidden foes remain (D-347) has shown this battle. */
  private searchShown = false;
  private L!: Layout;
  private tokens = new Map<string, Token>();
  private tiles = new Map<string, TileSlot>();
  /** The painted layer's layout character at a square, or null when the map has no painting. */
  private paintedAt: ((x: number, y: number) => string | null) | null = null;
  private painter!: TilePainter;
  private fieldGfx!: Phaser.GameObjects.Graphics;
  /** Chests on the map (D-348). */
  private lootGfx!: Phaser.GameObjects.Graphics;
  /** Loot bags on bodies and the EXIT marks of the free sweep (D-354): over fallen bodies, under standing units. */
  private bagGfx!: Phaser.GameObjects.Graphics;
  private exitTexts: Phaser.GameObjects.Text[] = [];
  private overlay!: Phaser.GameObjects.Graphics;
  private planGfx!: Phaser.GameObjects.Graphics;
  private queue: BattleEvent[] = [];
  /** Hit points each queued event left its unit with, so the HP bar drops hit by hit (D-343). */
  private snaps = new WeakMap<BattleEvent, HpSnapshot>();
  private busy = false;
  /** Repeat timer while the pad's cross is held. */
  private padTimer = 0;
  /** The player tapped (or pressed A or Enter) during the foes' turns: play the rest of them faster (D-256). */
  private rush = false;
  private mode: Mode = 'move';
  private plan: Plan | null = null;
  private moves = new Map<string, Reach>();
  private doubles = new Map<string, { mid: Pos; first: Reach; second: Reach }>();
  private steps: Pos[] = [];
  private withdraws = new Map<string, Reach>();
  private weapon = new Map<string, number>();
  /** Heroes whose Weapon button is on the Power Attack choice (D-228). */
  private powerOn = new Set<string>();
  /** Heroes with smite evil on the action bar (D-303): the next melee attack smites. */
  private smiteOn = new Set<string>();
  private spellPick = new Map<string, number>();
  /** What each hero used last: a caster's next turn starts with the spell on the action bar. */
  private lastAct = new Map<string, 'spell' | 'weapon'>();
  /** Each caster's spell picker (D-286), read once from hooks.spellPrefs. */
  private prefs = new Map<string, SpellPrefs | undefined>();
  /** The spellbook sheet while it is open (D-286), and the ring row over the forecast. */
  private book: BookState | null = null;
  private ringEl: HTMLElement | null = null;
  /** The map overview over the map view (D-331), while it is open. */
  private miniEl: HTMLElement | null = null;
  /** The camera to put back after a restart for a new layout (D-330). */
  private keepCamera: CameraKeep | null = null;
  /** The player zoomed this battle: turns keep their zoom from then on (D-330). */
  private userZoomed = false;
  /** Zoom and view center before Fit, so a second tap on Fit goes back (D-331). */
  private preFit: { zoom: number; cx: number; cy: number } | null = null;
  /** Map, -, + and Fit are faded out while the forecast card is up (D-361). */
  private zoomHidden = false;
  private fullAttack = true;
  /** B with nothing left to clear arms the undo; a second B within CONFIRM_MS runs it (D-356). */
  private undoArmedAt = 0;
  /** A class ability put in hand by L or the book (D-359), per hero. It overrides the weapon or spell until used. */
  private abilityOn = new Map<string, AbilityId>();
  /** Off by default: moves take the shortest route and only warn about attacks of opportunity. */
  private avoid = false;
  /** Settings > Confirm moves (D-319). */
  private confirmMoves = true;
  private ui: Record<string, Phaser.GameObjects.Text> = {};
  private hpBar!: Phaser.GameObjects.Graphics;
  private buttons: Record<string, Button> = {};
  private hoverText = '';
  private note = '';
  /** The square menu (D-271): A on a square lists what the hero can do there. */
  private menu: { at: Pos; items: MenuItem[]; sel: number; el: HTMLElement } | null = null;
  /** The square whose menu made the preview: B goes back to that menu. */
  private menuFrom: Pos | null = null;
  /** Details from the square menu: the preview with every number, in a card by the square. */
  private details = false;
  private detailEl: HTMLElement | null = null;
  /** The panel's lines for the preview before Simple cuts them: the Details card shows them all. */
  private fullLines: string[] = [];
  /** The foe whose danger area is shaded (tapped while out of reach), or null. */
  private dangerOf: string | null = null;
  private leftHand = false;
  private portrait!: Phaser.GameObjects.Image;
  private portraitFrame!: Phaser.GameObjects.Graphics;
  private drag: { x: number; y: number; sx: number; sy: number; moved: boolean } | null = null;
  private pinch: { dist: number; zoom: number } | null = null;
  /** The route the player draws with the d-pad cursor or a drag that starts on the hero (D-261). */
  private trail: Pos[] | null = null;
  /** A finger or mouse went down on the hero: the drag draws a route instead of moving the camera. */
  private routeDrag = false;
  /** Hero token looks (colour, shape) by unit id, for heroes with no art. */
  private looks: Record<string, { color: string; shape: string; sprite?: string }> = {};
  private portraitDisc!: Phaser.GameObjects.Graphics;
  private portraitInitials!: Phaser.GameObjects.Text;
  /** Phone HUD geometry; null on desktop. */
  private G: PhoneHud | null = null;
  /** Phone zoom buttons' area over the map, in canvas px. */
  private overRect: { x: number; y: number; w: number; h: number } | null = null;
  /** Roll and damage popups still on screen. */
  private floaters = new Set<Phaser.GameObjects.Text>();
  /** The square cursor (D-254): follows the mouse, or the arrow keys; Enter acts on its square. */
  private cursor!: Phaser.GameObjects.Graphics;
  private cursorAt: Pos | null = null;
  /** The hero who bobs in place while it is their turn. */
  private bobbing: string | null = null;
  private bannerRound = 0;
  private cursorGlide: Phaser.Tweens.Tween | null = null;

  constructor() {
    super('battle');
  }

  init(data: BattleInit): void {
    this.looks = data.looks ?? {};
    // Portrait phones and desktops get a planned HUD (battleUx: real css px); landscape phones keep the compact HUD below.
    const kind = data.layout.kind;
    this.G = kind === 'portrait' ? phoneHud(data.layout, data.leftHand ?? false) : kind === 'desktop' ? deskHud(data.layout) : null;
    this.overRect = null;
    this.floaters = new Set();
    this.battle = data.battle;
    this.fight = data.fight ?? 'ghouls';
    this.L = data.layout;
    this.hooks = data.hooks ?? {};
    this.expanded = this.hooks.view?.get() ?? this.expanded;
    this.avoid = data.avoidAoO ?? false;
    this.confirmMoves = data.confirmMoves ?? true;
    this.leftHand = data.leftHand ?? false;
    this.sideName = data.sideName ?? 'The Haterades';
    this.title = data.title ?? FIGHTS[this.fight]?.name ?? 'Battle';
    this.keepCamera = data.camera ?? null;
    this.userZoomed = data.camera?.userZoomed ?? false;
    this.preFit = null;
    this.ended = false;
    this.searchShown = false;
    // The scene restarts when the window changes shape (a phone turns): start from clean state.
    this.tokens = new Map();
    this.tiles = new Map();
    this.ui = {};
    this.buttons = {};
    this.zoomHidden = false;
    this.queue = [];
    this.busy = false;
    this.rush = false;
    this.plan = null;
    this.mode = 'move';
    this.drag = null;
    this.pinch = null;
    this.cursorAt = null;
    this.bobbing = null;
    this.bannerRound = 0;
    this.cursorGlide = null;
  }

  /** What to restart this scene with for a new layout: the same battle, fight, hooks, looks and Avoid AoO setting. */
  restartData(layout: Layout): BattleInit {
    const cam = this.cameras?.main;
    const camera = cam ? { zoom: cam.zoom, cx: cam.scrollX + cam.width / 2, cy: cam.scrollY + cam.height / 2, userZoomed: this.userZoomed } : undefined;
    return { battle: this.battle, layout, fight: this.fight, hooks: this.hooks, avoidAoO: this.avoid, confirmMoves: this.confirmMoves, leftHand: this.leftHand, sideName: this.sideName, title: this.title, looks: this.looks, camera };
  }

  /** Tell the RPG layer about a moment in the fight (tutorial hints, tips, unlocks). */
  private emit(event: string): void {
    this.hooks.event?.(event);
  }

  preload(): void {
    preloadSpriteSheets(this);
    preloadTiles(this);
    preloadPaintedMap(this, 'battle', this.battle.map.name);
    // Load only art that this build has; a unit without art keeps its code-drawn token.
    const have = artFiles();
    const slugs = new Set(this.battle.units.map((u) => u.art).filter((a): a is string => !!a));
    for (const slug of slugs) {
      if (have.has(`${slug}-sprite.png`)) this.load.image(`spr-${slug}`, artUrl(`${slug}-sprite.png`));
      if (have.has(`${slug}-portrait.png`)) this.load.image(`por-${slug}`, artUrl(`${slug}-portrait.png`));
    }
  }

  create(): void {
    makeTerrainTextures(this);
    this.publishMapRect();
    const b = this.battle;
    this.painter = new TilePainter(this);
    this.paintedAt = addPaintedMap(this, 'battle', b.map.name, b.map.width, b.map.height, TILE);
    for (const p of b.map.squares()) this.paintTile(p);
    // Over a painting the grid is a little stronger, so squares stay easy to count.
    const grid = this.add.graphics().setDepth(1);
    grid.lineStyle(1, 0x000000, this.paintedAt ? 0.16 : 0.07);
    const MAP_W = this.mapW(), MAP_H = this.mapH();
    for (let x = 0; x <= MAP_W; x += TILE) grid.lineBetween(x, 0, x, MAP_H);
    for (let y = 0; y <= MAP_H; y += TILE) grid.lineBetween(0, y, MAP_W, y);
    this.fieldGfx = this.add.graphics().setDepth(2);
    this.lootGfx = this.add.graphics().setDepth(2);
    this.bagGfx = this.add.graphics().setDepth(9);
    this.overlay = this.add.graphics().setDepth(3);
    this.reachGfx = this.add.graphics().setDepth(3);
    this.planGfx = this.add.graphics().setDepth(40);
    this.cursor = this.add.graphics().setDepth(41).setVisible(false);
    this.drawCursorShape();
    this.tweens.add({ targets: this.cursor, scale: { from: 1, to: 1.08 }, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // The reach colours breathe a little, so the board reads as live without moving anything.
    this.tweens.add({ targets: this.overlay, alpha: { from: 1, to: 0.72 }, duration: 950, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    for (const u of b.units) this.addToken(u);
    this.drawFields();
    this.drawLoot();

    const cam = this.cameras.main;
    const { map, hud } = this.L;
    cam.setViewport(map.x, map.y, map.w, map.h);
    cam.setZoom(this.L.phone ? 1 : this.fitZoom());
    this.clampScroll();
    this.cameras.add(hud.x, hud.y, hud.w, hud.h).setScroll(0, HUD_Y);
    this.buildHud();
    const keep = this.keepCamera;
    this.keepCamera = null;
    if (keep) {
      // A restart for a new layout keeps the player's zoom and the point they were looking at (D-330).
      cam.setZoom(Phaser.Math.Clamp(keep.zoom, this.fitZoom(), 2.5));
      cam.setScroll(keep.cx - cam.width / 2, keep.cy - cam.height / 2);
      this.clampScroll();
    } else {
      // Open on the first hero and the nearest foes (on a phone the whole map is too small to tap).
      const first = b.units.find((x) => x.side === 'haterades' && !x.down);
      if (first) this.frameTurn(first, true, true);
    }

    this.attach(b);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.speedUp();
      this.onDown(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (this.inMap(p)) this.zoomAt(p.x, p.y, dy < 0 ? 1.15 : 1 / 1.15);
    });
    const onKey = (e: KeyboardEvent): void => this.onKey(e);
    window.addEventListener('keydown', onKey);
    // The on-screen pad drives the same cursor on a phone: the cross moves it, A acts (A on the hero's own square picks
    // the next action), B steps back or undoes, Start switches Simple and Expanded (D-256, D-257, D-262). The field gets the pad back when the battle ends.
    const givePadBack = pushPadField({
      dir: (d) => this.padDir(d),
      a: () => this.cursorCmd('act'),
      b: (down) => { if (down) this.cursorCmd('cancel'); },
      // Start (D-356): Go round on a risky move, the foe's menu on an attack preview, else the hero's own menu.
      start: () => { if (this.hero() && !this.busy) this.pressStart(); },
      // L and R (D-270): L turns the action bar (weapon, spell, flask), R moves the cursor to the next foe in reach.
      l: () => this.shoulder('l'),
      r: () => this.shoulder('r'),
      // Portrait phone with the pad deck (D-275): a short column beside the cross. Weapon turns the action, End turn
      // asks once ("Tap to end") and ends the turn on the second tap.
      ...(this.L.deck ? {
        shortcuts: this.shortcuts(),
        shortcut: (id: string) => {
          // Speed works on the foes' turn too: that is when it matters.
          if (id === 'speed') return this.cycleSpeed();
          if (!this.hero() || this.busy) return;
          this.disarmUndo();
          // The second shortcut (D-356): Spells opens a caster's book, Danger shows where every foe can strike.
          if (id === 'aux') this.auxShortcut();
          else if (id === 'end') this.endPlayerTurn();
        },
      } : {}),
    });
    this.onGone(() => {
      givePadBack();
      setPadHint(null);
      this.infoEls.forEach((el) => el.remove());
      this.duelEl?.remove();
      this.rollEl?.remove();
      this.miniEl?.remove();
      this.miniEl = null;
      clearTimeout(this.rollTimer);
      this.padDir(null);
      this.closeMenu();
      this.closeDetails();
      this.closeBook(false);
      this.ringEl?.remove();
      window.removeEventListener('keydown', onKey);
      document.querySelector('#ui > .b-banner')?.remove();
    });

    const scene = this;
    (window as unknown as { __proto: unknown }).__proto = {
      get battle() {
        return scene.battle;
      },
      scene: this,
      tileToClient: (x: number, y: number) => this.toClient(...this.worldToGame(x * TILE + TILE / 2, y * TILE + TILE / 2)),
      buttonToClient: (name: string) => {
        const bt = this.buttons[name];
        // The pad deck layout draws no command buttons (D-275): tests then run the command with command(name).
        if (!bt) return null;
        if (bt.bg.y >= OVER_Y) return this.toClient(this.L.map.x + bt.bg.x, this.L.map.y + bt.bg.y - OVER_Y);
        return this.toClient(this.L.hud.x + bt.bg.x, this.L.hud.y + bt.bg.y - HUD_Y);
      },
      zoom: (f: number) => this.zoomBy(f),
      /** The map camera: zoom and the world point at the view's center (D-330). */
      camera: () => {
        const c = this.cameras.main;
        return { zoom: c.zoom, cx: c.scrollX + c.width / 2, cy: c.scrollY + c.height / 2, w: c.width, h: c.height, fit: this.fitZoom(), tile: TILE };
      },
      /** Is the map overview open (D-331)? */
      miniOpen: () => !!this.miniEl,
      /** Is the Expanded sheet open? Its buttons take taps only while it is. */
      sheetOpen: () => this.sheetOpen,
      layout: () => this.L.kind,
      isIdle: () => !this.busy,
      /** Run a HUD command by name (view, act, undo, confirm, end, auto, ...), also where no button shows it. */
      command: (name: string) => this.commands[name]?.(),
      /** Whether a HUD command can run now, and its label (the action bar's text for 'act'). */
      can: (name: string) => this.btnState[name]?.enabled ?? false,
      label: (name: string) => this.btnState[name]?.text ?? '',
    };
    void this.runUntilPlayer();
  }

  private attach(b: Battle): void {
    const swap = !!this.battle && this.battle !== b;
    this.battle = b;
    if (swap) this.hooks.replaced?.(b);
    b.onEvent = (e) => {
      const snap = snapshotOf(b, e);
      if (snap) this.snaps.set(e, snap);
      this.queue.push(e);
    };
  }

  // ------------------------------------------------------------------ camera

  /**
   * A fast or flying foe on a small arena (the owl) can strike nearly every open square: pink on every square says
   * nothing, so the overlay is left off and the note says so in words (D-238).
   */
  private dangerEverywhere(foe: Unit): boolean {
    const open = [...this.battle.map.squares()].filter((p: Pos) => this.battle.map.passable(p)).length;
    return open > 0 && this.battle.dangerFrom(foe).size >= open * 0.85;
  }

  /** The battle map's size in world px: arenas differ (the owl ledge is 10x8, most fields 16x12). */
  private mapW(): number {
    return this.battle.map.width * TILE;
  }

  private mapH(): number {
    return this.battle.map.height * TILE;
  }

  /** Zoom that shows the whole map; a small arena is drawn bigger (up to 2.5x) and centered, not left in a corner. */
  private fitZoom(): number {
    return Math.min(2.5, this.L.map.w / this.mapW(), this.L.map.h / this.mapH());
  }

  /** Game-canvas point of a world point on the map camera (the camera zooms about its center). */
  private worldToGame(wx: number, wy: number): [number, number] {
    const cam = this.cameras.main;
    return [cam.x + cam.width / 2 + (wx - cam.scrollX - cam.width / 2) * cam.zoom, cam.y + cam.height / 2 + (wy - cam.scrollY - cam.height / 2) * cam.zoom];
  }

  private gameToWorld(gx: number, gy: number, zoom = this.cameras.main.zoom, sx = this.cameras.main.scrollX, sy = this.cameras.main.scrollY): Pos {
    const cam = this.cameras.main;
    return { x: sx + cam.width / 2 + (gx - cam.x - cam.width / 2) / zoom, y: sy + cam.height / 2 + (gy - cam.y - cam.height / 2) / zoom };
  }

  /** Keep the map in view: the visible edge never passes the map edge; a map smaller than the view stays centered. */
  private clampScroll(): void {
    const cam = this.cameras.main;
    cam.scrollX = clampAxis(cam.scrollX, cam.zoom, cam.width, this.mapW());
    cam.scrollY = clampAxis(cam.scrollY, cam.zoom, cam.height, this.mapH());
  }

  private inMap(p: { x: number; y: number }): boolean {
    const m = this.L.map;
    return p.x >= m.x && p.x < m.x + m.w && p.y >= m.y && p.y < m.y + m.h;
  }

  /** Zoom about the middle of the map view. */
  private zoomBy(factor: number): void {
    const m = this.L.map;
    this.zoomAt(m.x + m.w / 2, m.y + m.h / 2, factor);
  }

  private zoomAt(gx: number, gy: number, factor: number): void {
    const cam = this.cameras.main;
    this.tweens.killTweensOf(cam);
    // Every caller is the player (pinch, wheel, the zoom buttons, the pad): from now on turns keep this zoom (D-330).
    this.userZoomed = true;
    const before = this.gameToWorld(gx, gy);
    const z = Phaser.Math.Clamp(cam.zoom * factor, this.fitZoom(), 2.5);
    cam.setZoom(z);
    const after = this.gameToWorld(gx, gy, z);
    cam.scrollX += before.x - after.x;
    cam.scrollY += before.y - after.y;
    this.clampScroll();
  }

  /**
   * Frame a unit and its nearest foes: at a turn start (on a phone, at a tap-sized zoom) and after a move
   * (keeping the player's zoom). Zooms out, within the limits, until the nearest foe shows.
   * On a desktop at the whole-map zoom everything shows already.
   */
  private frameTurn(u: Unit, turnStart = true, instant = false): { zoom: number; sx: number; sy: number } | null {
    const cam = this.cameras.main;
    const fit = this.fitZoom();
    if (!this.L.phone && cam.zoom <= fit + 0.01) return null;
    const foes = this.battle.foesOf(u).map((f) => f.pos);
    const z = turnZoom({ phone: this.L.phone, turnStart, userZoomed: this.userZoomed, current: cam.zoom, tap: this.tapZoom(), fit });
    const f = frameUnits(u.pos, foes, { w: cam.width, h: cam.height }, { tile: TILE, map: { w: this.battle.map.width, h: this.battle.map.height }, ...z });
    const sx = clampAxis(f.cx - cam.width / 2, f.zoom, cam.width, this.mapW());
    const sy = clampAxis(f.cy - cam.height / 2, f.zoom, cam.height, this.mapH());
    this.tweens.killTweensOf(cam);
    if (instant) {
      cam.setZoom(f.zoom).setScroll(sx, sy);
      return { zoom: f.zoom, sx, sy };
    }
    this.tweens.add({ targets: cam, zoom: f.zoom, scrollX: sx, scrollY: sy, duration: 280, ease: 'Sine.easeInOut' });
    return { zoom: f.zoom, sx, sy };
  }

  /**
   * Fit shows the whole map; a second tap on Fit goes back to the zoom and the place the player had before (D-331),
   * as Fire Emblem's map view does. The button reads Back while that is on offer.
   */
  private toggleFit(): void {
    const cam = this.cameras.main;
    const fit = this.fitZoom();
    if (this.preFit && cam.zoom <= fit + 0.01) {
      const back = this.preFit;
      this.preFit = null;
      this.userZoomed = true;
      this.tweens.killTweensOf(cam);
      cam.setZoom(Phaser.Math.Clamp(back.zoom, fit, 2.5));
      cam.setScroll(back.cx - cam.width / 2, back.cy - cam.height / 2);
      this.clampScroll();
    } else {
      if (cam.zoom > fit + 0.01) this.preFit = { zoom: cam.zoom, cx: cam.scrollX + cam.width / 2, cy: cam.scrollY + cam.height / 2 };
      this.zoomBy(0.01);
    }
    this.refreshHud();
  }

  /** Move the camera so a square is at the view's center, at the current zoom. */
  private centerOn(p: Pos): void {
    const cam = this.cameras.main;
    this.tweens.killTweensOf(cam);
    this.preFit = null;
    cam.setScroll(p.x * TILE + TILE / 2 - cam.width / 2, p.y * TILE + TILE / 2 - cam.height / 2);
    this.clampScroll();
  }

  /**
   * The Map button (D-331): open or close a picture of the whole field over the map view. Heroes are green, foes red,
   * the hero whose turn it is has a gold ring, exits are gold, and the white frame is what the camera shows. A tap on
   * the picture moves the camera there and closes it; the zoom stays as it was.
   */
  private toggleMini(): void {
    if (this.miniEl) {
      this.closeMini();
      return;
    }
    this.closeMenu();
    this.closeDetails();
    this.closeBook(false);
    const b = this.battle;
    const mapW = b.map.width, mapH = b.map.height;
    const s = this.game.canvas.getBoundingClientRect().width / this.L.w || 1;
    const lay = miniLayout(mapW, mapH, miniRoom({ w: this.L.map.w * s, h: this.L.map.h * s }));
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const canvas = h('canvas.b-mini-map', { 'data-testid': 'mini-map', width: String(lay.w * dpr), height: String(lay.h * dpr), 'aria-label': 'Map of the whole battlefield. Tap a place to look there.' }) as HTMLCanvasElement;
    canvas.style.width = `${lay.w}px`;
    canvas.style.height = `${lay.h}px`;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      const c = lay.cell;
      for (const p of b.map.squares()) {
        ctx.fillStyle = MINI_COLOR[b.map.terrainId(p)] ?? '#888888';
        ctx.fillRect(p.x * c, p.y * c, c, c);
      }
      const exits = (b as unknown as { rules?: { exits?: Pos[] } }).rules?.exits ?? [];
      ctx.strokeStyle = '#f4d35e';
      ctx.lineWidth = Math.max(2, c / 4);
      for (const e of exits) ctx.strokeRect(e.x * c + 1, e.y * c + 1, c - 2, c - 2);
      // The free sweep (D-354): the EXIT squares in green, and every chest and loot bag still on the field in gold.
      if (b.sweeping()) {
        ctx.strokeStyle = '#2fd14a';
        for (const e of b.exitSquares) ctx.strokeRect(e.x * c + 1, e.y * c + 1, c - 2, c - 2);
      }
      for (const l of b.closedLoot()) {
        ctx.fillStyle = l.id.startsWith('body-') ? '#c98a3c' : '#f4d35e';
        ctx.strokeStyle = '#11121a';
        ctx.lineWidth = 1;
        const m = Math.max(1, c * 0.2);
        ctx.fillRect(l.pos.x * c + m, l.pos.y * c + m, c - 2 * m, c - 2 * m);
        ctx.strokeRect(l.pos.x * c + m, l.pos.y * c + m, c - 2 * m, c - 2 * m);
      }
      const now = b.outcome() ? null : b.current();
      for (const u of b.units) {
        if (u.down || u.dormant) continue;
        // A big creature (D-332): a bigger dot in the middle of its 2 x 2 or 3 x 3 space.
        const n = spaceOf(u);
        const cx = u.pos.x * c + (n * c) / 2, cy = u.pos.y * c + (n * c) / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(2.5, c * 0.36 * n), 0, Math.PI * 2);
        ctx.fillStyle = u.side === 'haterades' ? '#2fd14a' : '#ff3b3b';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#11121a';
        ctx.stroke();
        if (now && u.id === now.id) {
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(4, c * 0.62 * n), 0, Math.PI * 2);
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#f4d35e';
          ctx.stroke();
        }
      }
      const v = this.cameras.main.worldView;
      const f = miniFrame({ x: v.x / TILE, y: v.y / TILE, w: v.width / TILE, h: v.height / TILE }, lay);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(f.x + 1, f.y + 1, Math.max(0, f.w - 2), Math.max(0, f.h - 2));
    }
    // As the action ring's buttons do: no default on pointerdown, the work on click, so the release never reaches the
    // battle canvas as a tap on a square.
    canvas.addEventListener('pointerdown', (e) => e.preventDefault());
    canvas.addEventListener('click', (e) => {
      e.stopPropagation();
      const r = canvas.getBoundingClientRect();
      const sq = miniSquare(e.clientX - r.left, e.clientY - r.top, lay, mapW, mapH);
      if (sq) this.centerOn(sq);
      this.closeMini();
    });
    const close = h('button.b-mini-x', { type: 'button', 'data-testid': 'mini-close', 'aria-label': 'Close the map' }, '×');
    close.addEventListener('pointerdown', (e) => e.preventDefault());
    close.addEventListener('click', (e) => { e.stopPropagation(); this.closeMini(); });
    const heroes = b.units.filter((u) => u.side === 'haterades' && !u.down).length;
    const foes = b.units.filter((u) => u.side !== 'haterades' && !u.down).length;
    const key = h('div.b-mini-key', {}, h('span.hero', {}, `● ${heroes} heroes`), h('span.foe', {}, `● ${foes} foes`), h('span', {}, 'Tap to look there'));
    const el = h('div.b-mini', { 'data-testid': 'mini-panel', role: 'dialog', 'aria-label': 'Battle map' }, h('div.b-mini-top', {}, h('b', {}, 'Map'), close), canvas, key);
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.miniEl = el;
    (document.getElementById('ui') ?? document.body).append(el);
    this.refreshHud();
  }

  private closeMini(): void {
    if (!this.miniEl) return;
    this.miniEl.remove();
    this.miniEl = null;
    this.refreshHud();
  }

  /** Phone zoom at a turn start: at least 1, and enough that a square is about 46 css px (the game may be scaled to fit). */
  private tapZoom(): number {
    const ds = this.scale.displayScale;
    const cssPerGamePx = 1 / Math.max(ds.x, ds.y, 1e-6);
    return Phaser.Math.Clamp(46 / (TILE * cssPerGamePx), 1, 2.5);
  }

  // ------------------------------------------------------------------ drawing

  /** World point at the centre of a creature's space with its top-left square on p (D-332: 1, 2 or 3 squares a side). */
  private spaceCenter(u: Unit, p: Pos = u.pos): [number, number] {
    const half = (spaceOf(u) * TILE) / 2;
    return [p.x * TILE + half, p.y * TILE + half];
  }

  /** Draw order of a token: lower on the map in front; a big creature by its bottom row. */
  private tokenDepth(u: Unit): number {
    return 10 + u.pos.y + spaceOf(u) - 1;
  }

  /** Outline (or fill) a creature's whole space, inset by `inset` px. `style` sets the line or fill first. */
  private spaceRect(g: Phaser.GameObjects.Graphics, u: Unit, inset: number, style: () => void, fill = false): void {
    const n = spaceOf(u);
    style();
    const x = u.pos.x * TILE + inset, y = u.pos.y * TILE + inset, w = n * TILE - inset * 2;
    if (fill) g.fillRect(x, y, w, w);
    else g.strokeRect(x, y, w, w);
  }

  private addToken(u: Unit): void {
    const spr = u.art && this.textures.exists(`spr-${u.art}`) ? `spr-${u.art}` : null;
    const ring = u.side === 'haterades' ? HATERADE_GREEN : 0xc0392b;
    // A pixel figure (or its sprite sheet) for every unit without campaign art: the hero's own figure,
    // a Haterade's, or the foe's (src/rpg/castSprites.ts). Old custom heroes with no figure keep their shape token.
    const figId = spr ? null : this.figureId(u);
    const c = this.add.container(...this.spaceCenter(u));
    let img: Phaser.GameObjects.Image | Phaser.GameObjects.Container;
    let imgs: Phaser.GameObjects.Image[] = [];
    let turn: Token['turn'];
    if (spr) {
      // Standee: a coloured base under the feet, the figure rising above its square.
      const base = this.add.graphics();
      base.fillStyle(0x000000, 0.35).fillEllipse(0, TILE / 2 - 9, 40, 12);
      base.lineStyle(3, ring, 0.95).strokeEllipse(0, TILE / 2 - 9, 38, 11);
      const fig = this.add.image(0, TILE / 2 - 8, spr).setOrigin(0.5, 1);
      fig.setScale(Math.min(60 / fig.height, 54 / fig.width));
      c.add(base);
      img = fig;
      imgs = [fig];
    } else if (figId) {
      const f = addFigure(this, figId, ring)!;
      img = f.c;
      imgs = [f.img];
      turn = { id: figId, img: f.img, facing: 'down' };
    } else {
      const look = u.side === 'haterades' ? this.lookOf(u) : null;
      const tex = look ? `u-hero-${u.id}` : `u-${u.side}-${u.race}`;
      if (look) makeHeroTexture(this, tex, look.color, look.shape);
      else makeUnitTexture(this, tex, u.side, u.race);
      img = this.add.image(0, 0, tex);
      imgs = [img as Phaser.GameObjects.Image];
    }
    // Heroes with a shape token carry their initials; foes carry a short tag (G1, G2) to tell them apart.
    const mine = u.side === 'haterades' && !spr && !figId;
    const label = this.add.text(mine ? 2 : 15, mine ? -2 : 13, u.short.slice(0, mine ? 3 : 2), {
      fontFamily: FONT, fontSize: mine ? '12px' : '10px', fontStyle: 'bold', color: '#ffffff',
      stroke: '#2b2d42', strokeThickness: 3, backgroundColor: mine ? undefined : '#2b2d42',
    }).setOrigin(0.5).setVisible(u.side !== 'haterades' || mine);
    const hp = this.add.graphics();
    const tag = this.add.text(0, -6, '', { fontFamily: FONT, fontSize: '10px', fontStyle: 'bold', color: '#fff', backgroundColor: '#6a4cff' })
      .setOrigin(0.5).setVisible(false);
    c.add([img, label, hp, tag]);
    // A Large or Huge creature (D-332): the whole token drawn 2 or 3 times as big, over its space.
    c.setScale(spaceOf(u));
    c.setDepth(this.tokenDepth(u));
    // A foe in a hidden group (D-347) is not drawn until its group wakes (the 'wake' event).
    if (u.dormant) c.setAlpha(0);
    this.tokens.set(u.id, { c, hp, tag, body: img, imgs, turn, by: img.y });
    this.drawHp(u);
  }

  /** The bar over a token. `hp`: the hit points to show, when an event being played left fewer or more than now. */
  private drawHp(u: Unit, hp = u.hp): void {
    const t = this.tokens.get(u.id)!;
    const w = 36;
    const frac = Math.min(1, Math.max(0, hp) / u.maxHp);
    t.hp.clear();
    // Under a campaign-art standee; just over a pixel figure's head; inside an old shape token's top.
    const standee = !!u.art && this.textures.exists(`spr-${u.art}`);
    const y = standee ? TILE / 2 - 6 : this.figureId(u) ? -TILE / 2 - 3 : -TILE / 2 + 1;
    t.hp.fillStyle(0x000000, 0.75).fillRect(-w / 2 - 1, y, w + 2, 6);
    t.hp.fillStyle(frac > 0.5 ? 0x63d471 : frac > 0.25 ? 0xf4d35e : 0xe5533d).fillRect(-w / 2, y + 1, w * frac, 4);
    const tag = u.paralyzedRounds > 0 ? `PARA ${u.paralyzedRounds}` : u.stuck ? 'STUCK' : u.prone ? 'PRONE' : u.burning ? 'BURNING'
      : u.turnedRounds > 0 ? `TURNED ${u.turnedRounds}` : u.rageRounds > 0 ? `RAGE ${u.rageRounds}` : u.singing ? 'SONG' : u.fatigued ? 'TIRED' : '';
    t.tag.setText(tag ? ` ${tag} ` : '').setVisible(!!tag && !u.down)
      .setBackgroundColor(u.paralyzedRounds > 0 ? '#6a4cff' : u.burning || u.rageRounds > 0 ? '#c2410c' : u.turnedRounds > 0 ? '#b45309' : '#8a6d1f');
  }

  /**
   * Chests (D-348): a closed chest is a brown box with a gold band; an open one is dark with its lid up. Loot bags on
   * bodies (D-354): a tied sack in the square's corner. During the free sweep, the heroes' start squares are marked EXIT.
   */
  private drawLoot(): void {
    const g = this.lootGfx;
    g.clear();
    const bags = this.bagGfx;
    bags.clear();
    for (const l of this.battle.closedLoot()) {
      if (!l.id.startsWith('body-')) continue;
      const X = l.pos.x * TILE + TILE - 20, Y = l.pos.y * TILE + TILE - 20;
      bags.fillStyle(0x000000, 0.35).fillEllipse(X + 8, Y + 15, 18, 5);
      bags.fillStyle(0x9a6b3a, 1).fillCircle(X + 8, Y + 9, 7);
      bags.fillStyle(0x7a4f28, 1).fillTriangle(X + 4, Y + 3, X + 12, Y + 3, X + 8, Y + 6);
      bags.fillStyle(0xf4d35e, 1).fillRect(X + 4, Y + 2, 8, 2);
      bags.lineStyle(1.5, 0x3b2414, 1).strokeCircle(X + 8, Y + 9, 7);
    }
    for (const x of this.exitTexts) x.destroy();
    this.exitTexts = [];
    if (this.battle.sweeping()) {
      for (const p of this.battle.exitSquares) {
        const X = p.x * TILE, Y = p.y * TILE;
        g.fillStyle(0x2fd14a, 0.18).fillRect(X + 2, Y + 2, TILE - 4, TILE - 4);
        g.lineStyle(3, 0x2fd14a, 0.9).strokeRect(X + 3, Y + 3, TILE - 6, TILE - 6);
        this.exitTexts.push(
          this.add.text(X + TILE / 2, Y + 4, 'EXIT', { fontFamily: 'monospace', fontSize: '11px', color: '#eafff0', backgroundColor: '#1f7a35' }).setOrigin(0.5, 0).setDepth(9).setPadding(2, 0, 2, 0),
        );
      }
    }
    for (const l of this.battle.loot) {
      const X = l.pos.x * TILE, Y = l.pos.y * TILE;
      if (this.battle.opened.has(l.id)) {
        g.fillStyle(0x3b2414, 0.9).fillRect(X + 12, Y + 26, TILE - 24, 14);
        g.fillStyle(0x5c3a1e, 0.9).fillRect(X + 12, Y + 14, TILE - 24, 6);
      } else {
        g.fillStyle(0x000000, 0.35).fillEllipse(X + TILE / 2, Y + TILE - 10, TILE - 20, 8);
        g.fillStyle(0x8b5a2b, 1).fillRect(X + 12, Y + 18, TILE - 24, 22);
        g.fillStyle(0xf4d35e, 1).fillRect(X + 12, Y + 25, TILE - 24, 4).fillRect(X + TILE / 2 - 3, Y + 24, 6, 8);
        g.lineStyle(2, 0x3b2414, 1).strokeRect(X + 12, Y + 18, TILE - 24, 22);
      }
    }
  }

  private drawFields(): void {
    const g = this.fieldGfx;
    g.clear();
    for (const [k, f] of this.battle.fields) {
      const [x, y] = k.split(',').map(Number);
      const X = x * TILE, Y = y * TILE;
      if (f.grease) {
        g.fillStyle(0xc9a227, 0.35).fillRect(X, Y, TILE, TILE);
        g.lineStyle(2, 0x8a6d1f, 0.6);
        for (let d = 8; d < TILE * 2; d += 12) g.lineBetween(X + Math.max(0, d - TILE), Y + Math.min(TILE, d), X + Math.min(TILE, d), Y + Math.max(0, d - TILE));
      }
      if (f.entangle) {
        // Entangle (D-303): green plants, a few curling stems in each square.
        g.fillStyle(0x3f7d20, 0.35).fillRect(X, Y, TILE, TILE);
        g.lineStyle(2, 0x9be564, 0.8);
        for (const fx of [10, 24, 38]) g.lineBetween(X + fx, Y + TILE - 4, X + fx + 6, Y + TILE / 2).lineBetween(X + fx + 6, Y + TILE / 2, X + fx, Y + 10);
      }
      if (f.fire) {
        g.fillStyle(0xd9480f, 0.5).fillRect(X, Y, TILE, TILE);
        g.fillStyle(0xffa53d, 0.9);
        for (const [fx, h] of [[12, 18], [24, 26], [36, 16]]) g.fillTriangle(X + fx - 6, Y + TILE - 6, X + fx + 6, Y + TILE - 6, X + fx, Y + TILE - 6 - h);
      }
    }
  }

  private hero(): Unit | null {
    const b = this.battle;
    if (this.busy || b.outcome()) return null;
    const u = b.current();
    return u.side === 'haterades' && u.paralyzedRounds === 0 && !u.down ? u : null;
  }

  private square(g: Phaser.GameObjects.Graphics, p: Pos, color: number, alpha: number, edge?: number): void {
    g.fillStyle(color, alpha).fillRect(p.x * TILE + 1, p.y * TILE + 1, TILE - 2, TILE - 2);
    if (edge !== undefined) g.lineStyle(1, edge, 0.8).strokeRect(p.x * TILE + 2, p.y * TILE + 2, TILE - 4, TILE - 4);
  }

  /** Red corner flag: leaving here, or this move, provokes an attack of opportunity (D-272). */
  private flag(g: Phaser.GameObjects.Graphics, p: Pos): void {
    const X = p.x * TILE + TILE, Y = p.y * TILE;
    g.fillStyle(0xff3b3b, 1).fillTriangle(X - 16, Y + 2, X - 2, Y + 2, X - 2, Y + 16);
    g.fillStyle(0x2b1600, 1).fillRect(X - 6, Y + 3, 2, 6).fillRect(X - 6, Y + 10, 2, 2);
  }

  private drawOverlay(): void {
    const g = this.overlay;
    const pg = this.planGfx;
    g.clear();
    pg.clear();
    // The hovered foe's reach is redrawn from where things stand now, at the cursor's next rest.
    this.reachGfx?.clear();
    this.reachOf = null;
    if (this.cursorAt) this.showReach(this.cursorAt);
    const u = this.hero();
    if (!u) return;
    const b = this.battle;

    // Squares foes threaten: a red edge. Leaving one provokes. Only where the hero can go (and the hero's own square),
    // so the board is not covered in red boxes far from the fight (D-254).
    const reach = new Set<string>([key(u.pos)]);
    if (this.mode === 'move') {
      for (const [k] of this.doubles) reach.add(k);
      for (const [k] of this.moves) reach.add(k);
      for (const p of this.steps) reach.add(key(p));
    } else if (this.mode === 'withdraw') for (const [k] of this.withdraws) reach.add(k);
    for (const k of b.threatened(u.side).keys()) {
      if (!reach.has(k)) continue;
      const [x, y] = k.split(',').map(Number);
      g.lineStyle(2, 0xff3b3b, 0.7).strokeRect(x * TILE + 4, y * TILE + 4, TILE - 8, TILE - 8);
    }

    if (this.mode === 'move') {
      // Reach as areas with one outline each (a single move, then the double move around it), not a box per square.
      const single = [...this.moves].filter(([, r]) => r.cost > 0).map(([k]) => k);
      const double = [...this.doubles.keys()];
      for (const k of double) this.markReach(g, k, 0x7fb2ff, 0.26);
      for (const k of single) this.markReach(g, k, 0x3d8bfd, 0.46);
      this.strokeArea(g, [...double, ...single, key(u.pos)], 0xdbeafe, 0.9);
      this.strokeArea(g, [...single, key(u.pos)], 0xffffff, 0.95);
      // A mark in each square the hero can walk to (D-263): a dot for one move, a ring for a double move, so the walk
      // squares read at a glance next to the red attack squares.
      this.walkMarks(g, single, double);
      // A 5-foot step never provokes: those squares get a cyan edge (the step keeps the full attack too).
      for (const p of this.steps) g.lineStyle(2, 0x67e8f9, 0.95).strokeRect(p.x * TILE + 5, p.y * TILE + 5, TILE - 10, TILE - 10);
    } else if (this.mode === 'withdraw') {
      const ks = [...this.withdraws].filter(([, r]) => r.cost > 0).map(([k]) => k);
      for (const k of ks) this.markReach(g, k, 0xa855f7, 0.35);
      this.strokeArea(g, [...ks, key(u.pos)], 0xf3e8ff, 0.95);
    } else if (this.mode === 'spell' || this.mode === 'throw') {
      const spell = this.currentSpell(u);
      const range = this.mode === 'throw' ? 50 : spell === 'enlargePerson' ? closeRange(b.spell(u, spell)?.cl ?? 1) : spell ? SPELLS[spell].rangeFt : 0;
      for (const p of b.map.squares()) {
        // From the square of the hero's space nearest p (a Large hero has four, D-332).
        const o = b.originFor(u, p);
        if (distanceFeet(o, p) <= range && lineOfSight(b.map, o, p, (q) => b.map.blocksSight(q))) this.square(g, p, 0xf4d35e, 0.12);
      }
      // Where the hero can walk first: an outline and the walk dots, so the range stays readable.
      const single = [...this.moves].filter(([, r]) => r.cost > 0).map(([k]) => k);
      if (single.length) this.strokeArea(g, [...single, key(u.pos)], 0xffffff, 0.7);
      this.walkMarks(g, single, []);
      // Foes the spell or flask can hit from here: filled red, the foe next to the caster too.
      if (b.canStandard(u)) {
        for (const f of b.foesOf(u)) {
          const fp = f.down ? null : this.planFor(u, f.pos);
          if (fp?.kind !== (this.mode === 'spell' ? 'cast' : 'throw')) continue;
          // A walk into range first: the red outline only, as for a melee foe a move away (D-272).
          if (fp.kind === 'cast' && fp.approach) {
            this.spaceRect(g, f, 2, () => g.lineStyle(3, 0xff6b5b, 1));
            continue;
          }
          this.spaceRect(g, f, 1, () => g.fillStyle(0xe5533d, 0.45), true);
          this.spaceRect(g, f, 2, () => g.lineStyle(3, 0xff6b5b, 1));
        }
        // A cure (D-303): allies it can heal, the hero too, in green; an outline when a walk comes first.
        if (this.mode === 'spell' && spell && (CURES[spell] || spell === 'enlargePerson' || spell === 'touchOfHealing')) {
          for (const a of b.living(u.side)) {
            const ap = this.planFor(u, a.pos);
            if (ap?.kind !== 'cast') continue;
            if (!ap.approach) this.spaceRect(g, a, 1, () => g.fillStyle(0x22c55e, 0.4), true);
            this.spaceRect(g, a, 2, () => g.lineStyle(3, 0x86efac, 1));
          }
        }
      }
    }

    // The tapped foe's danger area, over the move colors: pink squares it could hit after one move.
    // '*' (the map menu's Danger area, D-275): the squares every live foe could hit, as in Fire Emblem's danger zone.
    if (this.dangerOf === '*') {
      const all = new Set<string>();
      for (const f of u ? b.foesOf(u) : []) if (!f.down) for (const k of b.dangerFrom(f)) all.add(k);
      for (const k of all) {
        const [x, y] = k.split(',').map(Number);
        g.fillStyle(0xec4899, 0.4).fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
      }
    }
    const dz = this.dangerOf ? b.units.find((x) => x.id === this.dangerOf) : undefined;
    if (dz && !dz.down && !this.dangerEverywhere(dz)) {
      for (const k of b.dangerFrom(dz)) {
        const [x, y] = k.split(',').map(Number);
        g.fillStyle(0xec4899, 0.5).fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
        g.lineStyle(2, 0xfbcfe8, 0.9).strokeRect(x * TILE + 4, y * TILE + 4, TILE - 8, TILE - 8);
      }
      this.spaceRect(g, dz, 2, () => g.lineStyle(3, 0xf9a8d4, 1));
    }

    // Foes to tap: filled red when the hero can hit them from here, a red outline when a walk comes first.
    if (b.canStandard(u) && this.mode === 'move') {
      for (const f of b.foesOf(u)) {
        const pl = f.down ? null : this.planFor(u, f.pos);
        if (pl?.kind !== 'attack') continue;
        if (!pl.approach) this.spaceRect(g, f, 1, () => g.fillStyle(0xe5533d, 0.45), true);
        this.spaceRect(g, f, 2, () => g.lineStyle(3, 0xff6b5b, 1));
      }
    }
    this.spaceRect(g, u, 1, () => g.lineStyle(3, 0xf4d35e, 1));

    const pl = this.plan;
    // No plan yet: one flag on the hero's square if leaving it provokes (not one on every square in reach).
    if (!pl || !('path' in pl)) {
      if (this.mode === 'move') for (const p of flagSquares('overview', [u.pos], (q) => b.provokersAt(u, q).length > 0)) this.flag(pg, p);
    }
    // The route being drawn (D-261): a gold line with a dot on each square, until a preview takes it up.
    const tr = this.trail;
    if (tr && tr.length > 1 && !(pl && 'path' in pl && samePos(pl.path[pl.path.length - 1], tr[tr.length - 1]))) {
      const fits = !!b.pathReach(u, tr) || !!this.doubles.get(key(tr[tr.length - 1]));
      pg.lineStyle(3, fits ? 0xf4d35e : 0xbfc3cf, 0.95);
      pg.beginPath();
      tr.forEach((p, i) => (i ? pg.lineTo(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2) : pg.moveTo(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2)));
      pg.strokePath();
      for (const p of tr.slice(1)) pg.fillStyle(fits ? 0xf4d35e : 0xbfc3cf, 1).fillCircle(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2, 3);
    }
    if (!pl) return;
    const walk = 'path' in pl ? pl : pl.kind === 'attack' || pl.kind === 'cast' ? pl.approach : undefined;
    if (walk) {
      pg.lineStyle(4, 0xffffff, 0.9);
      pg.beginPath();
      const half = (spaceOf(u) * TILE) / 2;
      walk.path.forEach((p, i) => (i ? pg.lineTo(p.x * TILE + half, p.y * TILE + half) : pg.moveTo(p.x * TILE + half, p.y * TILE + half)));
      pg.strokePath();
      // Squares along this path where leaving provokes: red fill, a red edge and a flag (D-272).
      for (const p of flagSquares(walk.kind, walk.path, (q) => b.provokersAt(u, q).length > 0)) {
        this.square(pg, p, 0xe0303a, 0.5);
        pg.lineStyle(3, 0xff3b3b, 1).strokeRect(p.x * TILE + 3, p.y * TILE + 3, TILE - 6, TILE - 6);
        this.flag(pg, p);
      }
      if (spaceOf(u) > 1) {
        // A big hero (D-332): the whole space it will fill.
        const n = spaceOf(u);
        pg.lineStyle(3, 0xffffff, 1).strokeRect(walk.to.x * TILE + 3, walk.to.y * TILE + 3, n * TILE - 6, n * TILE - 6);
        pg.fillStyle(0xffffff, 0.2).fillRect(walk.to.x * TILE + 3, walk.to.y * TILE + 3, n * TILE - 6, n * TILE - 6);
      } else {
        pg.lineStyle(3, 0xffffff, 1).strokeCircle(walk.to.x * TILE + TILE / 2, walk.to.y * TILE + TILE / 2, TILE / 2 - 4);
        pg.fillStyle(0xffffff, 0.25).fillCircle(walk.to.x * TILE + TILE / 2, walk.to.y * TILE + TILE / 2, TILE / 2 - 4);
      }
    }
    if (pl.kind === 'attack') {
      const t = b.unit(pl.target);
      this.spaceRect(pg, t, -2, () => pg.lineStyle(4, 0xffffff, 1));
    } else if (pl.kind === 'cast') {
      for (const p of pl.area) this.square(pg, p, 0xf4d35e, 0.5, 0xffffff);
    } else if (pl.kind === 'throw') {
      for (const p of [pl.at, ...[-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ x: pl.at.x + dx, y: pl.at.y + dy })))]) {
        if (b.map.inBounds(p)) this.square(pg, p, 0xff8c1a, samePos(p, pl.at) ? 0.6 : 0.25);
      }
    } else if (pl.kind === 'door' || pl.kind === 'smash' || pl.kind === 'open') {
      pg.lineStyle(4, 0xffffff, 1).strokeRect(pl.at.x * TILE - 2, pl.at.y * TILE - 2, TILE + 4, TILE + 4);
    }
  }

  /** A square in reach. Provoking routes get their flags only on the previewed path (drawOverlay). */
  /** Walk marks (D-263): a white dot in each square one move reaches, a pale ring in each square a double move reaches. */
  private walkMarks(g: Phaser.GameObjects.Graphics, single: string[], double: string[]): void {
    const b = this.battle;
    const r = Math.max(4, Math.round(TILE * 0.11));
    const at = (k: string): [number, number] | null => {
      const [x, y] = k.split(',').map(Number);
      return b.seenAt({ x, y }) ? null : [x * TILE + TILE / 2, y * TILE + TILE / 2];
    };
    const one = new Set(single);
    for (const k of double) {
      const c = one.has(k) ? null : at(k);
      if (c) g.lineStyle(2, 0xdbeafe, 0.9).strokeCircle(c[0], c[1], r);
    }
    for (const k of single) {
      const c = at(k);
      if (!c) continue;
      g.fillStyle(0x0b1a3a, 0.55).fillCircle(c[0], c[1] + 1, r + 1);
      g.fillStyle(0xffffff, 0.95).fillCircle(c[0], c[1], r);
    }
  }

  private markReach(g: Phaser.GameObjects.Graphics, k: string, color: number, alpha: number): void {
    const [x, y] = k.split(',').map(Number);
    g.fillStyle(color, alpha).fillRect(x * TILE, y * TILE, TILE, TILE);
  }

  /** One outline around a set of squares (juice.outline). */
  private strokeArea(g: Phaser.GameObjects.Graphics, keys: string[], color: number, alpha: number): void {
    g.lineStyle(2, color, alpha);
    for (const e of outline(keys)) g.lineBetween(e.x1 * TILE, e.y1 * TILE, e.x2 * TILE, e.y2 * TILE);
  }

  // -------------------------------------------------------------------- cursor

  /** Corner brackets, drawn about (0,0); the graphics object moves to the cursor's square. */
  private drawCursorShape(): void {
    const g = this.cursor;
    const r = TILE / 2 - 1, l = 13;
    g.clear();
    for (const [w, c] of [[6, 0x1c2342], [3, 0xffe066]] as const) {
      g.lineStyle(w, c, 1);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        g.beginPath();
        g.moveTo(sx * r, sy * (r - l));
        g.lineTo(sx * r, sy * r);
        g.lineTo(sx * (r - l), sy * r);
        g.strokePath();
      }
    }
  }

  /** Put the cursor on a square; it glides there unless told to jump. Null hides it. */
  private setCursor(p: Pos | null, jump = false): void {
    if (!p || !this.hero()) {
      this.cursorAt = null;
      this.cursor.setVisible(false);
      return;
    }
    const x = p.x * TILE + TILE / 2, y = p.y * TILE + TILE / 2;
    const was = this.cursorAt;
    this.cursorAt = { x: p.x, y: p.y };
    this.cursor.setVisible(true);
    if (jump || !was || this.reducedMotion()) {
      this.cursorGlide?.stop();
      this.cursor.setPosition(x, y);
    } else if (was.x !== p.x || was.y !== p.y) {
      this.cursorGlide?.stop();
      this.cursorGlide = this.tweens.add({ targets: this.cursor, x, y, duration: 70, ease: 'Sine.easeOut' });
    }
  }

  private reducedMotion(): boolean {
    return document.body.classList.contains('reduced-motion') || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /** Keyboard play in battle: arrows or WASD move the cursor, Enter acts on its square, Esc cancels or undoes (D-254, D-262). */
  private onKey(e: KeyboardEvent): void {
    if (this.book) return this.bookKey(e);
    // M opens or closes the map overview (D-331); Esc closes it.
    const typing = document.activeElement?.matches('input, textarea, select');
    if (!typing && !(e.altKey || e.ctrlKey || e.metaKey) && (e.key === 'm' || e.key === 'M')) {
      e.preventDefault();
      this.toggleMini();
      return;
    }
    if (this.miniEl && e.key === 'Escape') {
      e.preventDefault();
      this.closeMini();
      return;
    }
    // Tab picks the next action on the bar, Shift+Tab the one before (D-257). Q and E are the pad's L and R (D-270).
    const free = this.hero() && !this.busy && !document.querySelector('#ui > .scrim, #ui > .dlg') && !(e.altKey || e.ctrlKey || e.metaKey);
    if (free && e.key === 'Tab') {
      e.preventDefault();
      if (this.menu) return this.menuMove(e.shiftKey ? -1 : 1);
      this.cycleAct(e.shiftKey ? -1 : 1);
      return;
    }
    // H opens the hero's own menu, as Start does on the pad (D-356).
    if (free && (e.key === 'h' || e.key === 'H') && !document.activeElement?.matches('input, textarea, select')) {
      e.preventDefault();
      this.pressStart();
      return;
    }
    // B opens the spellbook (D-286), as holding L or R does on the pad.
    if (free && !this.menu && (e.key === 'b' || e.key === 'B') && !document.activeElement?.matches('input, textarea, select')) {
      e.preventDefault();
      this.openBook();
      return;
    }
    if (free && (e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E')) {
      if (document.activeElement?.matches('input, textarea, select')) return;
      e.preventDefault();
      this.shoulder(e.key.toLowerCase() === 'q' ? 'l' : 'r', e.shiftKey ? -1 : 1);
      return;
    }
    const k = cursorKey(e.key);
    if (!k || e.altKey || e.ctrlKey || e.metaKey) return;
    const ui = document.getElementById('ui');
    // A window or talk over the battle, or a focused page button (a tutorial hint), takes the key itself.
    if (ui?.querySelector(':scope > .scrim, :scope > .dlg')) return;
    const ae = document.activeElement;
    if (ae instanceof HTMLElement && ae !== document.body && ae.tagName !== 'CANVAS' && (k === 'act' || ae.matches('input, textarea, select'))) return;
    if (!this.hero()) {
      if (k === 'act' && this.busy) this.speedUp();
      return;
    }
    e.preventDefault();
    this.cursorCmd(k);
  }

  /** One cursor command, from a key or the on-screen pad: move the cursor a square, act on its square, or step back. */
  private cursorCmd(k: CursorKey | 'act' | 'cancel'): void {
    const u = this.hero();
    if (!u) {
      if (k === 'act') this.speedUp();
      return;
    }
    if (k === 'cancel') return this.cancel();
    if (this.busy) return;
    this.disarmUndo();
    // The square menu is open: the cross (and L, R) moves the pick, A takes it (D-271).
    if (this.menu) {
      if (k === 'act') return this.menuPick();
      return this.menuMove(k === 'up' || k === 'left' ? -1 : 1);
    }
    // The cross only moves the cursor (D-356): L turns the action and R picks the foe, in every state.
    const at = this.cursorAt ?? u.pos;
    if (k === 'act') {
      // A on the square of the preview confirms it; A on any other square opens the square menu (D-271).
      // Any square of a big target's space counts (D-332): all 9 squares of a Huge crocodile.
      if (this.plan && planAt(this.battle, u, this.plan, at)) return this.confirm();
      // D-356: A on a foe an action reaches shows the attack and its forecast at once, as a tap does; A again attacks.
      if (this.foePreview(u, at)) return;
      // D-284: A on an open square the hero can walk to shows the route at once; A again moves. No menu in between.
      if (this.walkPreview(u, at)) return;
      if (this.openMenu(at)) return;
      return this.tapTile(at);
    }
    // The cursor only points (D-264): A on a square previews the direct route there. A drag from the hero draws a route.
    const next = cursorStep(at, k, this.battle.map.width, this.battle.map.height);
    this.setCursor(next);
    this.hoverTile(next);
    this.keepInView(next);
  }

  /**
   * The cursor or a drag moved to square t: grow the drawn route (D-261). Back onto the route cuts the loop; a route
   * longer than a double move starts over from the hero.
   */
  private trace(u: Unit, t: Pos): void {
    if (this.mode === 'withdraw' || !this.battle.canMove(u)) {
      this.trail = null;
      return;
    }
    const from = this.trail && samePos(this.trail[0], u.pos) ? this.trail : [u.pos];
    const next = extendTrail(from, t);
    this.trail = next.length - 1 > this.battle.speedSquares(u) * 2 ? extendTrail([u.pos], t) : next;
    this.drawOverlay();
  }

  /**
   * L and R (Q and E). With the square menu open they move the pick. Else L always turns the action and R always goes
   * to the next foe in reach with its forecast (D-270, D-356). Shift on a keyboard goes the other way.
   */
  private shoulder(which: 'l' | 'r', step = 1): void {
    if (!this.hero() || this.busy) return;
    this.disarmUndo();
    if (this.menu) return this.menuMove(which === 'l' ? -step : step);
    if (which === 'l') this.cycleAct(step);
    else this.pickTarget(step);
  }

  /**
   * A or R on a live foe (D-356): preview the attack with the action on the bar when it reaches, else the first that
   * does, with the forecast card, as a tap does. False when no action reaches the foe (A then opens its menu).
   */
  private foePreview(u: Unit, t: Pos): boolean {
    const f = this.battle.seenAt(t);
    if (!f || f.down || f.side === u.side) return false;
    const hit = attackOn(this.battle, u, f, this.tapOptions(u), this.currentAct(u));
    if (!hit) return false;
    this.closeMenu();
    this.closeDetails();
    this.menuFrom = null;
    this.dangerOf = null;
    this.trail = null;
    this.note = '';
    this.applyAct(u, hit.act);
    // Aim again with the action now on the bar, so the preview matches what A runs.
    const again = this.planFor(u, t);
    this.plan = again && again.kind === hit.plan.kind ? again : hit.plan;
    this.setCursor(t);
    this.hoverTile(t);
    this.keepInView(t, undefined, u.pos);
    this.clearFloaters();
    this.emit('battle:previewed');
    if ('provokers' in this.plan && this.plan.provokers.length) this.emit('battle:aoo-warned');
    this.drawOverlay();
    this.refreshHud();
    return true;
  }

  /**
   * A on an open square that the hero can walk to (a move, a 5-foot step, a withdraw, a door or a smash): preview it
   * straight away, as a tap does, with the warning when the route provokes (D-284). False on any other square.
   */
  private walkPreview(u: Unit, t: Pos): boolean {
    if (this.battle.seenAt(t) || samePos(t, u.pos)) return false;
    const k = this.planFor(u, t)?.kind;
    if (k !== 'move' && k !== 'step' && k !== 'withdraw' && k !== 'door' && k !== 'smash' && k !== 'open') return false;
    this.tapTile(t);
    return true;
  }

  /** Open the square menu on square t. False when the hero can do nothing there. */
  private openMenu(t: Pos): boolean {
    const u = this.hero();
    if (!u || this.busy) return false;
    const items = squareMenu(this.battle, u, t, this.tapOptions(u), this.currentAct(u));
    if (!items.length) return false;
    if (samePos(t, u.pos) || this.battle.seenAt(t) === u) items.splice(this.heroTail(items), 0, ...this.padOnlyItems(u));
    this.closeMenu();
    this.closeDetails();
    this.plan = null;
    this.trail = null;
    this.menuFrom = null;
    this.dangerOf = null;
    this.note = '';
    if (this.mode === 'withdraw') this.mode = 'move';
    this.setCursor(t);
    this.hoverTile(t);
    this.keepInView(t);
    const el = h('div.b-menu', { 'data-testid': 'square-menu', role: 'menu' });
    (document.getElementById('ui') ?? document.body).append(el);
    this.menu = { at: { x: t.x, y: t.y }, items, sel: 0, el };
    this.renderMenu();
    this.emit('battle:menu');
    this.drawOverlay();
    this.refreshHud();
    return true;
  }

  /** Where the hero menu's own extras go: before Undo and a last End turn. */
  private heroTail(items: MenuItem[]): number {
    let i = items.length;
    while (i > 0 && (items[i - 1].id === 'undo' || items[i - 1].id === 'end')) i--;
    return i;
  }

  /**
   * Choices that were canvas buttons only on a phone (D-356): Full attack on or off (when it helps) and Auto, so the
   * pad reaches them from the hero's menu.
   */
  private padOnlyItems(u: Unit): MenuItem[] {
    const b = this.battle;
    const a = this.selectedAttack(u);
    const out: MenuItem[] = [];
    if (this.mode === 'move' && a && b.canFullAttack(u) && b.fullAttackHelps(u, a)) {
      out.push({ id: 'full', label: `Full attack: ${this.fullAttack ? 'on' : 'off'}`, sub: this.fullAttack ? 'Every attack you have, if you do not move first. A turns it off.' : 'One attack, then you can still move. A turns it on.' });
    }
    out.push({ id: 'auto', label: 'Auto (computer plays this turn)' });
    return out;
  }

  private closeMenu(): void {
    this.menu?.el.remove();
    this.menu = null;
  }

  private closeDetails(): void {
    this.detailEl?.remove();
    this.detailEl = null;
    this.details = false;
  }

  /** Where a card by square t goes: beside it, inside the map's box on screen. */
  private placeCard(el: HTMLElement, t: Pos): void {
    const p = this.toClient(...this.worldToGame(t.x * TILE + TILE / 2, t.y * TILE + TILE / 2));
    const half = (this.toClient(...this.worldToGame((t.x + 1) * TILE, t.y * TILE)).x - this.toClient(...this.worldToGame(t.x * TILE, t.y * TILE)).x) / 2;
    const w = el.offsetWidth, hh = el.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    let x = p.x + half + 8;
    if (x + w > vw - 6) x = p.x - half - 8 - w;
    x = Math.max(6, Math.min(vw - w - 6, x));
    const y = Math.max(6, Math.min(vh - hh - 6, p.y - hh / 2));
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
  }

  private padText(pad: string, key: string): string {
    return typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches ? key : pad;
  }

  private renderMenu(): void {
    const m = this.menu;
    const u = this.hero();
    if (!m || !u) return;
    const there = this.battle.seenAt(m.at);
    const head = there && there !== u ? there.short : samePos(m.at, u.pos) ? u.short : (this.hoverText.split(',')[0] || 'Square');
    m.el.replaceChildren(
      h('div.b-menu-head', {}, head),
      ...m.items.map((it, i) => {
        const sub = it.act ? actLabel(u, it.act, true) : it.sub ?? '';
        const b = h(`button.b-menu-item${i === m.sel ? '.sel' : ''}`, { type: 'button', tabindex: '-1', role: 'menuitem', 'data-testid': `menu-${it.id}` },
          h('span.b-menu-label', {}, it.label), sub ? h('span.b-menu-sub', {}, sub) : '');
        b.addEventListener('pointerdown', (e) => e.preventDefault());
        b.addEventListener('click', () => {
          if (!this.menu) return;
          this.menu.sel = i;
          this.menuPick();
        });
        return b;
      }),
      h('div.b-menu-hint', {}, this.padText('A picks · B closes · L/R moves', 'Enter picks · Esc closes · arrows move')),
    );
    this.placeCard(m.el, m.at);
  }

  private menuMove(step: number): void {
    const m = this.menu;
    if (!m) return;
    m.sel = (m.sel + step + m.items.length) % m.items.length;
    this.renderMenu();
  }

  /** Take the picked item of the square menu. */
  private menuPick(): void {
    const m = this.menu;
    const u = this.hero();
    if (!m || !u || this.busy) return;
    const it = m.items[m.sel];
    const at = m.at;
    this.closeMenu();
    this.emit(`battle:menu-${it.id}`);
    switch (it.id) {
      case 'withdraw':
        this.setMode('withdraw');
        return;
      case 'leave':
        // The free sweep (D-348): the fight is won now, with the closed chests left behind.
        void this.run([{ t: 'leave' }]);
        return;
      case 'undo':
        return this.undo();
      case 'end':
        return this.endPlayerTurn();
      case 'full':
        this.toggleFull();
        this.openMenu(at);
        return;
      case 'auto':
        return this.autoTurn();
      case 'units':
        return this.openUnits();
      case 'status':
        return this.openStatus();
      case 'options':
        return this.openOptions();
      case 'equip':
        return this.openEquip(u);
      case 'book':
        return this.openBook(it.plan ?? null);
      case 'hero':
        this.setCursor(u.pos);
        this.hoverTile(u.pos);
        this.keepInView(u.pos);
        this.refreshHud();
        return;
      case 'danger': {
        const f = this.battle.seenAt(at);
        this.dangerOf = f && f.side !== u.side ? f.id : '*';
        this.note = this.dangerOf === '*' ? 'Pink squares: where any foe can strike next turn. B clears it.' : f ? (this.dangerEverywhere(f) ? `${f.short} can strike almost anywhere on this field next turn.` : `Pink squares: where ${f.short} can strike next turn.`) : '';
        this.menuFrom = at;
        this.drawOverlay();
        this.refreshHud();
        return;
      }
    }
    if (it.act) this.applyAct(u, it.act);
    // Aim again after the pick: the action bar now holds the item's action, so the preview matches what A runs.
    const again = it.act ? this.planFor(u, at) : null;
    this.plan = again && again.kind === it.plan?.kind ? again : it.plan ?? null;
    this.trail = null;
    this.menuFrom = at;
    this.note = '';
    if (it.id === 'details') {
      this.details = true;
      if (!this.plan) {
        const f = this.battle.seenAt(at);
        if (f) this.note = noAttackReason(this.battle, u, f, this.tapOptions(u));
      }
    }
    if (this.plan) {
      this.clearFloaters();
      this.emit('battle:previewed');
      if ('provokers' in this.plan && this.plan.provokers.length) this.emit('battle:aoo-warned');
    }
    this.drawOverlay();
    this.refreshHud();
  }

  /** The Details card: what the preview does with every number, and the foe's defences (D-271). */
  private renderDetails(title: string): void {
    const at = this.menuFrom;
    const u = this.hero();
    if (!this.details || !at || !u) return this.closeDetails();
    const f = this.battle.seenAt(at);
    const foe: string[] = [];
    if (f && f !== u) {
      foe.push(`${f.name}: AC ${f.ac}, ${f.hp} of ${f.maxHp} hp.`);
      for (const a of f.attacks) foe.push(`${a.name}: ${a.bonus >= 0 ? '+' : ''}${a.bonus} to hit, ${damageText(a)}.`);
    }
    if (!this.detailEl) {
      this.detailEl = h('div.b-menu.b-details', { 'data-testid': 'square-details' });
      (document.getElementById('ui') ?? document.body).append(this.detailEl);
    }
    const lines = [...(this.note ? [this.note] : []), ...this.fullLines];
    this.detailEl.replaceChildren(
      h('div.b-menu-head', {}, title || 'Details'),
      h('div.b-details-body', {}, ...lines.map((l) => h('p', {}, l)), ...(foe.length ? [h('p.b-details-foe', {}, foe.join(' '))] : [])),
      h('div.b-menu-hint', {}, this.plan ? this.padText('A confirms · L/R turns the weapon · B goes back', 'Enter confirms · Q/E turns the weapon · Esc goes back') : this.padText('B goes back', 'Esc goes back')),
    );
    this.placeCard(this.detailEl, at);
  }

  /**
   * R (or E): put the cursor on the next foe the current action can reach, nearest first, and show its forecast, so
   * A attacks (D-356); with none in reach of that action, the next foe any action reaches; with none, the next live foe,
   * which R only points at.
   */
  private pickTarget(step: number): void {
    const u = this.hero();
    if (!u || this.busy) return;
    const t = nextTarget(u.pos, this.targetPool(u).map((f) => f.pos), this.cursorAt, step);
    if (!t) return;
    if (this.foePreview(u, t)) {
      this.emit('battle:target');
      return;
    }
    if (this.plan) {
      this.plan = null;
      this.trail = null;
      this.drawOverlay();
    }
    this.setCursor(t);
    this.hoverTile(t);
    this.keepInView(t);
    this.emit('battle:target');
    this.refreshHud();
  }

  /** The foes R steps through (D-356): those the current action reaches, else those any action reaches, else all. */
  private targetPool(u: Unit): Unit[] {
    const foes = this.battle.foesOf(u).filter((f) => !f.down);
    const reach = foes.filter((f) => {
      const k = this.planFor(u, f.pos)?.kind;
      return k === 'attack' || k === 'cast' || k === 'throw';
    });
    if (reach.length) return reach;
    const any = foes.filter((f) => attackOn(this.battle, u, f, this.tapOptions(u), this.currentAct(u)));
    return any.length ? any : foes;
  }

  /** Where the cursor starts a hero's turn: the nearest foe the current action can reach this turn, else the hero. */
  private openingCursor(u: Unit): Pos {
    if (u.side !== 'haterades') return u.pos;
    const reach = this.battle.foesOf(u).filter((f) => {
      if (f.down) return false;
      const k = this.planFor(u, f.pos)?.kind;
      return k === 'attack' || k === 'cast' || k === 'throw';
    });
    return nextTarget(u.pos, reach.map((f) => f.pos), null, 1) ?? u.pos;
  }

  /** Any press but B puts an armed undo back (D-356). */
  private disarmUndo(): void {
    if (!this.undoArmedAt) return;
    this.undoArmedAt = 0;
    if (this.note === UNDO_NOTE) this.note = '';
  }

  /** The pad's cross is held: step once, then again while held (the field's walk pace). */
  private padDir(d: Facing | null): void {
    if (this.padTimer) clearTimeout(this.padTimer);
    this.padTimer = 0;
    if (!d) return;
    this.cursorCmd(d);
    const again = (ms: number): void => {
      this.padTimer = window.setTimeout(() => {
        if (!this.sys.isActive()) return;
        this.cursorCmd(d);
        again(150);
      }, ms);
    };
    again(340);
  }

  /**
   * B and Esc: cancel or undo, never a change of action (D-262). Drop the preview or the drawn route, leave withdraw,
   * hide a danger area; with none of these, undo the last command this turn, like the Undo button.
   */
  private cancel(): void {
    if (this.busy) return;
    // The square menu closes; a preview or Details picked from it goes back to that menu (D-271).
    if (this.menu) {
      this.closeMenu();
      this.menuFrom = null;
      this.emit('battle:cancel');
      this.refreshHud();
      return;
    }
    if (this.menuFrom && (this.plan || this.details || this.dangerOf)) {
      const back = this.menuFrom;
      if (this.openMenu(back)) return;
      this.menuFrom = null;
    }
    this.closeDetails();
    const u = this.hero();
    const step = backStep({ preview: !!this.plan, route: !!this.trail, withdraw: this.mode === 'withdraw', danger: !!this.dangerOf, canUndo: this.battle.canUndo() });
    if (step === 'undo') {
      // D-356: B undoes only on a second press, so pressing B to back out never takes a move back by accident.
      if (undoPress(this.undoArmedAt, Date.now(), CONFIRM_MS) === 'undo') {
        this.undoArmedAt = 0;
        return this.undo();
      }
      const at = (this.undoArmedAt = Date.now());
      this.note = UNDO_NOTE;
      window.setTimeout(() => {
        if (this.undoArmedAt !== at) return;
        this.disarmUndo();
        if (this.sys.isActive()) this.refreshHud();
      }, CONFIRM_MS);
      this.emit('battle:undo-armed');
      this.refreshHud();
      return;
    }
    if (step === 'none') {
      this.note = 'Nothing to undo this turn.';
      this.refreshHud();
      return;
    }
    if (step === 'clear') {
      this.plan = null;
      this.trail = null;
      if (u) this.setCursor(u.pos);
    } else if (step === 'leaveWithdraw') this.mode = 'move';
    else this.dangerOf = null;
    this.note = '';
    this.emit('battle:cancel');
    this.drawOverlay();
    this.refreshHud();
  }

  /** Pan (not zoom) so a square shows, when the player moved the cursor off the edge of a zoomed map. */
  /**
   * Pan (not zoom) so a square shows. `from` is a camera move already under way (a turn start's frame): the pan starts
   * from where that move ends, so it does not cut it short. `keep` is a square that must stay in view too (the hero
   * whose turn it is, D-330); when both cannot show, it wins.
   */
  private keepInView(p: Pos, from?: { zoom: number; sx: number; sy: number } | null, keep?: Pos): void {
    const cam = this.cameras.main;
    const zoom = from?.zoom ?? cam.zoom;
    const vw = cam.width / zoom, vh = cam.height / zoom;
    const m = TILE * 0.6;
    let sx = from?.sx ?? cam.scrollX, sy = from?.sy ?? cam.scrollY;
    // The visible world rectangle's left and top for a scroll (Phaser zooms about the view's center).
    const left = (s: number): number => s + cam.width / 2 - vw / 2;
    const top = (s: number): number => s + cam.height / 2 - vh / 2;
    const fit = (s: number, edge: (v: number) => number, size: number, c: number): number => {
      if (c - m < edge(s)) return s - (edge(s) - (c - m));
      if (c + m > edge(s) + size) return s + (c + m - (edge(s) + size));
      return s;
    };
    sx = fit(sx, left, vw, p.x * TILE + TILE / 2);
    sy = fit(sy, top, vh, p.y * TILE + TILE / 2);
    if (keep) {
      sx = fit(sx, left, vw, keep.x * TILE + TILE / 2);
      sy = fit(sy, top, vh, keep.y * TILE + TILE / 2);
    }
    sx = clampAxis(sx, zoom, cam.width, this.mapW());
    sy = clampAxis(sy, zoom, cam.height, this.mapH());
    const was = from ?? { sx: cam.scrollX, sy: cam.scrollY };
    if (sx === was.sx && sy === was.sy) return;
    this.tweens.killTweensOf(cam);
    this.tweens.add({ targets: cam, zoom, scrollX: sx, scrollY: sy, duration: from ? 280 : 160, ease: from ? 'Sine.easeInOut' : 'Sine.easeOut' });
  }

  // ---------------------------------------------------------------------- HUD

  private geo!: HudGeo;
  /** Every HUD command by name, also those that have no button on the pad deck layout. */
  private commands: Record<string, () => void> = {};
  /** Whether each command can run now and what its button would say, also with no button drawn. */
  private btnState: Record<string, { enabled: boolean; text: string }> = {};
  private padShortcuts: PadShortcut[] = [];
  /** The unit info box and the square info box over the map (D-275). */
  private infoEls: HTMLElement[] = [];
  private title = 'Battle';
  /** The roll line over the map while an attack resolves (D-277), and its timer. */
  private rollEl: HTMLElement | null = null;
  private rollTimer = 0;
  private duelEl: HTMLElement | null = null;
  /** The foe under the cursor's reach for next turn, drawn faintly (D-276); and whose it is. */
  private reachGfx!: Phaser.GameObjects.Graphics;
  private reachOf: string | null = null;

  // ------------------------------------------------------------------ spell picker (D-286)

  private prefsOf(u: Unit): SpellPrefs | undefined {
    if (!this.prefs.has(u.id)) this.prefs.set(u.id, this.hooks.spellPrefs?.get(u.id));
    return this.prefs.get(u.id);
  }

  private setPrefs(u: Unit, p: SpellPrefs): void {
    this.prefs.set(u.id, p);
    this.hooks.spellPrefs?.set(u.id, p);
  }

  /** The hero's starred spells (D-286), for the menus that offer spells by square. */
  private ringFor(u: Unit): SpellId[] {
    return starredSpells(this.battle, u, this.prefsOf(u));
  }

  /** The actions L steps through (D-359): the hero's starred actions, any kind. */
  private ringActsFor(u: Unit): Act[] {
    return ringActs(this.battle, u, this.prefsOf(u));
  }

  /** The starred action keys, in L order (D-359). */
  private starsFor(u: Unit): ActionKey[] {
    return starKeys(this.battle, u, this.prefsOf(u));
  }

  /**
   * The ring row (D-286): with a preview up for a caster, the action before and after the current one (what L and R
   * give), its place on the bar and uses left. The arrows step the ring; the name opens the spellbook.
   */
  private drawRing(hero: Unit | null, acts: Act[], cur: Act | null): void {
    const ui = document.getElementById('ui');
    // D-357: every hero with two or more actions, not only casters: L steps the box, so the box names what L gives.
    const show = !!ui && !!hero && !!cur && !this.book && !this.menu && acts.length > 1 &&
      (this.mode === 'spell' || cur?.kind === 'ability' || this.plan?.kind === 'attack' || this.plan?.kind === 'cast' || this.plan?.kind === 'throw');
    if (!show) {
      this.ringEl?.remove();
      this.ringEl = null;
      this.placeRing();
      return;
    }
    const u = hero!;
    const now = cur!;
    const r = ringPlace(acts, now);
    const name = (a: Act | null): string => (a ? actParts(u, a).name.replace(/ ×\d+$| · at will$/, '') : '');
    const nb = (a: Act | null): string => (a ? ringNeighbour(u, a) : '');
    const p = actParts(u, now);
    let meta = '';
    if (now.kind === 'spell') {
      const info = SPELL_INFO[now.id];
      const left = knownSpells(u).find((s) => s.id === now.id)?.uses ?? 0;
      meta = isReserve(now.id)
        ? `Reserve · level ${reservePower(u.spells, now.id).level} spell held · at will`
        : `L${info.level} ${SCHOOLS.find((x) => x.id === info.school)!.short} · ${'●'.repeat(Math.min(left, 8))} ${left} left`;
    } else meta = `${p.reach} · ${p.effect}`;
    const place = r.place > 0 ? `${r.place}/${r.count}` : 'off ring';
    const el = this.ringEl ?? h('div.b-ring', { 'data-testid': 'ring-row' });
    const btn = (cls: string, id: string, label: string, fn: () => void, ...kids: Array<string | HTMLElement>): HTMLElement => {
      const b = h(`button.${cls}`, { type: 'button', tabindex: '-1', 'data-testid': id, 'aria-label': label }, ...kids);
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
      return b;
    };
    el.replaceChildren(
      btn('b-ring-ar', 'ring-prev', `Previous: ${name(r.prev)}`, () => this.cycleAct(-1), '‹'),
      h('span.b-ring-nb', { 'data-testid': 'ring-prev-name' }, nb(r.prev)),
      btn('b-ring-cur', 'ring-name', 'Open the action book', () => this.openBook(),
        h('b', {}, `${p.icon} ${name(now)}`), h('small', {}, `${meta} · ${place}`)),
      h('span.b-ring-nb.rt', { 'data-testid': 'ring-next-name' }, nb(r.next)),
      btn('b-ring-ar', 'ring-next', `Next: ${name(r.next)}`, () => this.cycleAct(1), '›'),
    );
    if (!this.ringEl) {
      this.ringEl = el;
      ui!.append(el);
    }
    this.placeRing();
  }

  /**
   * The ring box sits under the forecast card, so the two read together (D-361): right under a card at the top of
   * the map, and at the foot of the map under a low card, where the Map, -, + and Fit buttons are. Those buttons
   * fade out while the forecast card is up, and come back when it closes. Without a card (a spell in hand, no target
   * yet) they stay: the Map button above the row must still take a tap.
   */
  private placeRing(): void {
    const el = this.ringEl;
    const card = this.duelEl;
    if (el) {
      el.classList.remove('top');
      if (card && !card.classList.contains('low')) {
        const ui = document.getElementById('ui');
        const top = card.getBoundingClientRect().bottom - (ui?.getBoundingClientRect().top ?? 0) + 6;
        el.style.top = `${Math.round(top)}px`;
        el.style.bottom = 'auto';
      } else {
        el.style.top = '';
        el.style.bottom = '';
      }
    }
    this.fadeZoom(!!card);
  }

  /** Map, -, + and Fit: hidden while the forecast card is up (D-361). */
  private fadeZoom(hide: boolean): void {
    if (this.zoomHidden === hide) return;
    this.zoomHidden = hide;
    for (const n of ZOOM_BUTTONS) {
      const bt = this.buttons[n];
      if (!bt) continue;
      this.tweens.killTweensOf([bt.bg, bt.label]);
      if (hide) bt.bg.disableInteractive();
      else bt.bg.setInteractive({ useHandCursor: true });
      if (this.reducedMotion()) bt.bg.setAlpha(hide ? 0 : 1), bt.label.setAlpha(hide ? 0 : 1);
      else this.tweens.add({ targets: [bt.bg, bt.label], alpha: hide ? 0 : 1, duration: 140, ease: 'Quad.easeOut' });
    }
  }

  /** Open the spellbook for the hero (D-286). plan: the preview to aim a pick at (else the current one). */
  private openBook(plan: Plan | null = this.plan): void {
    const u = this.hero();
    // D-359: every hero has the book: weapons, settings, abilities, spells and items, with stars for L.
    if (!u || this.busy || this.book) return;
    this.closeMenu();
    this.closeDetails();
    const b = this.battle;
    const at = plan?.kind === 'attack' ? b.unit(plan.target).pos : plan?.kind === 'cast' || plan?.kind === 'throw' ? plan.at : null;
    const there = at ? b.seenAt(at) : this.cursorAt ? b.seenAt(this.cursorAt) : null;
    const target = there && there.side !== u.side && !there.down ? there : null;
    const el = h('div.b-book', { 'data-testid': 'spellbook', role: 'dialog', 'aria-label': `Actions of ${u.short}` });
    (document.getElementById('ui') ?? document.body).append(el);
    const deck = !!this.L.deck;
    const give = pushPadField({
      dir: (d) => { if (d) this.bookDir(d); },
      a: () => this.bookA(),
      b: (down) => { if (down) this.bookB(); },
      // Start: star, sort and filter by the pad (D-289), with no tap on the chips.
      start: () => this.bookMenu(),
      l: () => this.bookTab(-1),
      r: () => this.bookTab(1),
      ...(deck ? {
        shortcuts: [{ id: 'star', label: '★ Star' }, { id: 'filter', label: 'Filter' }, { id: 'sort', label: 'Sort' }],
        shortcut: (id: string) => {
          if (id === 'star') this.bookStar();
          else if (id === 'filter') this.bookFilter();
          else if (id === 'sort') this.bookSort();
        },
      } : {}),
    });
    const p = this.prefsOf(u);
    const tab = actTabOf(actRows(b, u, p, target), p);
    this.book = { u, target, at, tab, sel: 0, grid: null, swap: null, note: '', el, give };
    // The cursor starts on the action in hand.
    const key = actKey(u, this.currentAct(u));
    const rows = this.bookList();
    const i = rows.findIndex((r) => r.key === key);
    this.book.sel = Math.max(0, i);
    this.ringEl?.remove();
    this.ringEl = null;
    this.emit('battle:book');
    this.renderBook();
  }

  /**
   * Start in the spellbook (D-289): a short list for the pad, so starring, sorting and the school filter need no tap.
   * The cross moves, A picks, B closes the list.
   */
  private bookMenu(): void {
    const bk = this.book;
    if (!bk || bk.swap || bk.grid !== null || document.querySelector('[data-testid="book-menu"]')) return;
    const p = this.prefsOf(bk.u);
    const r = this.bookList()[bk.sel];
    const sorts = SORTS[(SORTS.indexOf(sortOf(p)) + 1) % SORTS.length];
    const sum = this.bookSummary();
    const { body, close } = openWindow(this.host(), { title: 'Action book', id: 'book-menu' });
    const item = (id: string, label: string, fn: () => void): HTMLElement =>
      h('button.win-opt', { type: 'button', 'data-testid': `book-menu-${id}`, onclick: () => { close(); if (this.book === bk) fn(); } }, label);
    body.append(h('div.win-list', {},
      r ? item('star', `${this.starsFor(bk.u).includes(r.key) ? 'Unstar' : 'Star'} ${r.name}`, () => this.bookStar()) : null,
      item('sort', `Sort by ${SORT_LABEL[sorts]}`, () => this.bookSort()),
      item('school', 'Filter by school', () => this.bookFilter()),
      sum ? item('clear', 'Clear the filters', () => this.bookClear()) : null,
      item('close', 'Close the book', () => this.closeBook()),
    ));
    (body.querySelector('button') as HTMLElement | null)?.focus();
  }

  /** Close the book. B keeps its filters; the pad goes back to the fight. */
  private closeBook(refresh = true): void {
    const bk = this.book;
    if (!bk) return;
    this.book = null;
    bk.el.remove();
    bk.give();
    if (refresh && this.hero()) {
      this.drawOverlay();
      this.refreshHud();
    }
  }

  /** Every row of the book, any tab (D-359). */
  private bookAllRows(): ActRow[] {
    const bk = this.book!;
    return actRows(this.battle, bk.u, this.prefsOf(bk.u), bk.target);
  }

  /** The rows of the open tab, with the school filter and the sort. */
  private bookList(): ActRow[] {
    const bk = this.book!;
    const p = this.prefsOf(bk.u);
    return tabRows(this.bookAllRows(), this.starsFor(bk.u), bk.tab, sortOf(p), schoolsOf(p), p?.recent);
  }

  /** The summary chip: "Spells 1 · Evo · Max dmg · 2/9". Empty with no filter on. */
  private bookSummary(): string {
    const bk = this.book!;
    const p = this.prefsOf(bk.u);
    const schools = schoolsOf(p);
    const parts: string[] = [];
    if (typeof bk.tab === 'number') parts.push(actTabLabel(bk.tab));
    if (schools.length) parts.push(schools.map((x) => SCHOOLS.find((y) => y.id === x)!.short).join('+'));
    if (!parts.length) return '';
    parts.push(SORT_LABEL[sortOf(p)], `${this.bookList().length}/${this.bookAllRows().length}`);
    return parts.join(' · ');
  }

  private renderBook(): void {
    const bk = this.book;
    if (!bk) return;
    const u = bk.u;
    const p = this.prefsOf(u);
    const all = this.bookAllRows();
    const rows = this.bookList();
    bk.sel = Math.max(0, Math.min(bk.sel, rows.length - 1));
    const sort = sortOf(p);
    const schools = schoolsOf(p);
    const tap = (el: HTMLElement, fn: () => void): HTMLElement => {
      el.addEventListener('pointerdown', (e) => e.preventDefault());
      el.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
      return el;
    };
    const chip = (id: string, text: string, on: boolean, fn: () => void): HTMLElement =>
      tap(h(`button.b-book-chip${on ? '.on' : ''}`, { type: 'button', tabindex: '-1', 'data-testid': id }, text), fn);
    const head = h('div.b-book-hd', {},
      h('b', {}, `Actions · ${u.short}`),
      h('small', { 'data-testid': 'book-count' }, bk.tab === 'star' ? `${rows.length} starred` : `${rows.length} of ${all.length}`),
      tap(h('button.b-book-x', { type: 'button', tabindex: '-1', 'data-testid': 'book-close', 'aria-label': 'Close' }, '✕'), () => this.closeBook()));
    const tabs = h('div.b-book-chips', { 'data-testid': 'book-tabs' }, ...actTabs(all).map((t) =>
      chip(`book-tab-${t}`, actTabLabel(t), t === bk.tab, () => { bk.tab = t; this.saveTab(); this.renderBook(); })));
    const sum = this.bookSummary();
    const filters = h('div.b-book-chips', {},
      sum ? chip('book-summary', `${sum} ✕`, false, () => this.bookClear()) : '',
      chip('book-sort', `Sort: ${SORT_LABEL[sort]} ▾`, false, () => this.bookSort()),
      chip('book-school', `School${schools.length ? ` (${schools.length})` : ''} ▾`, schools.length > 0, () => this.bookFilter()),
    );
    if (bk.tab === 'star') filters.append(h('span.b-book-note', {}, autoStarred(p) ? 'L steps these. Star your own to change them' : 'L steps these, in this order'));
    const list = h('div.b-book-list', { 'data-testid': 'book-list', role: 'listbox' }, ...rows.map((r, i) => {
      const v = actValue(r);
      const star = r.star === 'mine' ? '★' : r.star === 'auto' ? '☆' : '';
      const row = h(`div.b-book-row${i === bk.sel ? '.sel' : ''}${r.uses <= 0 ? '.dim' : ''}`, { 'data-testid': `book-row-${r.key}`, role: 'option', 'aria-selected': String(i === bk.sel) },
        tap(h('button.b-book-star', { type: 'button', tabindex: '-1', 'data-testid': `book-star-${r.key}`, 'aria-label': star ? 'Unstar' : 'Star' }, star || '·'), () => { bk.sel = i; this.bookStar(); }),
        tap(h('button.b-book-pick', { type: 'button', tabindex: '-1', 'data-testid': `book-pick-${r.key}` },
          h('span.b-book-nm', {}, h('b', {}, r.name), h('small', {}, r.meta)),
          h('span.b-book-mx', {}, h('b', {}, v.big), h('small', {}, v.small))), () => { bk.sel = i; this.bookA(); }));
      return row;
    }));
    if (!rows.length) list.append(h('div.b-book-empty', {}, bk.tab === 'star' ? 'Nothing starred. Pick All and star some.' : 'Nothing matches. Clear the filters.'));
    const kids: Array<HTMLElement | string> = [head, tabs, filters, list];
    if (bk.note) kids.push(h('div.b-book-msg', { 'data-testid': 'book-note', role: 'status' }, bk.note));
    kids.push(h('div.b-book-hint', {}, this.padText('A pick · B close · L/R tab · Start: star, sort, school', 'Enter pick · Esc close · Q/E tab · F star · G school · O sort')));
    if (bk.grid !== null) kids.push(this.schoolGrid());
    if (bk.swap) kids.push(this.swapSheet());
    bk.el.replaceChildren(...kids);
    bk.el.querySelector('.b-book-row.sel')?.scrollIntoView?.({ block: 'nearest' });
    const hint: Array<[string, string]> = bk.swap ? [['A', 'Swap'], ['B', 'Cancel'], ['▲▼', 'Pick']]
      : bk.grid !== null ? [['A', 'Toggle'], ['B', 'Apply'], ['✚', 'Move']]
      : [['A', 'Pick'], ['B', 'Close'], ['L R', 'Tab']];
    if (this.L.deck) setPadHint(hint);
  }

  private schoolGrid(): HTMLElement {
    const bk = this.book!;
    const on = schoolsOf(this.prefsOf(bk.u));
    const cell = (i: number): HTMLElement => {
      const s = SCHOOLS[i];
      const b = h(`button.b-book-cell${on.includes(s.id) ? '.on' : ''}${bk.grid === i ? '.sel' : ''}`, { type: 'button', tabindex: '-1', 'data-testid': `book-school-${s.id}` }, s.short, h('small', {}, s.name));
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.addEventListener('click', (e) => { e.stopPropagation(); bk.grid = i; this.toggleSchool(); });
      return b;
    };
    const btn = (id: string, text: string, fn: () => void): HTMLElement => {
      const b = h('button.b-book-chip', { type: 'button', tabindex: '-1', 'data-testid': id }, text);
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
      return b;
    };
    return h('div.b-book-sub', { 'data-testid': 'book-grid' },
      h('div.b-book-hd', {}, h('b', {}, 'School'), h('small', {}, 'Several can be on')),
      h('div.b-book-grid', {}, ...SCHOOLS.map((_, i) => cell(i))),
      h('div.b-book-chips.b-book-end', {}, btn('book-grid-clear', 'Clear', () => {
        this.setPrefs(bk.u, { ...this.prefsOf(bk.u), schools: [] });
        this.renderBook();
      }), btn('book-grid-done', 'Done', () => { bk.grid = null; this.renderBook(); })));
  }

  private swapSheet(): HTMLElement {
    const bk = this.book!;
    const sw = bk.swap!;
    const ring = this.starsFor(bk.u);
    const all = this.bookAllRows();
    const label = (k: ActionKey): ActRow | undefined => all.find((r) => r.key === k);
    const kindName: Record<string, string> = { weapon: 'Weapon', ability: 'Ability', spell: 'Spell', item: 'Item' };
    return h('div.b-book-sub.b-book-swap', { 'data-testid': 'book-swap' },
      h('b', {}, `The stars are full (${ring.length} of ${ring.length}). Drop one for ${sw.name}?`),
      ...ring.map((id, i) => {
        const r = label(id);
        const b = h(`button.b-book-opt${i === sw.sel ? '.sel' : ''}`, { type: 'button', tabindex: '-1', 'data-testid': `book-drop-${id}` },
          h('span', {}, r?.name ?? id), h('span', {}, r ? (r.kind === 'spell' ? `L${r.level}` : kindName[r.kind]) : ''));
        b.addEventListener('click', (e) => { e.stopPropagation(); sw.sel = i; this.bookA(); });
        return b;
      }),
      h('small', {}, this.padText('A swap · B cancel', 'Enter swap · Esc cancel')));
  }

  private saveTab(): void {
    const bk = this.book!;
    this.setPrefs(bk.u, { ...this.prefsOf(bk.u), tab: String(bk.tab) });
  }

  private bookDir(d: Facing): void {
    const bk = this.book;
    if (!bk) return;
    const dy = d === 'up' ? -1 : d === 'down' ? 1 : 0;
    const dx = d === 'left' ? -1 : d === 'right' ? 1 : 0;
    if (bk.swap) {
      const n = this.starsFor(bk.u).length;
      bk.swap.sel = (bk.swap.sel + dy + dx + n) % n;
    } else if (bk.grid !== null) {
      const col = bk.grid % 3, row = Math.floor(bk.grid / 3);
      bk.grid = ((row + dy + 3) % 3) * 3 + (col + dx + 3) % 3;
    } else if (dy) {
      const n = this.bookList().length;
      if (n) bk.sel = (bk.sel + dy + n) % n;
    } else if (dx) {
      // Left and right on the list step the level tabs, as L and R do.
      return this.bookTab(dx);
    }
    this.renderBook();
  }

  private bookTab(step: number): void {
    const bk = this.book;
    if (!bk || bk.swap || bk.grid !== null) return;
    const tabs = actTabs(this.bookAllRows());
    const i = tabs.indexOf(bk.tab);
    bk.tab = tabs[(i + step + tabs.length) % tabs.length];
    bk.sel = 0;
    bk.note = '';
    this.saveTab();
    this.renderBook();
  }

  /** A: pick the spell and go back to the fight, aimed where the preview was. In the grid: toggle; in the swap: swap. */
  private bookA(): void {
    const bk = this.book;
    if (!bk) return;
    if (bk.swap) {
      const drop = this.starsFor(bk.u)[bk.swap.sel];
      const dropName = this.bookAllRows().find((r) => r.key === drop)?.name ?? drop;
      if (drop) this.setPrefs(bk.u, swapActStar(this.battle, bk.u, this.prefsOf(bk.u), drop, bk.swap.add));
      bk.note = drop ? `${bk.swap.name} takes ${dropName}'s place on L.` : '';
      bk.swap = null;
      return this.renderBook();
    }
    if (bk.grid !== null) return this.toggleSchool();
    const r = this.bookList()[bk.sel];
    if (!r) return;
    if (r.uses <= 0) {
      bk.note = `No uses of ${r.name} left. A rest ${r.kind === 'item' ? 'or a shop' : 'gives it back'}.`;
      return this.renderBook();
    }
    const u = bk.u;
    const at = bk.at;
    this.closeBook(false);
    this.applyAct(u, r.act);
    if (r.act.kind === 'ability') return this.previewAbility(u, r.act.id, at);
    const next = at ? this.planFor(u, at) : null;
    this.plan = next && (next.kind === 'cast' || next.kind === 'attack' || next.kind === 'throw') ? next : null;
    this.syncPlanWeapon(u);
    this.menuFrom = this.plan ? (this.menuFrom ?? at) : null;
    this.note = at && !this.plan ? `${r.name} cannot reach that square from here.` : '';
    this.emit('battle:book-pick');
    this.drawOverlay();
    this.refreshHud();
  }

  private bookB(): void {
    const bk = this.book;
    if (!bk) return;
    if (bk.swap) {
      bk.swap = null;
      return this.renderBook();
    }
    if (bk.grid !== null) {
      bk.grid = null;
      return this.renderBook();
    }
    this.closeBook();
  }

  /** Weapon in the book: star or unstar the spell under the cursor. A full ring asks which star to drop. */
  private bookStar(): void {
    const bk = this.book;
    if (!bk || bk.grid !== null || bk.swap) return;
    const r = this.bookList()[bk.sel];
    if (!r) return;
    const res = toggleActStar(this.battle, bk.u, this.prefsOf(bk.u), r.key);
    if (res.full) {
      bk.swap = { add: r.key, name: r.name, sel: 0 };
      return this.renderBook();
    }
    this.setPrefs(bk.u, res.prefs);
    const on = this.starsFor(bk.u).includes(r.key);
    bk.note = on ? `${r.name} is on L.` : `${r.name} is off L.`;
    this.emit('battle:book-star');
    this.renderBook();
  }

  /** End turn in the book: the school grid (open or close). */
  private bookFilter(): void {
    const bk = this.book;
    if (!bk || bk.swap) return;
    bk.grid = bk.grid === null ? 0 : null;
    this.renderBook();
  }

  /** Speed in the book: the next sort. */
  private bookSort(): void {
    const bk = this.book;
    if (!bk || bk.swap || bk.grid !== null) return;
    const p = this.prefsOf(bk.u);
    const next = SORTS[(SORTS.indexOf(sortOf(p)) + 1) % SORTS.length];
    this.setPrefs(bk.u, { ...p, sort: next });
    if (bk.tab === 'star') bk.tab = 'all';
    bk.sel = 0;
    this.saveTab();
    this.renderBook();
  }

  private toggleSchool(): void {
    const bk = this.book;
    if (!bk || bk.grid === null) return;
    const id = SCHOOLS[bk.grid].id;
    const on = schoolsOf(this.prefsOf(bk.u));
    this.setPrefs(bk.u, { ...this.prefsOf(bk.u), schools: on.includes(id) ? on.filter((x) => x !== id) : [...on, id] });
    bk.sel = 0;
    this.renderBook();
  }

  /** The ✕ on the summary chip: back to All with no school filter. */
  private bookClear(): void {
    const bk = this.book;
    if (!bk) return;
    bk.tab = 'all';
    bk.sel = 0;
    this.setPrefs(bk.u, { ...this.prefsOf(bk.u), schools: [], tab: 'all' });
    this.renderBook();
  }

  /** Keys while the book is open: arrows move, Enter picks, Esc closes, Q/E level, F star, G school, O sort. */
  private bookKey(e: KeyboardEvent): void {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    const dir: Record<string, Facing> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', W: 'up', s: 'down', S: 'down', a: 'left', A: 'left', d: 'right', D: 'right' };
    const run = (fn: () => void): void => { e.preventDefault(); fn(); };
    if (dir[k]) return run(() => this.bookDir(dir[k]));
    if (k === 'Enter' || k === ' ' || k === 'z' || k === 'Z') return run(() => this.bookA());
    if (k === 'Escape' || k === 'x' || k === 'X' || k === 'Backspace' || k === 'b' || k === 'B') return run(() => this.bookB());
    if (k === 'q' || k === 'Q' || (k === 'Tab' && e.shiftKey)) return run(() => this.bookTab(-1));
    if (k === 'e' || k === 'E' || k === 'Tab') return run(() => this.bookTab(1));
    if (k === 'f' || k === 'F') return run(() => this.bookStar());
    if (k === 'g' || k === 'G') return run(() => this.bookFilter());
    if (k === 'o' || k === 'O') return run(() => this.bookSort());
  }

  private shortcuts(): PadShortcut[] {
    this.padShortcuts = [
      { id: 'aux', label: 'Weapon' }, { id: 'end', label: 'End turn', confirm: 'Tap again to end turn' },
      { id: 'speed', label: this.speedLabel() },
    ];
    return this.padShortcuts;
  }

  private buildHud(): void {
    const L = this.L;
    const y0 = HUD_Y;
    const HW = L.hud.w, HH = L.hud.h;
    this.add.rectangle(HW / 2, y0 + HH / 2, HW, HH, C.panel);
    if (L.hud.x > 0) this.add.rectangle(1, y0 + HH / 2, 3, HH, HATERADE_GREEN);
    else this.add.rectangle(HW / 2, y0 + 1, HW, 3, HATERADE_GREEN);
    const t = (k: string, x: number, y: number, size: number, color: string = C.text, style = '', width = HW - 24) => {
      this.ui[k] = this.add.text(x, y0 + y, '', { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: style, wordWrap: { width }, lineSpacing: 1 });
    };
    // The Expanded sheet stays open while the player keeps that view (D-257): its buttons do not close it.
    const act: Record<string, () => void> = this.commands = {
      view: () => this.pressView(),
      act: () => this.cycleAct(1),
      withdraw: () => this.setMode('withdraw'),
      full: () => this.toggleFull(),
      rise: () => this.riseOrBreak(),
      undo: () => this.undo(),
      confirm: () => this.confirm(),
      end: () => this.endPlayerTurn(),
      auto: () => this.autoTurn(),
      avoid: () => this.toggleAvoid(),
      zoomOut: () => this.zoomBy(1 / 1.25),
      zoomIn: () => this.zoomBy(1.25),
      zoomFit: () => this.toggleFit(),
      mapView: () => this.toggleMini(),
    };
    const pX = this.G ? this.G.portrait.x : 12;
    const pSize = this.G ? this.G.portrait.size : 52;
    const pTop = this.G ? this.G.portrait.y : 34;
    const nx = pX + pSize + 12;
    this.portrait = this.add.image(pX + pSize / 2, y0 + pTop + pSize / 2, '__DEFAULT').setDisplaySize(pSize, pSize);
    this.portraitDisc = this.add.graphics();
    this.portraitInitials = this.add.text(pX + pSize / 2, y0 + pTop + pSize / 2, '', {
      fontFamily: FONT, fontSize: `${Math.round(pSize * 0.36)}px`, fontStyle: 'bold', color: '#ffffff', stroke: '#11121a', strokeThickness: 4,
    }).setOrigin(0.5);
    this.portraitFrame = this.add.graphics();
    this.hpBar = this.add.graphics();
    if (this.G) {
      // Portrait phone and desktop: the planned HUD from battleUx (phone: 13 px text, 44 px buttons; desktop: 14+ px text, 40+ px buttons).
      const G = this.G;
      // The forecast ends above the action bar (or the command row where the bar sits elsewhere).
      const commands = new Set([...COMMANDS, ...ACTION].map(([n]) => n));
      const tops = G.buttons.filter((b) => commands.has(b.name)).map((b) => b.y - b.h / 2);
      // The pad deck layout has no command row: the forecast runs down to the log line.
      const cmdTop = tops.length ? Math.min(...tops) : G.logY;
      this.geo = { pX, pSize, pTop, nx: G.hpBar.x, hpBarY: G.hpBar.y, btnTop: cmdTop };
      this.buildPlannedHud(G, t, act);
      this.buildSheet();
      return;
    }

    // Landscape phone: one compact column to the right of the map, drawn near 1:1.
    const textW = HW - nx - 12;
    t('banner', 12, 8, 16, C.gold, 'bold', HW - 196);
    t('name', nx, 32, 15, C.text, 'bold', textW);
    t('label', nx, 50, 12, C.dim, '', textW);
    t('hp', nx, 65, 13, C.text, '', textW);
    t('status', nx, 88, 12, C.warn, 'bold', textW);
    // Command row: its top bounds the forecast panel above it. The More sheet opens over the forecast, right above it.
    const cols = 4, gap = 5, bh = 32;
    const rows = Math.ceil(COMMANDS.length / cols);
    const logLinesL = 2;
    const btnTop = HH - 6 - logLinesL * 15 - 4 - rows * bh - (rows - 1) * gap;
    const actTop = btnTop - gap - bh;
    this.geo = { pX, pSize, pTop, nx, hpBarY: 82, btnTop: actTop };

    t('budget', 12, 104, 12, C.dim, '', HW - 24);
    const fx = 12, fy = 142, fw = HW - 24;
    t('terrain', fx, 125, 12, C.dim, '', fw);
    t('fcTitle', fx, fy, 14, C.text, 'bold', fw);
    t('warn', fx, fy + 20, 13, C.warn, 'bold', fw);
    t('fc', fx, fy + 20, 12, C.text, '', fw);

    const bw = (HW - 24 - gap * (cols - 1)) / cols;
    COMMANDS.forEach(([n, label], i) => {
      const col = i % cols, row = Math.floor(i / cols);
      this.button(n, 12 + bw / 2 + col * (bw + gap), y0 + btnTop + bh / 2 + row * (bh + gap), bw, bh, label, act[n]);
    });
    this.button('act', HW / 2, y0 + actTop + bh / 2, HW - 24, bh, 'Action', act.act);
    const sheetRows = Math.ceil(MORE.length / cols);
    const sheetTop = actTop - gap - sheetRows * bh - (sheetRows - 1) * gap;
    MORE.forEach(([n, label], i) => {
      const col = i % cols, row = Math.floor(i / cols);
      this.button(n, 12 + bw / 2 + col * (bw + gap), y0 + sheetTop + bh / 2 + row * (bh + gap), bw, bh, label, act[n]);
    });
    this.buildSheet();
    const zx = HW - 12;
    const zh = 26, zy = y0 + 16;
    this.button('mapView', zx - 166, zy, 44, zh, 'Map', act.mapView);
    this.button('zoomOut', zx - 120, zy, 40, zh, '−', act.zoomOut);
    this.button('zoomIn', zx - 74, zy, 40, zh, '+', act.zoomIn);
    this.button('zoomFit', zx - 26, zy, 48, zh, 'Fit', act.zoomFit);
    const logY = btnTop + rows * (bh + gap) + 2;
    this.ui.log = this.add.text(12, y0 + logY, '', { fontFamily: FONT, fontSize: '12px', color: C.dim, lineSpacing: 1, wordWrap: { width: HW - 24 } });
    const lines = Math.max(1, Math.min(logLinesL, Math.floor((HH - logY - 4) / 15)));
    this.ui.log.setData('lines', lines).setData('maxH', lines * 15 + 2);
  }

  /**
   * Planned HUD (battleUx.phoneHud / deskHud): real css pixels (layoutFor). Phone: text at least 13 px, buttons 44 px,
   * zoom buttons over the map. Desktop: text at least 14 px, buttons at least 40 px, zoom buttons in the HUD.
   */
  private buildPlannedHud(G: PhoneHud, t: (k: string, x: number, y: number, size: number, color?: string, style?: string, width?: number) => void, act: Record<string, () => void>): void {
    const color: Record<string, string> = { banner: C.gold, label: C.dim, status: C.warn, warn: C.warn, terrain: C.dim, budget: C.dim };
    const bold = new Set(['banner', 'name', 'fcTitle', 'status', 'warn']);
    for (const [k, at] of Object.entries(G.at)) t(k, at.x, at.y, G.text[k], color[k] ?? C.text, bold.has(k) ? 'bold' : '', at.w);
    // The compact panel over the pad deck (D-279): these texts end at their spot's x, so two share a row.
    for (const k of G.rightAlign ?? []) this.ui[k]?.setOrigin(1, 0).setAlign('right');
    this.ui.fc.setLineSpacing(0);
    this.ui.warn.setLineSpacing(0);
    for (const b of G.buttons) this.button(b.name, b.x, HUD_Y + b.y, b.w, b.h, b.label, act[b.name]);
    if (G.overlay.length) this.buildOverlay(G, act);
    this.ui.log = this.add.text(G.at.budget.x, HUD_Y + G.logY, '', {
      fontFamily: FONT, fontSize: `${G.text.log}px`, color: C.dim, lineSpacing: 0, wordWrap: { width: G.at.budget.w },
    });
    this.ui.log.setData('lines', G.logLines);
    // Long entries wrap, so the log also keeps to its height (refreshHud drops the oldest entries, then cuts the last one).
    this.ui.log.setData('maxH', G.logLines * G.logLineH + 2);
    // The compact panel has no room for the log; the roll line over the map shows each attack (D-277, D-279).
    if (G.compact) this.ui.log.setVisible(false);
  }

  /** The phone zoom buttons: a third camera shows them over the map's bottom-right corner. */
  private buildOverlay(G: PhoneHud, act: Record<string, () => void>): void {
    const x0 = Math.min(...G.overlay.map((b) => b.x - b.w / 2));
    const y0 = Math.min(...G.overlay.map((b) => b.y - b.h / 2));
    const x1 = Math.max(...G.overlay.map((b) => b.x + b.w / 2));
    const y1 = Math.max(...G.overlay.map((b) => b.y + b.h / 2));
    this.overRect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    for (const b of G.overlay) this.button(b.name, b.x, OVER_Y + b.y, b.w, b.h, b.label, act[b.name]);
    for (const b of G.overlay) this.buttons[b.name].bg.setAlpha(0.88);
    this.cameras.add(x0, y0, x1 - x0, y1 - y0).setScroll(x0, OVER_Y + y0);
  }

  /**
   * The Expanded sheet: the rare choices on an opaque panel, shown in Expanded view on the player's turn (D-257).
   * Portrait phone and desktop: it takes the unit card's place, so the forecast keeps its full numbers.
   * Landscape phone: it opens over the forecast, as the old More sheet did.
   */
  private sheetOpen = false;
  private sheetBg: Phaser.GameObjects.Rectangle | null = null;
  /** Simple or Expanded fight menu: the Fight menu setting (hooks.view); the plain prototype keeps it for the page. */
  private expanded = false;

  private buildSheet(): void {
    const bs = MORE.map(([n]) => this.buttons[n]);
    const tight = !!this.G?.sheetCovers.length;
    const y0 = Math.min(...bs.map((b) => b.bg.y - b.bg.height / 2)) - (tight ? 2 : 6);
    const y1 = Math.max(...bs.map((b) => b.bg.y + b.bg.height / 2)) + (tight ? 2 : 4);
    this.sheetBg = this.add.rectangle(this.L.hud.w / 2 + 1.5, (y0 + y1) / 2, this.L.hud.w - 3, y1 - y0, C.panel).setDepth(30).setInteractive();
    for (const b of bs) {
      b.bg.setDepth(31);
      b.label.setDepth(32);
    }
    this.showSheet(false);
  }

  private showSheet(on: boolean): void {
    this.sheetOpen = on;
    this.sheetBg?.setVisible(on);
    this.coverUnitCard();
    // Landscape: forecast lines the sheet would half cover stay hidden while it is open; the title above it still shows.
    const overForecast = !this.G?.sheetCovers.length;
    this.ui.fc?.setVisible(!this.G?.compact && !(on && overForecast));
    this.ui.warn?.setVisible(!this.G?.compact && !(on && overForecast));
    if (this.sheetBg?.input) this.sheetBg.input.enabled = on;
    for (const [n] of MORE) {
      const b = this.buttons[n];
      b.bg.setVisible(on);
      b.label.setVisible(on);
      if (b.bg.input) b.bg.input.enabled = on;
    }
  }

  /** Hide the unit card while the sheet sits over it (portrait phone and desktop). */
  private coverUnitCard(): void {
    const hide = this.sheetOpen && !!this.G?.sheetCovers.length;
    for (const k of this.G?.sheetCovers ?? []) this.ui[k]?.setAlpha(hide ? 0 : 1);
    for (const o of [this.portrait, this.portraitDisc, this.portraitInitials, this.portraitFrame, this.hpBar]) o?.setAlpha(hide ? 0 : 1);
  }

  /**
   * The View button and the pad's Start (D-264). While a move preview provokes and a route round exists, it is
   * Go round; on that route it is Direct; else it switches the Simple and the Expanded fight menu (D-257).
   */
  private pressView(): void {
    if (!this.goRound()) this.toggleView();
  }

  /** Go round on a risky move, or back to the direct route (D-264). False when the preview has no other route. */
  private goRound(): boolean {
    const u = this.hero();
    const pl = this.plan;
    if (!u || !pl) return false;
    const alt = goRoundPlan(this.battle, u, pl);
    const back = pl.kind === 'move' && pl.goRound ? this.planFor(u, pl.to) : null;
    if (!alt && !back) return false;
    this.plan = alt ?? back;
    this.trail = null;
    this.note = '';
    this.emit(alt ? 'battle:go-round' : 'battle:direct');
    this.drawOverlay();
    this.refreshHud();
    return true;
  }

  /**
   * Start on the pad, H on a keyboard (D-356): Go round on a risky move; on an attack preview, the foe's menu (Details,
   * Danger area, All spells); else the hero's own menu from wherever the cursor is. Start on the hero's open menu closes
   * it. Simple and Expanded are in Options (and the View button off the deck).
   */
  private pressStart(): void {
    const u = this.hero();
    if (!u || this.busy) return;
    this.disarmUndo();
    if (this.goRound()) return;
    if (this.menu) {
      const own = samePos(this.menu.at, u.pos);
      this.closeMenu();
      this.refreshHud();
      if (own) return;
    }
    const pl = this.plan;
    const at = pl?.kind === 'attack' ? this.battle.unit(pl.target).pos : pl?.kind === 'cast' || pl?.kind === 'throw' ? pl.at : null;
    if (at && !samePos(at, u.pos) && this.openMenu(at)) return;
    this.openMenu(u.pos);
  }

  /**
   * The deck's second shortcut (D-357): it switches between the two groups on the bar. On a spell it reads Weapon and
   * puts a weapon on the bar; on a weapon it reads Spells for a caster and puts a starred spell on the bar; for a hero
   * with no spells it reads Weapon and steps to the next weapon. The forecast box follows, as with L.
   */
  private auxShortcut(): void {
    const u = this.hero();
    if (!u) return;
    this.closeMenu();
    this.closeDetails();
    this.menuFrom = null;
    const cur = this.currentAct(u);
    const spells = allActs(this.battle, u).some(isCastSpell);
    if (cur.kind !== 'weapon' || !spells) this.cycleAct(1, (a) => a.kind === 'weapon' && !a.power && !a.smite && (cur.kind !== 'weapon' || a.index !== cur.index));
    else this.cycleAct(1, isCastSpell);
  }

  /** The label of the deck's second shortcut (D-357): the group it switches to. */
  private auxLabel(u: Unit): string {
    const spells = allActs(this.battle, u).some(isCastSpell);
    return this.currentAct(u).kind === 'weapon' && spells ? 'Spells' : 'Weapon';
  }

  /** " (Start)" after a button name on a touch screen, where the pad's Start presses it too. */
  private padHint(button: string): string {
    return typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches ? '' : ` (${button})`;
  }

  /** Switch between the Simple and the Expanded fight menu (D-257). */
  private toggleView(): void {
    this.expanded = !this.expanded;
    this.hooks.view?.set(this.expanded);
    this.showSheet(this.expanded && !!this.hero());
    this.emit('battle:view');
    this.refreshHud();
  }

  /** The action the next tap on a foe or a square uses: the weapon, the spell or the flask on the action bar. */
  private currentAct(u: Unit): Act {
    const ab = this.abilityOn.get(u.id);
    if (ab) return { kind: 'ability', id: ab };
    if (this.mode === 'spell') {
      const id = this.currentSpell(u);
      if (id) return { kind: 'spell', id };
    }
    if (this.mode === 'throw') return { kind: 'flask' };
    const smite = this.smiteOn.has(u.id) && (u.smite?.uses ?? 0) > 0;
    return { kind: 'weapon', index: this.weapon.get(u.id) ?? 0, power: this.powerOn.has(u.id), ...(smite ? { smite } : {}) };
  }

  /** The action bar: pick the next action (step -1: the one before). The planned target stays when it can. */
  private cycleAct(step: number, only?: (a: Act) => boolean): void {
    const u = this.hero();
    if (!u) return;
    // L steps the starred actions (D-359); the Weapon and Spells button reaches every action of its group.
    const all = only ? allActs(this.battle, u) : this.ringActsFor(u);
    const cur0 = this.currentAct(u);
    // only (D-357): the Weapon or Spells shortcut steps within one group; the current action stays in the list as
    // the place to step from.
    const acts = only ? all.filter((a) => only(a) || sameAct(a, cur0)) : all;
    // L on a foe with no preview up (D-357): aim at that foe, so the forecast box shows the new action.
    const there = !this.plan && this.cursorAt ? this.battle.seenAt(this.cursorAt) : null;
    const aimed = there && !there.down && there.side !== u.side ? there.pos : null;
    const target = this.plan?.kind === 'attack' ? this.battle.unit(this.plan.target).pos : this.plan?.kind === 'cast' || this.plan?.kind === 'throw' ? this.plan.at : aimed;
    let next = nextAct(acts, cur0, step);
    if (next && only && sameAct(next, cur0) && acts.length > 1) next = nextAct(acts, next, step);
    if (!next) return;
    // D-284: with an attack preview open, skip the actions that cannot reach its target, so the forecast stays up
    // and shows the new numbers. A foe only under the cursor (no preview yet) skips nothing: every action stays one L
    // away, and the box shows the foe's forecast when the new action reaches it (D-357).
    if (target && !aimed) {
      const cur = this.currentAct(u);
      let probe: Act | undefined = next;
      for (let i = 0; i < acts.length && probe; i++) {
        if (this.reaches(u, probe, target)) break;
        probe = nextAct(acts, probe, step);
        if (probe && sameAct(probe, cur)) probe = undefined;
      }
      if (!probe) {
        this.note = 'No other action reaches this target.';
        this.refreshHud();
        return;
      }
      next = probe;
    }
    this.applyAct(u, next);
    if (next.kind === 'ability') return this.previewAbility(u, next.id, target ?? this.cursorAt);
    const aim = target && (!aimed || this.reaches(u, next, target)) ? target : null;
    this.plan = aim ? this.planFor(u, aim) : this.plan && 'path' in this.plan && this.mode !== 'withdraw' ? this.planFor(u, this.plan.to) : null;
    this.syncPlanWeapon(u);
    this.note = this.plan ? '' : `Now: ${actParts(u, this.currentAct(u)).name}`;
    this.emit('battle:act');
    this.drawOverlay();
    this.refreshHud();
  }

  /**
   * A class ability in hand (D-359): preview it at once, as its item in the hero's menu does, so A uses it. Lay on
   * hands aims at the square at when it can (an ally or an undead next to the paladin), else at the paladin.
   */
  private previewAbility(u: Unit, id: AbilityId, at: Pos | null): void {
    const b = this.battle;
    let pl: Plan | null = null;
    if (id === 'rage' && b.canRage(u)) pl = { kind: 'rage' };
    else if (id === 'turn' && b.canTurn(u)) pl = { kind: 'turn', targets: b.turnTargets(u).map((x) => x.id) };
    else if (id === 'sing' && b.canSing(u)) pl = { kind: 'sing' };
    else if (id === 'lay') {
      const t = at && b.canLayOnHands(u, at) ? at : b.canLayOnHands(u, u.pos) ? u.pos : null;
      if (t) pl = { kind: 'layOnHands', at: { ...t } };
    }
    this.closeMenu();
    this.closeDetails();
    this.menuFrom = null;
    this.trail = null;
    this.plan = pl;
    const where = pl?.kind === 'layOnHands' ? pl.at : u.pos;
    this.setCursor(where);
    this.hoverTile(where);
    this.keepInView(where, undefined, u.pos);
    this.note = pl ? '' : `${actParts(u, { kind: 'ability', id }).name.replace(/ ×\d+$| \d+ hp$/, '')} cannot be used now.`;
    if (pl) this.emit('battle:previewed');
    this.emit('battle:act');
    this.drawOverlay();
    this.refreshHud();
  }

  /** True when action a, put on the bar, gives an attack, cast or throw on square t. The bar is put back after. */
  private reaches(u: Unit, a: Act, t: Pos): boolean {
    // A class ability (D-359) reaches a foe only as lay on hands on an undead next to the paladin.
    if (a.kind === 'ability') return a.id === 'lay' && this.battle.canLayOnHands(u, t) && this.battle.seenAt(t)?.side !== u.side;
    const ab = this.abilityOn.get(u.id);
    const keep = { weapon: this.weapon.get(u.id), power: this.powerOn.has(u.id), smite: this.smiteOn.has(u.id), mode: this.mode, spell: this.spellPick.get(u.id) };
    this.applyAct(u, a);
    const pl = this.planFor(u, t);
    // D-357: the planner may swap in another weapon that reaches (a crossbow for a sword out of reach); that counts as
    // the other weapon reaching, not this one, so the bar never names a weapon the forecast does not use.
    const k = pl && a.kind === 'weapon' && pl.kind === 'attack' && pl.weapon !== a.index ? null : pl?.kind;
    if (keep.smite) this.smiteOn.add(u.id);
    else this.smiteOn.delete(u.id);
    if (keep.weapon === undefined) this.weapon.delete(u.id);
    else this.weapon.set(u.id, keep.weapon);
    if (keep.power) this.powerOn.add(u.id);
    else this.powerOn.delete(u.id);
    this.mode = keep.mode;
    if (keep.spell === undefined) this.spellPick.delete(u.id);
    else this.spellPick.set(u.id, keep.spell);
    if (ab) this.abilityOn.set(u.id, ab);
    return k === 'attack' || k === 'cast' || k === 'throw';
  }

  /**
   * The bar names the weapon the preview uses (D-357): when the planner swapped in another weapon that reaches (a tap
   * on a foe out of sword reach plans the crossbow), put that weapon on the bar.
   */
  private syncPlanWeapon(u: Unit): void {
    const pl = this.plan;
    // A tap or A that plans a move, an attack or a cast takes the ability back out of hand (D-359).
    if (pl && pl.kind !== 'rage' && pl.kind !== 'turn' && pl.kind !== 'sing' && pl.kind !== 'layOnHands') this.abilityOn.delete(u.id);
    if (pl?.kind !== 'attack' || this.mode !== 'move' || (this.weapon.get(u.id) ?? 0) === pl.weapon) return;
    this.applyAct(u, { kind: 'weapon', index: pl.weapon, power: false });
  }

  /** Put one action on the bar: the weapon (and Power Attack), the spell or the flask. */
  private applyAct(u: Unit, next: Act): void {
    // A class ability (D-359) sits over the bar: the weapon or spell under it stays for after.
    if (next.kind === 'ability') {
      this.abilityOn.set(u.id, next.id);
      return;
    }
    this.abilityOn.delete(u.id);
    if (next.kind === 'weapon') {
      this.weapon.set(u.id, next.index);
      if (next.power) this.powerOn.add(u.id);
      else this.powerOn.delete(u.id);
      if (next.smite) this.smiteOn.add(u.id);
      else this.smiteOn.delete(u.id);
      if (this.mode === 'spell' || this.mode === 'throw') this.mode = 'move';
    } else if (next.kind === 'spell') {
      const ready = (u.spells ?? []).filter((s) => s.uses > 0);
      this.spellPick.set(u.id, Math.max(0, ready.findIndex((s) => s.id === next.id)));
      this.mode = 'spell';
    } else this.mode = 'throw';
  }

  /** The hover line: terrain under the pointer, cut to one line. On a portrait phone it shares its line with the status. */
  private showTerrain(): void {
    const tx = this.ui.terrain;
    if (!this.G) {
      tx.setText(this.hoverText);
      return;
    }
    const st = this.ui.status;
    if (this.G.compact) {
      // The compact panel (D-279): conditions, then the square, at the right end of the budget row.
      st.setVisible(false);
      const parts = [st.text, this.hoverText].filter(Boolean);
      tx.setColor(st.text ? C.warn : C.dim).setFontStyle(st.text ? 'bold' : '');
      this.oneLine(tx, [parts.join(' · '), st.text || this.hoverText]);
      return;
    }
    const shared = this.G.at.terrain.y === this.G.at.status.y;
    const x = shared && st.text ? st.x + st.width + 10 : this.G.at.terrain.x;
    const room = this.G.at.terrain.x + this.G.at.terrain.w - x;
    const max = Math.max(0, Math.floor(room / (this.G.text.terrain * 0.5)));
    const text = this.hoverText.length > max ? `${this.hoverText.slice(0, Math.max(0, max - 1))}…` : this.hoverText;
    tx.setX(x).setText(text).setWordWrapWidth(Math.max(10, room));
  }

  private button(name: string, x: number, y: number, w: number, h: number, text: string, fn: () => void): void {
    const bg = this.add.rectangle(x, y, w, h, 0xeef2fb).setStrokeStyle(2, C.panelEdge).setInteractive({ useHandCursor: true });
    const label = this.add.text(x, y, '', { fontFamily: FONT, fontSize: '14px', color: C.text, fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
    const bt: Button = { bg, label, enabled: true, w };
    this.fitLabel(bt, text);
    // A press squeezes the button a little and lets go on release, so a tap feels taken (D-254).
    const press = (on: boolean): void => {
      if (this.reducedMotion()) return;
      const s = on && bt.enabled && !this.busy ? 0.94 : 1;
      this.tweens.add({ targets: bg, scale: s, duration: 70, ease: 'Quad.easeOut' });
    };
    bg.on('pointerdown', () => press(true));
    bg.on('pointerout', () => press(false));
    bg.on('pointerover', () => { if (bt.enabled && !this.busy) bg.setStrokeStyle(2, 0x2f6fd6); });
    bg.on('pointerout', () => bg.setStrokeStyle(2, C.panelEdge));
    bg.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      press(false);
      if (bt.enabled && !this.busy) fn();
    });
    this.buttons[name] = bt;
  }

  private setButton(name: string, enabled: boolean, text?: string, active = false): void {
    this.btnState[name] = { enabled, text: text ?? this.btnState[name]?.text ?? '' };
    const bt = this.buttons[name];
    if (!bt) return; // not drawn on this layout (the pad deck does its work)
    bt.enabled = enabled;
    bt.bg.setFillStyle(!enabled ? 0xe2e6f0 : active ? (name === 'confirm' ? 0xc0362a : 0x2f6fd6) : 0xeef2fb);
    bt.label.setColor(!enabled ? '#9aa0b8' : active ? '#ffffff' : C.text);
    if (text && text !== bt.label.text) this.fitLabel(bt, text);
  }

  /**
   * Set a button's text and fit it: long labels ("Full attack: off", spell names) shrink a little, never below
   * the HUD minimum (13 px on a portrait phone, 14 px on a desktop), then wrap to two lines where the button is tall enough;
   * anything still too big is scaled down to fit (the small landscape buttons).
   */
  private fitLabel(bt: Button, text: string): void {
    const max = bt.w - 8;
    const room = bt.bg.height - 4;
    const min = this.G ? this.G.buttonMin : 12;
    let size = this.G ? this.G.text.button : 13;
    bt.label.setScale(1).setWordWrapWidth(null).setLineSpacing(0).setFontSize(size).setText(text);
    while (bt.label.width > max && size > min) bt.label.setFontSize(--size);
    if (bt.label.width > max && room >= 2 * size + 4) bt.label.setWordWrapWidth(max).setLineSpacing(-2);
    if (bt.label.width > max || bt.label.height > room) bt.label.setScale(Math.min(max / bt.label.width, room / bt.label.height, 1));
  }

  private refreshHud(): void {
    if ((this.menu || this.detailEl) && (!this.hero() || this.busy)) {
      this.closeMenu();
      this.closeDetails();
      this.menuFrom = null;
    }
    const b = this.battle;
    this.hooks.story?.(b);
    const u = b.current();
    const out = b.outcome();
    // One line: on a narrow phone "Round 1 · Maren's turn" wrapped over the hero's name, so shorter forms are tried first.
    this.oneLine(this.ui.banner, out ? [out === 'haterades' ? `${this.sideName} win` : `${this.sideName} fall`]
      : [`Round ${b.round} · ${u.short}'s turn`, `Round ${b.round} · ${u.short}`, `${u.short}'s turn`]);
    if (!out && !this.searchShown && b.hiddenFoes().length && !b.living('monsters').some((m) => !m.dormant)) {
      // Hidden groups (D-347): every foe in view is down, but the fight goes on until the rest are found.
      this.searchShown = true;
      this.banner('Not over yet', 'More foes hide on this map', 'round');
    }
    if (out && !this.ended) {
      this.ended = true;
      this.setBob(null);
      this.setCursor(null);
      this.banner(out === 'haterades' ? 'Victory' : 'Defeat', out === 'haterades' ? 'The field is yours' : 'The party falls back', out === 'haterades' ? 'win' : 'lose');
      this.emit(out === 'haterades' ? 'battle:won' : 'battle:lost');
      if (this.hooks.end) this.time.delayedCall(this.ms(1400), () => this.hooks.end?.(out, b));
    }
    const shown = this.plan?.kind === 'attack' ? b.unit(this.plan.target) : u;
    this.ui.name.setText(shown.name).setColor(shown.side === 'haterades' ? C.good : C.bad);
    this.ui.label.setText(shown.label);
    const hpNow = `HP ${Math.max(0, shown.hp)}/${shown.maxHp}  AC ${shown.ac}`;
    this.ui.hp.setText(`${hpNow}  Speed ${shown.speedFt} ft.`);
    if (this.G?.compact) {
      // One line each in the compact panel (D-279): shorter forms first, then cut with an ellipsis.
      this.oneLine(this.ui.name, [shown.name]);
      this.oneLine(this.ui.label, [shown.label]);
      this.oneLine(this.ui.hp, [`${hpNow}  Speed ${shown.speedFt} ft.`, `${hpNow}  ${shown.speedFt} ft.`, hpNow]);
    }
    this.hpBar.clear();
    const { nx, hpBarY } = this.geo;
    const barW = this.G ? this.G.hpBar.w : Math.min(200, this.L.hud.w - nx - 16);
    const frac = Math.max(0, shown.hp) / shown.maxHp;
    this.hpBar.fillStyle(0x000000).fillRect(nx, HUD_Y + hpBarY, barW, 8);
    this.hpBar.fillStyle(frac > 0.5 ? 0x63d471 : frac > 0.25 ? 0xf4d35e : 0xe5533d).fillRect(nx + 1, HUD_Y + hpBarY + 1, (barW - 2) * frac, 6);
    const st: string[] = [];
    if (shown.flatFooted) st.push('Flat-footed');
    if (shown.paralyzedRounds > 0) st.push(`Paralyzed ${shown.paralyzedRounds} rd`);
    if (shown.prone) st.push('Prone');
    if (shown.stuck) st.push('Held by plants');
    else if (shown.entangled) st.push('Entangled');
    // Class magic (D-303): rage, fatigue, Bless, turned undead, and what the hero has left today.
    if (shown.rageRounds > 0) st.push(`Raging ${shown.rageRounds} rd`);
    if (shown.fatigued) st.push('Fatigued');
    if (shown.blessed) st.push('Blessed +1 to hit');
    // Size (D-332): a big creature says how many squares it fills and how far it reaches; Enlarge Person its rounds.
    if (spaceOf(shown) > 1) st.push(`${SIZE_NAME[shown.size ?? 'medium']} ${spaceOf(shown)}x${spaceOf(shown)}, reach ${reachOf(shown)} ft.`);
    if (shown.enlarged) st.push(`Enlarged ${shown.enlarged.rounds} rd`);
    if (shown.turnedRounds > 0) st.push(`Turned ${shown.turnedRounds} rd${shown.cowering ? ', cowering' : ''}`);
    // Bardic music, lay on hands and favored enemy (D-322 to D-324).
    if (shown.singing) st.push('Singing');
    if (shown.courage) st.push(`Inspired +${shown.courage}${shown.courageBy ? '' : ` (${shown.courageRounds} rd)`}`);
    if (shown.side === 'haterades') {
      if (shown.rage && shown.rage.uses > 0 && !shown.raged) st.push(`Rage ×${shown.rage.uses}`);
      if (shown.smite && shown.smite.uses > 0) st.push(`Smite ×${shown.smite.uses}`);
      if (shown.turnUndead && shown.turnUndead.uses > 0) st.push(`Turn undead ×${shown.turnUndead.uses}`);
      if (shown.layOnHands && shown.layOnHands.uses > 0) st.push(`Lay on hands ${shown.layOnHands.uses} hp`);
      if (shown.music && shown.music.uses > 0 && !shown.singing) st.push(`Song ×${shown.music.uses}`);
      if (shown.favoredEnemies?.length) st.push(`Favored: ${shown.favoredEnemies.map((f) => `${FAVORED_SHORT[f.kind]} +${f.bonus}`).join(', ')}`);
    }
    const mine = this.hero();
    if (mine && shown.side !== mine.side && favoredBonus(mine, shown)) st.push(`${mine.short}'s favored enemy: +${favoredBonus(mine, shown)} damage`);
    if (shown.alignment && shown.side !== 'haterades' && isEvil(shown)) st.push('Evil');
    if (shown.burning) st.push('Burning');
    if (shown.damageReduction) st.push(drText(shown));
    if (shown.vulnerableToFire) st.push('Fire hurts it more');
    if (shown.despair) st.push(`Despair: Will DC ${shown.despair.dc}`);
    this.ui.status.setText(st.join(' · '));
    this.showTerrain();
    this.drawPortrait(shown);

    const hero = this.hero();
    const bud = b.budget;
    if (hero) {
      const left = [bud.standard && !bud.fullRound ? 'standard' : '', (bud.move || bud.standard) && !bud.fullRound && !bud.stepped ? 'move' : '', b.canStep(hero) ? '5-ft step' : ''].filter(Boolean);
      const what = left.length ? left.join(', ') : 'nothing';
      // One line: on a landscape phone two lines ran into the square name under it.
      this.oneLine(this.ui.budget, [`Left this turn: ${what}`, `Left: ${what}`]);
    } else this.ui.budget.setText('');
    this.writePanel(hero);

    const a = hero ? this.selectedAttack(hero) : null;
    const pv = this.plan;
    const goRound = hero && pv ? goRoundPlan(b, hero, pv) : null;
    const onRound = pv?.kind === 'move' && !!pv.goRound;
    this.setButton('view', !!hero, goRound ? 'Go round' : onRound ? 'Direct' : this.expanded ? 'Simple' : 'Expanded', this.expanded || !!goRound);
    // The action bar: what the next tap uses, with its reach and damage. A tap picks the next one (D-257).
    const acts = hero ? this.ringActsFor(hero) : [];
    const cur = hero ? this.currentAct(hero) : null;
    const compact = !this.G || this.L.hud.w < 360;
    this.setButton('act', !!hero && acts.length > 1, hero && cur ? actLabel(hero, cur, compact) : 'Enemy turn', !!hero && cur?.kind !== 'weapon');
    this.setButton('withdraw', !!hero && b.canWithdraw(hero), undefined, this.mode === 'withdraw');
    const fullOk = !!hero && !!a && this.mode === 'move' && b.canFullAttack(hero) && b.fullAttackHelps(hero, a);
    this.setButton('full', fullOk, `Full attack: ${fullOk && this.fullAttack ? 'on' : 'off'}`, fullOk && this.fullAttack);
    const rise = hero?.stuck ? 'Break free' : 'Stand up';
    this.setButton('rise', !!hero && ((hero.prone && !hero.stuck) || (hero.stuck && b.canFullAttack(hero))), rise);
    this.setButton('avoid', !!hero, `Avoid AoO: ${this.avoid ? 'on' : 'off'}`, this.avoid);
    if (this.sheetOpen !== (this.expanded && !!hero)) this.showSheet(this.expanded && !!hero);
    else this.coverUnitCard();
    this.setButton('undo', !!hero && b.canUndo());
    this.setButton('confirm', !!hero && !!this.plan, hero && this.planProvokes(hero) ? 'Confirm: provokes' : 'Confirm', !!this.plan);
    // The plain prototype: after a battle this button starts the next fight. In the game the RPG layer takes over (hooks.end).
    const over = !!b.outcome() && !this.hooks.end;
    const next = over ? nextFight(this.fight, b.outcome()) : this.fight;
    this.setButton('end', !!hero || over, over ? (next === this.fight ? 'Play again' : 'Next fight') : 'End turn', over);
    this.setButton('auto', !!hero && !b.canUndo());
    if (this.L.deck) this.writePadHint(hero, cur);
    this.drawRing(hero, acts, cur);
    for (const z of ['zoomOut', 'zoomIn']) this.setButton(z, true);
    const atFit = this.cameras.main.zoom <= this.fitZoom() + 0.01;
    this.setButton('zoomFit', true, this.preFit && atFit ? 'Back' : 'Fit');
    this.setButton('mapView', true, 'Map', !!this.miniEl);
    const n = (this.ui.log.getData('lines') as number) ?? 4;
    const tail = b.log.filter((l) => !l.text.startsWith('Round ')).slice(-n).map((l) => l.text);
    this.ui.log.setText(tail.join('\n'));
    const maxH = this.ui.log.getData('maxH') as number | undefined;
    while (maxH && tail.length > 1 && this.ui.log.height > maxH) {
      tail.shift();
      this.ui.log.setText(tail.join('\n'));
    }
    // A single entry still too tall (the long Initiative line on a small phone) is cut with "…".
    if (maxH && tail.length === 1 && this.ui.log.height > maxH) {
      const words = tail[0].split(' ');
      while (words.length > 1 && this.ui.log.height > maxH) {
        words.pop();
        this.ui.log.setText(`${words.join(' ').replace(/[,;:]$/, '')}…`);
      }
    }
  }

  /**
   * Tell the page where the map sits on screen (css vars --bmap-x/y/w/h on #ui, in css px), so the tutorial
   * hint sits over the map and never over the HUD's turn title and hero (tutorial.css). A short map
   * (under 260 css px, a small phone) is marked data-bmap="short" and the hint keeps to one line there.
   */
  private publishMapRect(): void {
    const ui = document.getElementById('ui');
    const canvas = this.game.canvas;
    if (!ui || !canvas) return;
    const set = (): void => {
      const c = canvas.getBoundingClientRect(), r = ui.getBoundingClientRect();
      const s = c.width / this.L.w;
      const m = this.L.map;
      ui.style.setProperty('--bmap-x', `${Math.round(c.left - r.left + m.x * s)}px`);
      ui.style.setProperty('--bmap-y', `${Math.round(c.top - r.top + m.y * s)}px`);
      ui.style.setProperty('--bmap-w', `${Math.round(m.w * s)}px`);
      ui.style.setProperty('--bmap-h', `${Math.round(m.h * s)}px`);
      ui.dataset.bmap = m.h * s < 260 ? 'short' : '';
    };
    set();
    this.scale.on(Phaser.Scale.Events.RESIZE, set);
    window.addEventListener('resize', set);
    this.onGone(() => {
      this.scale.off(Phaser.Scale.Events.RESIZE, set);
      window.removeEventListener('resize', set);
    });
  }

  /**
   * Run fn once when the scene stops or is removed. The game removes a finished battle (scene.remove), which
   * fires DESTROY and not SHUTDOWN, so both count: the pad, the keys and the resize listener go back either way.
   */
  private onGone(fn: () => void): void {
    let done = false;
    const once = (): void => {
      if (done) return;
      done = true;
      fn();
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, once);
    this.events.once(Phaser.Scenes.Events.DESTROY, once);
  }

  /** Show the first text that fits on one line of its box; cut the last one with "…" when none fits. */
  private oneLine(tx: Phaser.GameObjects.Text, texts: string[]): void {
    const w = tx.style.wordWrapWidth ?? 0;
    const wrap = tx.style.wordWrapWidth;
    tx.setWordWrapWidth(null);
    let text = texts[texts.length - 1];
    for (const c of texts) {
      tx.setText(c);
      if (!w || tx.width <= w) { text = c; break; }
    }
    tx.setText(text);
    while (w && text.length > 1 && tx.width > w) {
      text = text.slice(0, -1);
      tx.setText(`${text.trimEnd()}…`);
    }
    tx.setWordWrapWidth(wrap ?? null);
  }

  /** HUD portrait: the art when there is some, else the unit's figure; an old custom hero gets a disc with initials. */
  private drawPortrait(u: Unit): void {
    const p = { x: this.geo.pX, y: this.geo.pTop, size: this.geo.pSize };
    const cx = p.x + p.size / 2, cy = HUD_Y + p.y + p.size / 2;
    const art = u.art && this.textures.exists(`por-${u.art}`) ? `por-${u.art}` : null;
    const figId = art ? null : this.figureId(u);
    const fig = figId ? figurePortrait(this, figId) : null;
    const disc = !art && !fig && u.side === 'haterades';
    this.portrait.setVisible(!disc);
    if (art) this.portrait.setTexture(art).setDisplaySize(p.size, p.size);
    else if (fig) this.portrait.setTexture(fig.key, fig.frame).setDisplaySize(p.size, p.size);
    else if (!disc) this.portrait.setTexture(`u-${u.side}-${u.race}`).setDisplaySize(p.size, p.size);
    this.portraitDisc.clear();
    this.portraitInitials.setVisible(disc);
    if (disc) {
      const look = this.lookOf(u);
      this.portraitDisc.fillStyle(0xdfe6f2).fillRect(p.x, HUD_Y + p.y, p.size, p.size);
      drawShape(this.portraitDisc, cx, cy, p.size / 2 - 6, look.shape, look.color);
      this.portraitInitials.setText(initials(u.name));
    }
    this.portraitFrame.clear().lineStyle(3, u.side === 'haterades' ? HATERADE_GREEN : 0xc0392b).strokeRect(p.x, HUD_Y + p.y, p.size, p.size);
  }

  /**
   * The figure id for a unit: the hero's own (picked on the new-party page), else the Haterade's or foe's
   * by art slug, id or race. Null for an old custom hero with no figure (they keep their shape token).
   */
  private figureId(u: Unit): string | null {
    const own = this.looks[u.id]?.sprite;
    if (own) return own;
    if (u.side === 'haterades' && this.looks[u.id] && !u.art) return null;
    return unitFigure(u);
  }

  /** A hero's token look: from the party (init data), or a steady colour picked from the unit id. */
  private lookOf(u: Unit): { color: number; shape: string } {
    const l = this.looks[u.id];
    const parsed = l ? Phaser.Display.Color.HexStringToColor(l.color).color : NaN;
    if (l && Number.isFinite(parsed)) return { color: parsed, shape: l.shape };
    let hsh = 0;
    for (const ch of u.id) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
    return { color: HERO_COLORS[hsh % HERO_COLORS.length], shape: 'circle' };
  }

  /** Does the planned action provoke an attack of opportunity? The Confirm button says so too. */
  private planProvokes(u: Unit): boolean {
    const b = this.battle;
    const pl = this.plan;
    if (!pl) return false;
    if ('path' in pl) return pl.provokers.length > 0;
    if (pl.kind === 'attack') {
      if (pl.approach?.provokers.length) return true;
      return u.attacks[pl.weapon].mode !== 'melee' && this.fromSquare(u, pl, () => b.provokersHere(u).length > 0);
    }
    if (pl.kind === 'cast') return !!pl.approach?.provokers.length || (!this.avoid && this.fromSquare(u, pl, () => b.provokersHere(u).length > 0));
    if (pl.kind === 'throw' || pl.kind === 'standUp') return b.provokersHere(u).length > 0;
    return false;
  }

  /** The right-hand panel: what the pending command does, or how to use the current mode. */
  private writePanel(u: Unit | null): void {
    const b = this.battle;
    const V = pointVerb(typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches);
    // A touch screen with the on-screen pad: the panel's words name pad buttons (D-356).
    const pk = padKind();
    const pad = V === 'Tap' && !!pk && pk !== 'desk';
    let title = '';
    const lines: string[] = [];
    const warn: string[] = [];
    const names = (ids: string[]) => ids.map((id) => b.unit(id).short).join(', ');
    const pl = this.plan;
    let duelCard: ReturnType<typeof duel> | null = null;
    let duelLow = false;
    if (!u) {
      const out = b.outcome();
      if (!out) {
        title = 'Enemy turn';
        if (this.busy) lines.push(this.rush ? 'Speeding up…' : `${V} the map${matchMedia('(pointer: fine)').matches ? ' or press Enter' : ' or press A'} to speed up.`);
      }
      else if (this.hooks.end) title = 'Battle over.';
      else {
        title = `${FIGHTS[this.fight].name}: ${out === 'haterades' ? 'the Haterades win' : 'the Haterades fall'}`;
        lines.push(nextFight(this.fight, out) === this.fight ? `${V} Play again for a new seed.` : `Next: ${FIGHTS[nextFight(this.fight, out)].name}. ${V} the button to start it.`);
      }
    } else if (pl?.kind === 'attack') {
      const t = b.unit(pl.target);
      const a = u.attacks[pl.weapon];
      const full = plansFullAttack(b, u, pl, this.fullAttack);
      const power = this.attackPower(u, pl);
      const smite = this.smiting(u, pl);
      const f = this.fromSquare(u, pl, () => b.forecast(u, t, a, full, power, smite));
      duelCard = this.fromSquare(u, pl, () => duel(b, u, t, a, full, power, smite));
      const v = this.cameras.main.worldView;
      duelLow = (t.pos.y + 0.5) * TILE < v.y + v.height / 2;
      title = `${a.name}${full ? ` full attack x${f.attacks}` : ''} → ${t.short}`;
      // The headline keeps the bonuses that help this attack (Bless, flanking, inspire courage), so the Simple view
      // shows them too (D-334).
      const helps = f.mods.slice(1).filter((m) => m.value > 0)
        .map((m) => `${m.label} ${sgn(m.value)}${u.blessed && m.type === 'morale' && m.label !== 'Bless' ? ' (Bless does not add)' : ''}`);
      lines.push(`${f.odds}${f.attacks > 1 ? ' each' : ''} · damage ${f.min}-${f.max}${helps.length ? ` · ${helps.join(', ')}` : ''}`);
      // Bless is a morale bonus: next to a support partner (also morale) only the bigger one counts (SRD stacking, D-204).
      const morale = f.mods.find((m) => m.type === 'morale');
      if (u.blessed && morale && morale.label !== 'Bless') lines.push(`Bless +1 adds nothing on this attack: ${morale.label} ${sgn(morale.value)} is also a morale bonus, and morale bonuses do not stack.`);
      if (pl.approach) {
        const into = a.mode === 'melee' ? 'next to it' : 'into range';
        lines.push(pl.approach.kind === 'step' ? `First a 5-foot step ${into} (never provokes).` : `First move ${pl.approach.feet} ft. ${into}, the nearest square. No full attack after a move.`);
        if (pl.approach.provokers.length) warn.push(`The walk provokes attacks of opportunity: ${names(pl.approach.provokers)}`);
      }
      if (this.powerOn.has(u.id) && b.powerAttackMax(u, a) > 0) {
        lines.push(`Power Attack ${power}: -${power} to hit, +${power * (a.twoHanded ? 2 : 1)} damage. L turns it off.`);
      }
      if (smite) {
        // Smite evil (D-303): say plainly whether it counts against this foe, since a wasted smite is still spent.
        if (isEvil(t)) lines.push(`Smite evil: ${t.short} is evil. ${sgn(u.smite!.cha)} to hit, +${u.smite!.level} damage on the first attack.`);
        else warn.push(`Smite evil: ${t.short} is not evil. The smite is used up and does nothing.`);
      }
      const extra = b.damageExtras(u, t);
      if (extra.length) lines.push(`Damage includes ${extra.map((e) => `${e.label} +${e.value}`).join(', ')}.`);
      lines.push(`d20 ${f.mods.map((m, i) => (i === 0 ? sgn(m.value) : `${sgn(m.value)} ${m.label.toLowerCase()}`)).join(' ')} vs AC ${f.ac}`);
      const acx = f.acMods.slice(1).map((m) => `${sgn(m.value)} ${m.label.toLowerCase()}`);
      if (acx.length) lines.push(`AC ${acx.join(', ')}`);
      if (f.concealment) lines.push(`${f.concealment}% miss chance (undergrowth)`);
      lines.push(immuneToCrits(t) ? `${t.type === 'undead' ? 'Undead' : 'Elemental'}: no crits, no sneak attack` : `Crit ${f.critText}${f.sneak ? ' · sneak attack' : ''}`);
      if (f.provokes.length) warn.push(`Provokes attacks of opportunity: ${names(f.provokes)}`);
    } else if (pl && 'path' in pl) {
      title = pl.kind === 'step' ? '5-foot step' : pl.kind === 'withdraw' ? `Withdraw ${pl.feet} ft.` : pl.kind === 'move' && pl.mid ? `Double move ${pl.feet} ft.` : `Move ${pl.feet} ft.`;
      // Route picking (D-261): say whose route it is and how to change it, first, so the Simple view keeps it.
      const alt = goRoundPlan(b, u, pl);
      if (pl.kind === 'move' && pl.goRound) lines.push(`Going round${pl.provokers.length ? '' : ': no attacks of opportunity'}. Direct${this.padHint('Start')} takes the shortest route.`);
      else if (alt && alt.kind === 'move') {
        const cost = alt.mid && !(pl.kind === 'move' && pl.mid) ? ', a double move (no attack after)' : '';
        lines.push(`Go round${this.padHint('Start')}: ${alt.feet} ft.${cost}, ${alt.provokers.length ? `provokes ${names(alt.provokers)}` : 'no attacks of opportunity'}. Or confirm to take the risk.`);
      } else if (pl.kind === 'move' && !pl.mid) lines.push(pl.route ? 'Your route. Drag from the hero again to change it.' : 'The shortest route. Drag from the hero to pick another.');
      if (pl.kind === 'move' && pl.mid) lines.push('Uses the standard action: no attack after it.');
      if (pl.kind === 'withdraw') lines.push('Whole turn. Leaving the start square provokes nothing.');
      if (pl.kind === 'step') lines.push('Never provokes. Attack or full attack after it.');
      const why = pl.kind === 'move' && pl.feet === 5 && pl.provokers.length ? noStepReason(b, u, pl.to) : '';
      if (why) lines.push(why);
      const f = pl.path.slice(1).map((p) => b.field(p));
      if (f.some((x) => x.fire)) warn.push('Path enters fire: 1d6 fire damage per square');
      if (f.some((x) => x.grease)) warn.push('Grease: Reflex save or fall prone and stop');
      if (pl.provokers.length) warn.push(`Provokes attacks of opportunity: ${names(pl.provokers)}`);
    } else if (pl?.kind === 'cast') {
      const s = SPELLS[pl.spell];
      title = `${s.name} (${s.area})`;
      const hit = pl.area.map((p) => b.seenAt(p)).filter((x): x is Unit => !!x);
      const cure = CURES[pl.spell];
      const target = b.seenAt(pl.at);
      const known = b.spell(u, pl.spell);
      const clNow = known ? casterLevelOf(u.spells, known) : 1;
      const held = isReserve(pl.spell) ? reservePower(u.spells, pl.spell) : null;
      if (pl.spell === 'magicMissile') {
        const n = missileCount(clNow);
        lines.push(`${n} missile${n === 1 ? '' : 's'}, 1d4+1 force each, no attack roll`);
      }
      else if (pl.spell === 'acidArrow' && target) {
        const more = Math.min(6, Math.floor(clNow / 3));
        lines.push(`Ranged touch attack. Hit: 2d4 acid now, then 2d4 at the start of ${target.short}'s next ${more === 1 ? 'turn' : `${more} turns`}.`);
      } else if (pl.spell === 'searingLight' && target) {
        const d = target.type === 'undead' ? `${Math.min(10, clNow)}d6 (undead)` : `${Math.max(1, Math.min(5, Math.floor(clNow / 2)))}d8`;
        lines.push(`Ranged touch attack. Hit: ${d} damage.`);
      } else if (pl.spell === 'fireball' || pl.spell === 'lightningBolt') {
        lines.push(`${Math.min(10, clNow)}d6 ${pl.spell === 'fireball' ? 'fire' : 'electricity'} to each creature in the area, Reflex save (DC ${known?.dc}) for half. Caught: ${hit.length ? [...new Set(hit)].map((x) => x.short).join(', ') : 'nobody yet'}.`);
        if (pl.area.some((p) => b.map.terrain(p).flammable)) warn.push('Undergrowth and wood in the area will catch fire');
      } else if (held && pl.spell === 'touchOfHealing' && target) {
        const gain = Math.max(0, Math.min(held.level, Math.floor(target.maxHp / 2) - target.hp));
        title = `${s.name} → ${target === u ? 'yourself' : target.short}`;
        lines.push(`Heals ${gain} (${held.level} for your level ${held.level} healing spell, not above half hit points). The spell stays ready.`);
      } else if (held && pl.spell === 'acidicSplatter' && target) {
        lines.push(`Ranged touch attack. Hit: ${held.level}d6 acid. Your level ${held.level} acid spell stays ready.`);
      } else if (held && (pl.spell === 'stormBolt' || pl.spell === 'fieryBurst')) {
        const kind = pl.spell === 'stormBolt' ? 'electricity' : 'fire';
        lines.push(`${held.level}d6 ${kind}, Reflex save (DC ${held.dc}) for half. Your level ${held.level} ${kind} spell stays ready. Caught: ${hit.length ? [...new Set(hit)].map((x) => x.short).join(', ') : 'nobody yet'}.`);
      } else if (cure && target) {
        // A cure (D-303): who it heals and by how much, or the touch attack on an undead foe.
        const cl = clNow;
        const dice = `${cure.count}d${cure.sides}+${Math.min(cure.cap, cl)}`;
        title = `${s.name} → ${target === u ? 'yourself' : target.short}`;
        if (target.type === 'undead') lines.push(`Melee touch attack. Hit: ${dice} positive energy damage, Will save (DC ${b.spell(u, pl.spell)?.dc}) for half.`);
        else lines.push(`Heals ${dice}: ${Math.max(0, target.hp)}/${target.maxHp} hp now${target.hp >= target.maxHp ? ', already at full' : ''}.`);
      } else if (pl.spell === 'enlargePerson' && target) {
        // Enlarge Person (D-333).
        const cl = b.spell(u, pl.spell)?.cl ?? 1;
        title = `${s.name} → ${target === u ? 'yourself' : target.short}`;
        lines.push(`Whole turn. Grows Large for ${enlargeRounds(cl)} rounds: 2 x 2 squares (the yellow ones), reach 10 ft.`);
        lines.push('+1 melee damage and bigger weapon dice; -1 AC, -1 on ranged attacks and Reflex saves.');
      } else if (pl.spell === 'bless') lines.push(`Blessed: ${hit.map((x) => x.short).join(', ')}. +1 to hit for the rest of the battle.`);
      else lines.push(`Caught: ${hit.length ? hit.map((x) => x.short).join(', ') : 'nobody yet'}`);
      if (!cure && pl.spell !== 'bless' && pl.spell !== 'enlargePerson' && pl.spell !== 'touchOfHealing' && hit.some((x) => x.side === u.side)) warn.push('Your own allies are in the area');
      if (pl.approach) {
        lines.push(pl.approach.kind === 'step' ? 'First a 5-foot step into range (never provokes).' : `First move ${pl.approach.feet} ft. into range, the nearest square.`);
        if (pl.approach.provokers.length) warn.push(`The walk provokes attacks of opportunity: ${names(pl.approach.provokers)}`);
      }
      const pv = held ? [] : this.fromSquare(u, pl, () => b.provokersHere(u));
      if (held) lines.push('Reserve feat: a standard action that provokes no attacks of opportunity.');
      if (pv.length && this.avoid) {
        const d = b.defensiveCast(u, pl.spell);
        lines.push(`Cast defensively: Concentration ${sgn(d.bonus)}${d.feat ? ' (Combat Casting +4)' : ''} vs DC ${d.dc}, ${d.pct}% to keep the spell`);
        warn.push('A failed check loses the spell. No attacks of opportunity.');
      } else if (pv.length) warn.push(`Casting provokes: ${names(pv)}. A hit forces a Concentration check. Avoid AoO on: cast defensively.`);
    } else if (pl?.kind === 'throw') {
      const t = b.seenAt(pl.at);
      title = `Alchemist's fire at ${t ? t.short : 'the square'}`;
      lines.push('Ranged touch attack. Hit: 1d6 fire now and 1d6 next turn.');
      lines.push('Splash: 1 fire damage to every creature next to it.');
      if (b.map.terrain(pl.at).flammable) warn.push('The square will catch fire');
      const pv = b.provokersHere(u);
      if (pv.length) warn.push(`Throwing provokes: ${names(pv)}`);
    } else if (pl?.kind === 'door') {
      title = b.map.terrain(pl.at).door === 'closed' ? 'Open the door' : 'Close the door';
      lines.push('Move action. Provokes nothing.');
    } else if (pl?.kind === 'open') {
      title = 'Open the chest';
      lines.push('Move action. What it holds goes to the party when the fight is won.');
    } else if (pl?.kind === 'smash') {
      const o = b.map.terrain(pl.at).object!;
      title = `Smash the ${b.map.terrain(pl.at).name.toLowerCase()}`;
      lines.push(`Standard action. AC ${o.ac}, hardness ${o.hardness}, ${b.objectHp.get(key(pl.at)) ?? o.hp}/${o.hp} hp left.`);
    } else if (pl?.kind === 'standUp') {
      title = 'Stand up';
      lines.push('Move action.');
      const pv = b.provokersHere(u);
      if (pv.length) warn.push(`Standing up provokes: ${names(pv)}`);
    } else if (pl?.kind === 'rage') {
      const r = u.rage!;
      title = 'Rage';
      lines.push(`Free action: you can still move and attack. +4 Str and Con (+${2 * r.level} hp), +2 on Will saves, -2 AC, for ${5 + r.conMod} rounds.`);
      lines.push('No spells while raging. After it you are fatigued for the rest of the battle (-1 to hit, -1 AC).');
    } else if (pl?.kind === 'turn') {
      const t = u.turnUndead!;
      title = `Turn undead (${t.uses} left today)`;
      lines.push(`Standard action. Undead in range, nearest first: ${names(pl.targets)}.`);
      lines.push(`Turning check d20 ${sgn(t.cha)}: up to ${t.level - 4}-${t.level + 4} Hit Dice. Total Hit Dice 2d6+${t.level + t.cha}. Turned undead flee for 10 rounds; weak ones (${Math.floor(t.level / 2)} HD or less) are destroyed.`);
    } else if (pl?.kind === 'sing') {
      const m = u.music!;
      title = `Inspire courage (${m.uses} left today)`;
      const heard = b.songTargets(u);
      lines.push(`Standard action. +${m.bonus} morale on attack rolls, weapon damage and saves against fear for: ${heard.map((x) => (x === u ? 'you' : x.short)).join(', ')}.`);
      lines.push('The song goes on each turn at no cost. Allies within 60 ft. at the start of your turn hear it; the bonus lasts 5 rounds after it stops.');
      warn.push('Casting a spell or using a scroll stops the song.');
    } else if (pl?.kind === 'layOnHands') {
      const t = b.seenAt(pl.at)!;
      const pool = u.layOnHands!.uses;
      title = t === u ? 'Lay on hands on yourself' : `Lay on hands on ${t.short}`;
      if (t.type === 'undead' && t.side !== u.side) {
        lines.push(`Standard action. Melee touch attack. Hit: positive energy damage up to ${Math.min(pool, Math.max(1, t.hp))} (the points you spend). A miss spends nothing.`);
      } else lines.push(`Standard action. Heals ${Math.min(pool, t.maxHp - t.hp)}: ${Math.max(0, t.hp)}/${t.maxHp} hp now.`);
      lines.push(`${pool} hp left in your pool today. Provokes no attacks of opportunity.`);
    } else if (pl?.kind === 'breakFree') {
      const m = b.escapeMods(u);
      title = 'Break free of the plants';
      lines.push(`Full round. Strength d20 ${sgn(m.str)} vs DC 20, or Escape Artist d20 ${sgn(m.esc)} vs DC 20: the better one.`);
    } else if (this.mode === 'move' && pad) {
      // The pad leads on a touch screen (D-289, D-356): the panel speaks of its buttons, not of taps.
      title = b.canMove(u) || b.canStep(u) ? 'R picks a foe, A on a white dot moves' : 'R picks a foe, or end the turn';
      if (b.round <= 1) {
        lines.push('R: the next foe in reach, with the forecast. A attacks it.');
        lines.push('L: the next weapon or spell. Cross: move the cursor.');
        lines.push('A on a white dot shows the route; A again moves.');
        lines.push('B: back. B twice: undo your last action.');
        lines.push('Start: your own menu (potions, spells, full attack, End turn).');
        if (b.canStep(u)) lines.push('Cyan edge: a 5-foot step. It never provokes.');
        if (this.doubles.size) lines.push('Pale ring: double move (no attack after it).');
        lines.push('Red flag: leaving that square provokes.');
      }
    } else if (this.mode === 'move') {
      title = b.canMove(u) || b.canStep(u) ? `${V} a white dot to move, or a red foe to attack` : `${V} a red foe to attack, or end the turn`;
      // The map key shows in round 1 only; after that the board speaks for itself and the panel stays quiet (D-256).
      // The Encyclopedia's map colours entry keeps the full key.
      if (b.round <= 1) {
        lines.push('The bar above the buttons shows what a tap on a foe uses. Tap the bar to switch.');
        if (b.canMove(u)) lines.push('Moves take the shortest route. Drag from your hero to draw your own.');
        if (b.canStep(u)) lines.push('Cyan edge: a 5-foot step. It never provokes.');
        if (b.canMove(u) || b.canStep(u)) lines.push('A foe out of reach: you walk up to it, then attack.');
        if (b.canMove(u)) lines.push('White dot: you can walk there and still act.');
        if (this.doubles.size) lines.push('Pale ring: double move (no attack after it).');
        lines.push('Red flag: leaving that square provokes.');
        lines.push(`${V} a door or palisade next to you to open or smash it.`);
        if (V === 'Click') lines.push('Keys: arrows move the cursor, Enter picks, Esc goes back (twice: undo). E next foe, Q or Tab next action, H your menu, B Action book, M map.');
      }
    } else if (this.mode === 'withdraw') {
      title = `${V} a purple square to withdraw (whole turn)`;
    } else if (this.mode === 'spell') {
      const sp = this.currentSpell(u) ?? 'grease';
      title = pad
        ? (sp === 'magicMissile' ? 'R picks a foe for Magic Missile' : `Move the cursor where to ${isReserve(sp) ? 'use' : 'cast'} ${SPELLS[sp].name}, then A`)
        : sp === 'magicMissile' ? `${V} a foe to cast Magic Missile` : `${V} where to ${isReserve(sp) ? 'use' : 'cast'} ${SPELLS[sp].name}`;
      lines.push(`Yellow: in range and sight. A foe next to you counts. ${V} an open square to move first.`);
      if (sp === 'lightningBolt') lines.push('The bolt runs 120 ft. from you through the square you pick, until a wall stops it.');
    } else if (this.mode === 'throw') {
      title = pad ? 'R picks a foe for the flask, or move the cursor, then A' : `${V} a square within 50 ft. for the flask`;
      lines.push(`${V} an open square out of range to move first.`);
    }
    this.fullLines = [...warn, ...lines];
    this.showDuel(duelCard, duelLow);
    // Simple view: the plan's headline numbers only; Expanded shows every modifier (D-257).
    if (pl && !this.expanded) lines.splice(1);
    if (this.note) {
      warn.unshift(this.note);
    }
    if (pl) lines.splice(Math.min(1, lines.length), 0, V === 'Tap' ? 'A or tap again to confirm. B goes back.' : `${V} again or press Confirm.`);
    if ((pl?.kind === 'attack' || pl?.kind === 'cast' || pl?.kind === 'throw') && V === 'Tap') lines.splice(Math.min(1, lines.length), 1, 'A confirms. L turns the weapon or spell, R the foe. B goes back.');
    this.ui.fcTitle.setText(title);
    if (this.details) this.renderDetails(title);
    else if (this.detailEl) this.closeDetails();
    if (this.G?.compact) {
      // The compact panel (D-279): one hint line, or the first warning in its place. The pad's line says what each
      // button does, the forecast card shows the numbers, Details has the full sheet.
      // The full lines stay in the hidden texts, for the Details sheet and the browser tests.
      this.ui.warn.setText(warn.join('\n')).setVisible(false);
      this.ui.fc.setText(lines.join('\n')).setVisible(false);
      this.ui.fcTitle.setColor(warn.length ? C.warn : C.text);
      this.oneLine(this.ui.fcTitle, warn.length ? [warn[0]] : [title]);
      return;
    }
    // Warnings come first, right under the title, so they always show before Confirm. Detail lines
    // follow and are cut from the end when they would run under the buttons.
    const bottom = HUD_Y + this.geo.btnTop - 4;
    this.ui.warn.setY(this.ui.fcTitle.y + this.ui.fcTitle.height + 2).setText(warn.join('\n'));
    this.ui.fc.setY(this.ui.warn.y + (warn.length ? this.ui.warn.height + 2 : 0));
    this.ui.fc.setText(lines.join('\n'));
    while (lines.length && this.ui.fc.y + this.ui.fc.height > bottom) {
      lines.pop();
      this.ui.fc.setText(lines.join('\n'));
    }
  }

  // -------------------------------------------------------------------- input

  private onDown(p: Phaser.Input.Pointer): void {
    const pts = [this.input.pointer1, this.input.pointer2].filter((q) => q.isDown);
    if (pts.length === 2) {
      this.pinch = { dist: Phaser.Math.Distance.Between(pts[0].x, pts[0].y, pts[1].x, pts[1].y), zoom: this.cameras.main.zoom };
      if (this.drag) this.drag.moved = true;
      return;
    }
    if (this.inOverlay(p)) return; // a zoom button, not the map
    if (this.book) {
      this.closeBook();
      return;
    }
    const hero = this.busy ? null : this.hero();
    const t0 = this.tileAt(p);
    if (hero && t0 && samePos(t0, hero.pos) && this.mode !== 'withdraw' && this.battle.canMove(hero)) {
      // A drag that starts on the hero draws its route (D-261); the camera stays put.
      this.routeDrag = true;
      this.trail = [{ ...hero.pos }];
      return;
    }
    if (this.inMap(p)) {
      this.tweens.killTweensOf(this.cameras.main); // the player takes the camera
      this.drag = { x: p.x, y: p.y, sx: this.cameras.main.scrollX, sy: this.cameras.main.scrollY, moved: false };
    }
  }

  /** Over the phone zoom buttons (drawn over the map's bottom-right corner, map at the top left). */
  private inOverlay(p: Phaser.Input.Pointer): boolean {
    const r = this.overRect;
    return !!r && p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.pinch) {
      const pts = [this.input.pointer1, this.input.pointer2];
      if (pts[0].isDown && pts[1].isDown) {
        const d = Phaser.Math.Distance.Between(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
        const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
        this.zoomAt(mx, my, (this.pinch.zoom * d) / this.pinch.dist / this.cameras.main.zoom);
      }
      return;
    }
    if (this.routeDrag && p.isDown) {
      const u = this.hero();
      const t = this.tileAt(p);
      const end = this.trail?.[this.trail.length - 1];
      if (u && t && (!end || !samePos(end, t))) {
        this.trace(u, t);
        this.setCursor(t);
        this.hoverTile(t);
      }
      return;
    }
    if (this.drag && p.isDown) {
      const dx = p.x - this.drag.x, dy = p.y - this.drag.y;
      if (!this.drag.moved && Math.hypot(dx, dy) > 10) this.drag.moved = true;
      if (this.drag.moved) {
        const cam = this.cameras.main;
        cam.scrollX = this.drag.sx - dx / cam.zoom;
        cam.scrollY = this.drag.sy - dy / cam.zoom;
        this.clampScroll();
      }
      return;
    }
    this.hover(p);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (this.routeDrag) {
      this.routeDrag = false;
      const end = this.trail && this.trail.length > 1 ? this.trail[this.trail.length - 1] : null;
      // The finger lifts at the end of a drawn route: preview the move along it (a tap there, or A, confirms).
      if (end) {
        this.tapTile(end);
        return;
      }
    }
    const wasDrag = this.drag?.moved || !!this.pinch;
    if (!this.input.pointer1.isDown && !this.input.pointer2.isDown) {
      this.pinch = null;
      this.drag = null;
    }
    if (wasDrag || this.inOverlay(p)) return;
    this.hover(p);
    this.onTap(p);
  }

  private tileAt(p: Phaser.Input.Pointer): Pos | null {
    if (!this.inMap(p)) return null;
    const w = this.gameToWorld(p.x, p.y);
    const t = { x: Math.floor(w.x / TILE), y: Math.floor(w.y / TILE) };
    return this.battle.map.inBounds(t) ? t : null;
  }

  private hover(p: Phaser.Input.Pointer): void {
    const t = this.tileAt(p);
    if (!t) return;
    // The cursor follows a mouse; a finger has no hover, so on touch it moves with taps only.
    if (!p.wasTouch) this.setCursor(t);
    this.hoverTile(t);
  }

  /** The terrain line for a square (under the mouse or the keyboard cursor). */
  private hoverTile(t: Pos): void {
    const b = this.battle;
    const ter = b.map.terrain(t);
    const bits = [ter.name];
    if (!ter.passable) bits.push('impassable');
    else if (ter.cost > 1) bits.push(`costs ${ter.cost} squares`);
    if (ter.concealment) bits.push(`${ter.concealment}% concealment`);
    if (ter.high) bits.push('+1 melee from higher ground');
    const f = b.field(t);
    if (f.grease) bits.push('grease');
    if (f.entangle) bits.push('grasping plants');
    if (f.fire) bits.push(`fire (${f.fire.rounds} rd)`);
    const hero = this.hero();
    const thr = hero ? b.threatened(hero.side).get(key(t)) : undefined;
    if (thr) bits.push(`threatened by ${thr.map((id) => b.unit(id).short).join(', ')}`);
    const text = bits.join(', ');
    if (text !== this.hoverText) {
      this.hoverText = text;
      this.showTerrain();
    }
    this.showInfo(t, bits);
    this.showReach(t);
  }

  /**
   * The cursor on a foe shows where it can strike next turn, faintly, as Lex Talionis shows a hovered enemy's range
   * (D-276). The pink Danger area from the menu stays the strong version.
   */
  private showReach(t: Pos | null): void {
    const b = this.battle;
    const f = t ? b.seenAt(t) : undefined;
    const hero = this.hero();
    const id = f && hero && !f.down && f.side !== hero.side && this.dangerOf !== f.id && this.dangerOf !== '*' && !this.dangerEverywhere(f) ? f.id : null;
    if (id === this.reachOf) return;
    this.reachOf = id;
    const g = this.reachGfx;
    g.clear();
    if (!id || !f) return;
    for (const k of b.dangerFrom(f)) {
      const [x, y] = k.split(',').map(Number);
      g.lineStyle(2, 0xf472b6, 0.75).strokeRect(x * TILE + 5, y * TILE + 5, TILE - 10, TILE - 10);
    }
  }

  /**
   * The info boxes over the map, as in the Lex Talionis build of Eldoria (app/engine/ui_view.py, D-275): the unit on
   * the cursor's square (name, class and level, HP bar, AC, weapon) in a top corner, and the square itself (terrain,
   * move cost, concealment, who threatens it) in the other. Both go to the bottom when the cursor is in the top half,
   * so they never cover the square being looked at.
   */
  private showInfo(t: Pos | null, bits: string[] = []): void {
    const ui = document.getElementById('ui');
    if (!ui || !ui.querySelector('.gba-pad')) return; // the plain prototype keeps its canvas HUD only
    if (!this.infoEls.length) {
      this.infoEls = [h('div.b-info.b-uinfo', { 'data-testid': 'unit-info', 'aria-live': 'polite' }), h('div.b-info.b-tinfo', { 'data-testid': 'square-info' })];
      ui.append(...this.infoEls);
    }
    const [ub, tb] = this.infoEls;
    const b = this.battle;
    if (!t || b.outcome()) {
      ub.hidden = tb.hidden = true;
      return;
    }
    const cam = this.cameras.main;
    const v = cam.worldView;
    const top = (t.y + 0.5) * TILE < v.y + v.height / 2;
    ub.classList.toggle('low', top);
    tb.classList.toggle('low', top);
    const u = b.seenAt(t);
    if (u) {
      const frac = Math.max(0, u.hp) / u.maxHp;
      const a = u.attacks[u.side === 'haterades' ? (this.weapon.get(u.id) ?? 0) : 0];
      const parts = a ? actParts(u, { kind: 'weapon', index: u.attacks.indexOf(a), power: false }) : null;
      ub.className = `b-info b-uinfo ${u.side === 'haterades' ? 'ally' : 'foe'}${top ? ' low' : ''}`;
      ub.replaceChildren(
        h('div.b-info-name', {}, u.name),
        h('div.b-info-sub', {}, u.label),
        h('div.b-info-hp', {}, h('span', {}, `HP ${Math.max(0, u.hp)}/${u.maxHp}`), h('i.b-info-bar', {}, h('b', { style: `width:${Math.round(frac * 100)}%;background:${frac > 0.5 ? '#63d471' : frac > 0.25 ? '#f4d35e' : '#e5533d'}` }))),
        h('div.b-info-row', {}, `AC ${u.ac} · Speed ${u.speedFt} ft.`),
        ...(parts ? [h('div.b-info-row', {}, `${parts.icon} ${a.name} ${parts.effect}`)] : []),
      );
      ub.hidden = false;
    } else ub.hidden = true;
    const [name, ...rest] = bits;
    tb.replaceChildren(h('div.b-info-name', {}, name ?? ''), ...rest.map((x) => h('div.b-info-row', {}, x)));
    tb.hidden = !name;
  }

  private speedLabel(): string {
    return `Speed: ${SPEED_NAME[this.hooks.speed?.() ?? 'normal']}`;
  }

  /** The Speed shortcut: Normal, Fast, Instant, round again (D-277). */
  private cycleSpeed(): void {
    if (!this.hooks.setSpeed) return;
    this.hooks.setSpeed(nextSpeed(this.hooks.speed?.() ?? 'normal'));
    setPadShortcutLabel('speed', this.speedLabel());
    this.refreshHud();
  }

  /** The window layer of the game's menus, which the pad's cross, A and B already work in. */
  private host() {
    return { root: document.getElementById('ui') ?? document.body };
  }

  /** Units (D-277), as Lex Talionis's unit menu: everyone in the fight; pick one to put the cursor on it. */
  private openUnits(): void {
    const { body, close } = openWindow(this.host(), { title: 'Units', id: 'battle-units' });
    const bar = (hp: number, max: number) => {
      const f = max ? Math.max(0, hp) / max : 0;
      return h('i.b-info-bar', {}, h('b', { style: `width:${Math.round(f * 100)}%;background:${f > 0.5 ? '#63d471' : f > 0.25 ? '#f4d35e' : '#e5533d'}` }));
    };
    const rows = unitRows(this.battle);
    for (const side of ['ally', 'foe'] as const) {
      const list = rows.filter((r) => r.side === side);
      if (!list.length) continue;
      body.append(h('h3', {}, side === 'ally' ? this.sideName : 'Foes'));
      for (const r of list) {
        body.append(h(`button.b-unit-row.${side}${r.now ? '.now' : ''}${r.state === 'Down' ? '.down' : ''}`, {
          'data-testid': `battle-unit-${r.id}`,
          onclick: () => {
            close();
            const u = this.battle.unit(r.id);
            this.setCursor(u.pos);
            this.hoverTile(u.pos);
            this.keepInView(u.pos);
          },
        },
        h('span.b-unit-name', {}, h('b', {}, r.name), r.now ? h('span.b-unit-now', {}, 'Now') : '', h('span.dim', {}, r.label)),
        h('span.b-unit-hp', {}, `HP ${r.hp}/${r.maxHp}`, bar(r.hp, r.maxHp)),
        h('span.b-unit-more', {}, `AC ${r.ac}${r.weapon ? ` · ${r.weapon}` : ''}${r.state ? ` · ${r.state}` : ''}`)));
      }
    }
  }

  /** Status (D-277), as Lex Talionis's objective screen: the round, how to win and lose, who stands, who acts next. */
  private openStatus(): void {
    const { body } = openWindow(this.host(), { title: 'Status', id: 'battle-status' });
    body.append(h('dl.b-status', {}, ...statusLines(this.battle, this.title).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])));
  }

  /** Options (D-277): battle speed, Simple or Expanded fight panel, and Avoid attacks of opportunity. */
  private openOptions(): void {
    const { body } = openWindow(this.host(), { title: 'Options', id: 'battle-options' });
    const render = (): void => {
      const cur = this.hooks.speed?.() ?? 'normal';
      const seg = (label: string, items: Array<[string, string, boolean, () => void]>) =>
        h('div.b-opt', {}, h('div.b-opt-label', {}, label), h('div.b-opt-seg', {}, ...items.map(([id, text, on, go]) =>
          h(`button${on ? '.on' : ''}`, { 'data-testid': `battle-opt-${id}`, 'aria-pressed': String(on), onclick: () => { go(); render(); } }, text))));
      body.replaceChildren(
        ...(this.hooks.setSpeed ? [seg('Battle speed', SPEEDS.map((sp) => [`speed-${sp}`, SPEED_NAME[sp], sp === cur, () => {
          this.hooks.setSpeed?.(sp);
          setPadShortcutLabel('speed', this.speedLabel());
        }] as [string, string, boolean, () => void]))] : []),
        seg('Fight panel', [
          ['view-simple', 'Simple', !this.expanded, () => { if (this.expanded) this.commands.view?.(); }],
          ['view-expanded', 'Expanded', this.expanded, () => { if (!this.expanded) this.commands.view?.(); }],
        ]),
        seg('Attacks of opportunity', [
          ['avoid-off', 'Direct route', !this.avoid, () => { if (this.avoid) this.commands.avoid?.(); }],
          ['avoid-on', 'Avoid them', this.avoid, () => { if (!this.avoid) this.commands.avoid?.(); }],
        ]),
      );
    };
    render();
  }

  /**
   * Equip (D-277): the hero's weapons with their numbers, as on the party screen's equip figure. Picking one makes it
   * the action on the bar. Armour stays as it is in a fight (putting it on takes minutes).
   */
  private openEquip(u: Unit): void {
    const { body, close } = openWindow(this.host(), { title: `Equip ${u.short}`, id: 'battle-equip' });
    const cur = this.currentAct(u);
    body.append(h('p.b-equip-ac', {}, `AC ${u.ac} · Speed ${u.speedFt} ft. Armour and shield stay as they are in a fight.`));
    for (const r of equipRows(u)) {
      const on = cur?.kind === 'weapon' && cur.index === r.index;
      body.append(h(`button.b-equip-row${on ? '.on' : ''}`, {
        'data-testid': `battle-equip-${r.index}`,
        onclick: () => {
          close();
          this.applyAct(u, { kind: 'weapon', index: r.index, power: false });
          this.drawOverlay();
          this.refreshHud();
        },
      }, h('span.b-equip-icon', {}, r.icon), h('span', {}, h('b', {}, r.name), h('span.dim', {}, r.text)), on ? h('span.b-equip-now', {}, 'In hand') : ''));
    }
  }

  /** The roll line (D-277): the die, the bonus, the total against AC and what came of it, over the top of the map. */
  private showRoll(text: string, hit: boolean): void {
    const ui = document.getElementById('ui');
    if (!ui) return;
    if (!this.rollEl) {
      this.rollEl = h('div.b-roll', { 'data-testid': 'roll-line', role: 'status' });
      ui.append(this.rollEl);
    }
    this.rollEl.textContent = text;
    this.rollEl.classList.toggle('hit', hit);
    this.rollEl.hidden = false;
    clearTimeout(this.rollTimer);
    this.rollTimer = window.setTimeout(() => { if (this.rollEl) this.rollEl.hidden = true; }, Math.max(1400, this.ms(2200)));
  }

  /**
   * The two-sided forecast card over the map (D-276): the hero's attack and the foe's best reply next turn, as in
   * Fire Emblem. While it shows, the unit and square boxes step aside.
   */
  private showDuel(d: ReturnType<typeof duel> | null, low = false): void {
    const ui = document.getElementById('ui');
    if (!ui || !ui.querySelector('.gba-pad')) return;
    if (!d) {
      this.duelEl?.remove();
      this.duelEl = null;
      this.infoEls.forEach((el) => el.classList.remove('away'));
      this.placeRing();
      return;
    }
    const col = (s: Side | null, cls: string, label: string) => {
      if (!s) return h(`div.b-duel-side.${cls}`, {}, h('div.b-duel-name', {}, label), h('div.b-duel-row', {}, 'No reply'));
      const frac = s.maxHp ? s.hp / s.maxHp : 0;
      return h(`div.b-duel-side.${cls}`, {},
        h('div.b-duel-name', {}, s.name, s.times > 1 ? h('span.b-duel-x', {}, `×${s.times}`) : ''),
        h('div.b-duel-wpn', {}, s.weapon),
        h('div.b-duel-hp', {}, h('span', {}, `HP ${s.hp}`), h('i.b-info-bar', {}, h('b', { style: `width:${Math.round(frac * 100)}%;background:${frac > 0.5 ? '#63d471' : frac > 0.25 ? '#f4d35e' : '#e5533d'}` }))),
        h('div.b-duel-grid', {},
          h('span', {}, 'Dmg'), h('b', {}, s.dmg),
          h('span', {}, 'Hit'), h('b', {}, `${s.hit}%`),
          h('span', {}, 'Crit'), h('b', {}, `${s.crit}%`)),
      );
    };
    const el = this.duelEl ?? h('div.b-duel', { 'data-testid': 'duel-card' });
    const left = d.hero.after[0] === d.hero.after[1] ? `${d.hero.after[0]}` : `${d.hero.after[0]}-${d.hero.after[1]}`;
    el.replaceChildren(
      col(d.hero, 'mine', d.hero.name),
      h('div.b-duel-mid', {}, h('div', {}, 'VS'), h('div.b-duel-left', {}, `All hit: ${left} HP left`)),
      col(d.foe, 'theirs', 'Foe'),
      h('div.b-duel-foot', {}, d.foe ? 'Right: its best attack on you next turn.' : ''),
    );
    el.classList.toggle('low', low);
    if (!this.duelEl) {
      this.duelEl = el;
      ui.append(el);
    }
    this.infoEls.forEach((x) => x.classList.add('away'));
    this.placeRing();
  }

  /** The context line over the pad deck (D-275, D-356): what A, B, L and R do right now, in three parts at most. */
  private writePadHint(hero: Unit | null, cur: Act | null): void {
    if (!hero) {
      setPadHint(this.battle.outcome() ? null : [['Enemy turn', ''], ['A', 'Faster']]);
      return;
    }
    setPadShortcutLabel('aux', this.auxLabel(hero));
    const pl = this.plan;
    const verb = !pl ? (this.mode === 'withdraw' ? 'Pick purple' : 'Act')
      : 'path' in pl ? (pl.kind === 'withdraw' ? 'Withdraw' : 'Move')
      : pl.kind === 'attack' ? 'Attack' : pl.kind === 'cast' ? 'Cast' : pl.kind === 'throw' ? 'Throw' : 'Confirm';
    const pool = this.targetPool(hero);
    const at = this.cursorAt;
    const place = at ? targetOrder(hero.pos, pool.map((f) => f.pos)).findIndex((p) => samePos(p, at)) + 1 : 0;
    setPadHint(padHintParts({
      menu: !!this.menu, preview: !!pl, armed: !!this.undoArmedAt,
      a: pl && this.planProvokes(hero) ? `${verb}!` : verb, foes: pool.length, place,
    }));
  }

  private samePlan(a: Plan, b: Plan): boolean {
    // A second tap on the end of a Go round preview confirms it (D-264), not the direct route there.
    if (a.kind === 'move' && b.kind === 'move' && b.goRound && samePos(a.to, b.to)) return true;
    return JSON.stringify(a) === JSON.stringify(b);
  }

  private onTap(p: Phaser.Input.Pointer): void {
    const t = this.tileAt(p);
    if (t) this.tapTile(t, p);
  }

  /** Settings > Confirm moves changed during the fight (D-319): the next tap uses the new value. */
  setConfirmMoves(on: boolean): void {
    this.confirmMoves = on;
  }

  /** A tap, a click or Enter on a square: preview what it would do, or confirm the same preview. */
  private tapTile(t: Pos, p?: Phaser.Input.Pointer): void {
    const u = this.hero();
    if (!u) return;
    this.closeMenu();
    this.closeDetails();
    this.menuFrom = null;
    this.setCursor(t);
    const next = this.planFor(u, t) ?? (p ? this.nearbyPlan(u, p) : null);
    this.note = '';
    if (next && this.plan && this.samePlan(next, this.plan)) {
      this.confirm();
      return;
    }
    this.plan = next;
    this.syncPlanWeapon(u);
    // Confirm moves off (D-319): a tap moves at once when the move provokes nothing.
    if (next && p && skipsPreview(next, this.confirmMoves)) {
      this.trail = null;
      this.confirm();
      return;
    }
    // A tap away from the drawn route: further d-pad steps go on from the route the game picked to that square.
    const end = this.trail?.[this.trail.length - 1];
    if (!end || !samePos(end, t)) this.trail = next && 'path' in next && next.kind !== 'withdraw' ? next.path.map((q) => ({ ...q })) : null;
    if (next) {
      this.clearFloaters();
      this.emit('battle:previewed');
      if ('provokers' in next && next.provokers.length) this.emit('battle:aoo-warned');
    }
    const there = next ? null : this.battle.seenAt(t);
    const foe = there && there.side !== u.side && !there.down ? there : null;
    // A tap on a foe out of reach shades where it can strike next turn; a second tap, or a tap elsewhere, clears it.
    this.dangerOf = foe && this.dangerOf !== foe.id ? foe.id : null;
    if (foe) {
      this.note = noAttackReason(this.battle, u, foe, this.tapOptions(u));
      if (this.dangerOf) {
        this.note += this.dangerEverywhere(foe)
          ? ` ${foe.short} can strike almost anywhere on this field next turn, so no square is safe from it.`
          : ` Pink squares: where ${foe.short} can strike next turn.`;
      }
    }
    this.drawOverlay();
    this.refreshHud();
  }

  /**
   * Bigger tap targets: a tap that misses every option, on an empty square, picks the move square
   * whose center is nearest the finger, if one is within three quarters of a square.
   */
  private nearbyPlan(u: Unit, p: Phaser.Input.Pointer): Plan | null {
    const w = this.gameToWorld(p.x, p.y);
    const t = { x: Math.floor(w.x / TILE), y: Math.floor(w.y / TILE) };
    if (this.battle.seenAt(t) || (this.mode !== 'move' && this.mode !== 'withdraw')) return null;
    let best: { plan: Plan; d: number } | null = null;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const q = { x: t.x + dx, y: t.y + dy };
        if ((!dx && !dy) || !this.battle.map.inBounds(q) || this.battle.seenAt(q)) continue;
        const d = Math.hypot(w.x - (q.x + 0.5) * TILE, w.y - (q.y + 0.5) * TILE);
        if (d > TILE * 0.75 || (best && d >= best.d)) continue;
        const plan = this.planFor(u, q);
        if (plan && 'path' in plan) best = { plan, d };
      }
    }
    return best?.plan ?? null;
  }

  /** What a tap on square t would do in the current mode (tapPlan.ts). */
  private planFor(u: Unit, t: Pos): Plan | null {
    return planTap(this.battle, u, t, this.tapOptions(u));
  }

  private tapOptions(u: Unit) {
    return {
      mode: this.mode, weapon: this.weapon.get(u.id) ?? 0, avoid: this.avoid, spell: this.currentSpell(u),
      moves: this.moves, doubles: this.doubles, steps: this.steps, withdraws: this.withdraws, trail: this.trail,
      ring: this.ringFor(u),
    };
  }

  /** Pick a mode; picking the mode already on goes back to moving and attacking. */
  private setMode(m: Mode): void {
    this.mode = this.mode === m ? 'move' : m;
    this.plan = null;
    this.note = '';
    this.drawOverlay();
    this.refreshHud();
  }

  private selectedAttack(u: Unit): Attack {
    return u.attacks[this.weapon.get(u.id) ?? 0];
  }

  private currentSpell(u: Unit): SpellId | undefined {
    const ready = (u.spells ?? []).filter((s) => s.uses > 0);
    if (!ready.length) return undefined;
    return ready[(this.spellPick.get(u.id) ?? 0) % ready.length].id;
  }

  /**
   * Power Attack points for a planned attack (D-274): the full amount the feat allows when the hero picked Power Attack,
   * else 0. It used to take only the best trade against the foe, often none, so the pick seemed to do nothing.
   */
  private plannedPower(u: Unit, _t: Unit, a: Attack, _full: boolean): number {
    return this.powerOn.has(u.id) ? this.battle.powerAttackMax(u, a) : 0;
  }

  /** Optional: plan routes that dodge attacks of opportunity where a route exists. Off: the shortest route, with a warning. */
  private toggleAvoid(): void {
    this.avoid = !this.avoid;
    // Keep the planned target and plan the route again with the new setting.
    const pl = this.plan;
    const u = this.hero();
    this.refreshOptions();
    if (pl && u && 'path' in pl) this.plan = this.planFor(u, pl.to);
    if (pl && u && pl.kind === 'attack') this.plan = this.planFor(u, this.battle.unit(pl.target).pos);
    this.drawOverlay();
    this.refreshHud();
  }

  private toggleFull(): void {
    this.fullAttack = !this.fullAttack;
    this.refreshHud();
  }

  private riseOrBreak(): void {
    const u = this.battle.current();
    this.plan = u.stuck ? { kind: 'breakFree' } : { kind: 'standUp' };
    this.drawOverlay();
    this.refreshHud();
  }

  private confirm(): void {
    const pl = this.plan;
    const u = this.hero();
    if (!pl || !u) return;
    this.closeMenu();
    this.closeDetails();
    this.menuFrom = null;
    if (pl.kind === 'cast') {
      this.lastAct.set(u.id, 'spell');
      this.setPrefs(u, noteCast(this.prefsOf(u), pl.spell));
    } else if (pl.kind === 'attack') this.lastAct.set(u.id, 'weapon');
    // A used ability leaves the hand (D-359): the weapon or spell under it is back on the bar.
    this.abilityOn.delete(u.id);
    this.plan = null;
    this.note = '';
    const power = pl.kind === 'attack' ? this.attackPower(u, pl) : 0;
    const smite = pl.kind === 'attack' && this.smiting(u, pl);
    // One smite a use: the bar goes back to the plain weapon after it (D-303).
    if (smite) this.smiteOn.delete(u.id);
    const cmds = planCommands(this.battle, u, pl, { avoid: this.avoid, full: this.fullAttack, power, smite });
    this.emit(pl.kind === 'attack' ? 'battle:attacked' : 'path' in pl ? 'battle:moved' : `battle:${pl.kind}`);
    void this.run(cmds, 'path' in pl || ((pl.kind === 'attack' || pl.kind === 'cast') && !!pl.approach));
  }

  /** Does this attack plan smite evil? Smite is on the bar and the planned weapon can smite (D-303). */
  private smiting(u: Unit, pl: Extract<Plan, { kind: 'attack' }>): boolean {
    return this.smiteOn.has(u.id) && this.battle.canSmite(u, u.attacks[pl.weapon]);
  }

  /** Power Attack points for an attack plan, worked out from the square the hero attacks from. */
  private attackPower(u: Unit, pl: Extract<Plan, { kind: 'attack' }>): number {
    return this.fromSquare(u, pl, () => this.plannedPower(u, this.battle.unit(pl.target), u.attacks[pl.weapon], plansFullAttack(this.battle, u, pl, this.fullAttack)));
  }

  /** Run f with the hero standing where the plan attacks from (after its approach), then put the hero back. */
  private fromSquare<T>(u: Unit, pl: Extract<Plan, { kind: 'attack' | 'cast' }>, f: () => T): T {
    const home = u.pos;
    if (pl.approach) u.pos = pl.approach.to;
    try {
      return f();
    } finally {
      u.pos = home;
    }
  }

  private async run(cmds: Command[], moved = false): Promise<void> {
    const u = this.battle.current();
    for (const c of cmds) {
      if (u.down || u.paralyzedRounds > 0 || this.battle.outcome()) break;
      if (c.t === 'move' && !this.battle.moveOptions(u, this.avoid).has(key(c.to))) break; // the first move stopped short
      if (c.t === 'attack' && !this.battle.canAttack(u, this.battle.unit(c.target), u.attacks[c.weapon])) {
        this.note = `${u.short} stopped short of ${this.battle.unit(c.target).short}.`;
        break;
      }
      try {
        this.battle.exec(c);
      } catch (err) {
        this.note = (err as Error).message;
        break;
      }
    }
    // A walk keeps a picked spell or flask while the standard action is left: move, then cast (D-257).
    const walkOnly = cmds.every((c) => c.t === 'move' || c.t === 'step');
    if (this.mode === 'withdraw' || (this.mode !== 'move' && !(walkOnly && this.battle.canStandard(u)))) this.mode = 'move';
    await this.afterAction(moved);
  }

  private undo(): void {
    if (!this.battle.canUndo()) return;
    this.closeMenu();
    this.closeDetails();
    this.menuFrom = null;
    this.plan = null;
    this.note = '';
    this.queue = [];
    this.attach(this.battle.undo());
    this.bobbing = null;
    this.syncAll();
    this.refreshOptions();
    const u = this.hero();
    if (u) {
      this.setCursor(u.pos, true);
      this.setBob(u.id);
    }
    this.drawOverlay();
    this.refreshHud();
  }

  /** Draw one map square: a Muse tile with its edge, or the code-drawn texture. */
  private paintTile(p: Pos): void {
    const map = this.battle.map;
    const id = map.terrainId(p);
    const at = (x: number, y: number): string | null => (map.inBounds({ x, y }) ? map.terrainId({ x, y }) : null);
    const slot = this.painter.paint(this.tiles.get(key(p)) ?? null, id, p.x, p.y, at, p.x * TILE + TILE / 2, p.y * TILE + TILE / 2, `t-${id}`);
    this.tiles.set(key(p), slot);
    // Over a painting, a square whose terrain differs from the painted layout shows its tile on top.
    if (this.paintedAt) {
      const ch = this.paintedAt(p.x, p.y);
      const depth = ch !== null && LEGEND[ch] === id ? 0 : CHANGED_TILE_DEPTH;
      slot.base.setDepth(depth);
      slot.edge?.setDepth(depth);
    }
  }

  /** Put every tile, token and field back in line with the battle (after undo). */
  private syncAll(): void {
    const b = this.battle;
    for (const p of b.map.squares()) this.paintTile(p);
    for (const u of b.units) {
      const t = this.tokens.get(u.id)!;
      this.tweens.killTweensOf(t.c);
      t.c.setPosition(...this.spaceCenter(u)).setAlpha(u.down || u.dormant ? 0 : 1).setScale(spaceOf(u)).setDepth(this.tokenDepth(u)).setAngle(0);
      this.tweens.killTweensOf(t.body);
      t.body.y = t.by;
      for (const i of t.imgs) i.clearTint();
      t.hp.setVisible(true);
      this.drawHp(u);
      // A fallen foe that still carries loot lies on its square (D-354).
      if (u.down && this.battle.carries(u)) this.layFallen(t, false);
    }
    this.drawFields();
    this.drawLoot();
  }

  private endPlayerTurn(): void {
    this.closeMenu();
    this.closeDetails();
    this.menuFrom = null;
    const out = this.battle.outcome();
    if (out) {
      if (this.hooks.end) return; // the game takes over after a battle
      // The plain prototype: after a battle the same button starts the next fight, or the same fight with a new seed.
      const fight = nextFight(this.fight, out);
      this.scene.restart({ ...this.restartData(this.L), battle: newBattle(this.battle.seed + 1, fight), fight, camera: undefined });
      return;
    }
    this.plan = null;
    this.note = '';
    this.mode = 'move';
    this.battle.exec({ t: 'end' });
    this.emit('battle:turn-ended');
    void this.runUntilPlayer();
  }

  private autoTurn(): void {
    this.plan = null;
    this.mode = 'move';
    takeAiTurn(this.battle);
    void this.runUntilPlayer();
  }

  private refreshOptions(): void {
    const b = this.battle;
    const u = this.hero() ?? (b.outcome() ? null : b.current());
    if (!u || b.outcome()) {
      this.moves = new Map();
      this.doubles = new Map();
      this.steps = [];
      this.withdraws = new Map();
      return;
    }
    if (!this.trail || !samePos(this.trail[0], u.pos)) this.trail = null;
    this.moves = b.moveOptions(u, this.avoid);
    this.doubles = b.doubleMoveOptions(u, this.avoid);
    this.steps = b.stepOptions(u);
    this.withdraws = b.withdrawOptions(u, this.avoid);
  }

  private async afterAction(moved = false): Promise<void> {
    this.busy = true;
    this.setBob(null);
    this.setCursor(null);
    this.drawOverlay();
    this.refreshHud();
    await this.play();
    this.busy = false;
    const b = this.battle;
    const u = b.current();
    const spent = !b.canMove(u) && !b.canStep(u) && !b.canStandard(u) && !(u.prone || u.stuck);
    if (!b.outcome() && (u.down || u.paralyzedRounds > 0 || spent)) {
      await this.wait(450);
      b.exec({ t: 'end' });
      await this.runUntilPlayer();
      return;
    }
    if (moved && !b.outcome()) this.frameTurn(u, false);
    this.refreshOptions();
    if (!b.outcome()) {
      // D-356: after a move with the attack still left, the cursor goes to the nearest foe in reach, as at the turn's
      // start, so A, A attacks; else to the hero.
      const t = moved && b.canStandard(u) ? this.openingCursor(u) : u.pos;
      this.setCursor(t, true);
      if (!samePos(t, u.pos)) {
        this.hoverTile(t);
        this.keepInView(t, undefined, u.pos);
      }
      this.setBob(u.id);
    }
    this.drawOverlay();
    this.refreshHud();
  }

  /** Run enemy and paralyzed turns until a Haterade can act. */
  private async runUntilPlayer(): Promise<void> {
    this.closeMini();
    this.busy = true;
    this.setBob(null);
    this.setCursor(null);
    this.drawOverlay();
    await this.play();
    while (!this.battle.outcome()) {
      const u = this.battle.current();
      await this.maybeRoundBanner();
      if (u.side === 'haterades' && u.paralyzedRounds === 0 && !u.down) break;
      this.refreshHud();
      // The camera glides to a foe that acts out of sight (a zoomed phone map), so its move is seen.
      this.showUnit(u);
      await this.wait(300);
      takeAiTurn(this.battle);
      await this.play();
    }
    this.busy = false;
    this.rush = false;
    this.mode = 'move';
    this.fullAttack = true;
    // A hero who cast last turn starts with the spell on the action bar again, while a use is left (D-257).
    const next = this.battle.outcome() ? null : this.battle.current();
    if (next) this.abilityOn.delete(next.id);
    if (next && this.lastAct.get(next.id) === 'spell' && this.currentSpell(next)) this.mode = 'spell';
    else if (next && next.side === 'haterades' && !this.lastAct.has(next.id)) {
      // D-356: a sorcerer or wizard who has not acted yet starts on its first starred damage spell, not its dagger.
      const sp = openingSpell(next.label, this.ringFor(next), (id) => SPELL_INFO[id]?.role === 'dmg', (id) => !!this.battle.spell(next, id));
      if (sp) this.applyAct(next, { kind: 'spell', id: sp });
    }
    this.refreshOptions();
    if (!this.battle.outcome()) {
      const u = this.battle.current();
      const to = this.frameTurn(u);
      // D-284: the turn starts with the cursor on the nearest foe the hero can attack this turn (after a move if need
      // be), so A, A, A attacks it; with none in reach it starts on the hero, who bobs either way.
      const t = this.openingCursor(u);
      this.setCursor(t, true);
      if (!samePos(t, u.pos)) {
        this.hoverTile(t);
        // The pan to the target starts where the turn's frame ends, and the hero stays in view (D-330).
        this.keepInView(t, to, u.pos);
      }
      this.setBob(u.id);
    }
    this.drawOverlay();
    this.refreshHud();
  }

  /** A "Round N" band across the map when a new round starts (not at Instant speed). */
  private async maybeRoundBanner(): Promise<void> {
    const b = this.battle;
    if (!roundBanner(b.round, this.bannerRound, this.hooks.speed?.() ?? 'normal')) {
      this.bannerRound = Math.max(this.bannerRound, b.round);
      return;
    }
    this.bannerRound = b.round;
    this.banner(`Round ${b.round}`, b.round === 1 ? 'The battle begins' : '', 'round');
    await this.wait(650);
  }

  /**
   * A band across the map (D-254): HTML over the canvas, so it is sharp and needs no camera. It plays its
   * own CSS animation and removes itself; it never takes a tap.
   */
  private banner(text: string, sub: string, tone: 'round' | 'win' | 'lose'): void {
    const ui = document.getElementById('ui');
    if (!ui || (this.hooks.speed?.() ?? 'normal') === 'instant') return;
    ui.querySelector(':scope > .b-banner')?.remove();
    const el = document.createElement('div');
    el.className = `b-banner ${tone}`;
    el.setAttribute('aria-hidden', 'true');
    const dur = tone === 'round' ? this.ms(1100) : 1500;
    el.style.setProperty('--dur', `${dur}ms`);
    const t = document.createElement('div');
    t.className = 'b-banner-text';
    t.textContent = text;
    el.append(t);
    if (sub) {
      const s2 = document.createElement('div');
      s2.className = 'b-banner-sub';
      s2.textContent = sub;
      el.append(s2);
    }
    ui.append(el);
    window.setTimeout(() => el.remove(), dur + 50);
  }

  /** Glide the camera to a unit that is out of view (only when the map is zoomed in). */
  private showUnit(u: Unit): void {
    const cam = this.cameras.main;
    const v = cam.worldView;
    const [cx, cy] = this.spaceCenter(u);
    if (cx > v.x + TILE / 2 && cx < v.right - TILE / 2 && cy > v.y + TILE / 2 && cy < v.bottom - TILE / 2) return;
    const sx = clampAxis(cx - cam.width / 2, cam.zoom, cam.width, this.mapW());
    const sy = clampAxis(cy - cam.height / 2, cam.zoom, cam.height, this.mapH());
    this.tweens.killTweensOf(cam);
    this.tweens.add({ targets: cam, scrollX: sx, scrollY: sy, duration: this.ms(260), ease: 'Sine.easeInOut' });
  }

  /** The hero whose turn it is bobs gently in place; null stops it. */
  private setBob(id: string | null): void {
    if (this.bobbing === id) return;
    if (this.bobbing) {
      const t = this.tokens.get(this.bobbing);
      if (t) {
        this.tweens.killTweensOf(t.body);
        t.body.y = t.by;
      }
    }
    this.bobbing = id;
    const t = id ? this.tokens.get(id) : undefined;
    if (!t || this.reducedMotion()) return;
    this.tweens.add({ targets: t.body, y: { from: t.by, to: t.by - 3 }, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** Turn a pixel figure to face a square (people turn; campaign art and creatures keep their pose). */
  private face(id: string, to: Pos): void {
    const t = this.tokens.get(id);
    const u = this.battle.units.find((x) => x.id === id);
    if (!t?.turn || !u) return;
    const f = facingFor(u.pos, to, t.turn.facing);
    if (f === t.turn.facing) return;
    t.turn.facing = f;
    turnFigure(this, t.turn.img, t.turn.id, f);
  }

  /** Flash a token's figure white for a moment (a hit lands). */
  private flash(t: Token, times = 1): void {
    if (this.reducedMotion()) return;
    const on = (): void => { for (const i of t.imgs) i.setTintFill(0xffffff); };
    const off = (): void => { for (const i of t.imgs) i.clearTint(); };
    for (let n = 0; n < times; n++) {
      this.time.delayedCall(this.ms(n * 130), on);
      this.time.delayedCall(this.ms(n * 130 + 70), off);
    }
  }

  // --------------------------------------------------------------- animation

  private async play(): Promise<void> {
    while (this.queue.length) {
      const e = this.queue.shift()!;
      switch (e.kind) {
        case 'step':
          await this.animStep(e.unit, e.to);
          break;
        case 'attack':
          await this.animAttack(e.result, this.snaps.get(e)?.hp);
          break;
        case 'damage': {
          const t = this.tokens.get(e.unit)!;
          this.floater(t.c.x, t.c.y - 4, `-${e.amount}`, e.cause.startsWith('fire') ? FL.warn : '#c4b5fd', 18);
          this.flash(t);
          const u = this.battle.unit(e.unit);
          const snap = this.snaps.get(e);
          this.drawHp(u, snap?.hp);
          await this.wait(260);
          // A spell or fire can drop a foe: the rules mark it down just after this event, so 0 hit points counts too.
          if (snap ? snap.down || snap.hp <= 0 : u.down) await this.animFall(u, t);
          break;
        }
        case 'heal': {
          // Cure spells (D-303): a green number over the healed unit.
          const t = this.tokens.get(e.unit)!;
          this.floater(t.c.x, t.c.y - 4, `+${e.amount}`, '#86efac', 18);
          this.drawHp(this.battle.unit(e.unit), this.snaps.get(e)?.hp);
          await this.wait(260);
          break;
        }
        case 'status': {
          const t = this.tokens.get(e.unit)!;
          this.floater(t.c.x, t.c.y + 14, e.text, FL.gold, 14);
          this.drawHp(this.battle.unit(e.unit), this.snaps.get(e)?.hp);
          await this.wait(220);
          break;
        }
        case 'terrain':
          // The square and its neighbours: their edges may change (a burnt bridge, an open door).
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const q = { x: e.at.x + dx, y: e.at.y + dy };
            if (this.battle.map.inBounds(q)) this.paintTile(q);
          }
          break;
        case 'fields':
          this.drawFields();
          break;
        case 'spell': {
          const t = this.tokens.get(e.unit)!;
          this.floater(t.c.x, t.c.y - 24, e.lost ? 'Spell lost' : SPELLS[e.spell].name, e.lost ? FL.bad : FL.gold, 15);
          const g = this.add.graphics().setDepth(45);
          // Fire orange, lightning pale blue, acid green, the rest pale gold (D-338, D-339).
          const kind = SPELL_KIND[e.spell] ?? (isReserve(e.spell) ? RESERVE[e.spell].kind : undefined);
          const tint = kind === 'fire' ? 0xff8a3d : kind === 'electricity' ? 0xa8dcff : kind === 'acid' ? 0x9be564 : 0xfff3b0;
          for (const p of e.squares) g.fillStyle(tint, 0.6).fillRect(p.x * TILE, p.y * TILE, TILE, TILE);
          this.tweens.add({ targets: g, alpha: 0, duration: 600, onComplete: () => g.destroy() });
          await this.wait(350);
          break;
        }
        case 'size': {
          // Enlarge Person begins or ends (D-333): the token grows or shrinks over its new space.
          const u = this.battle.unit(e.unit);
          const t = this.tokens.get(e.unit)!;
          const [x, y] = this.spaceCenter(u);
          t.c.setDepth(this.tokenDepth(u));
          await this.tween({ targets: t.c, x, y, scale: spaceOf(u), duration: 260, ease: 'Back.easeOut' });
          break;
        }
        case 'loot': {
          // A chest opens (D-348) or a hero takes a loot bag (D-354): what it held floats up over the hero, and a looted
          // body fades away.
          this.drawLoot();
          const t = this.tokens.get(e.unit)!;
          const spot = [...this.battle.loot, ...this.battle.bodyLoot()].find((l) => l.id === e.spot);
          if (spot) this.floater(t.c.x, t.c.y - 24, spot.id.startsWith('body-') ? `+${spot.text}` : spot.text, FL.gold, 14);
          const owner = this.battle.bagOwner(e.spot);
          const body = owner && this.tokens.get(owner.id);
          if (body) this.tweens.add({ targets: body.c, alpha: 0, duration: this.ms(400) });
          await this.wait(500);
          break;
        }
        case 'sweep':
          this.banner('Foes routed', 'Take the loot, or walk onto an EXIT square to leave', 'win');
          this.drawLoot();
          await this.wait(300);
          break;
        case 'wake': {
          // A hidden group wakes (D-347): its foes fade in, each with a word over it.
          const shown = e.units.map((id) => this.battle.unit(id)).filter((x) => !x.down);
          for (const x of shown) {
            const t = this.tokens.get(x.id)!;
            this.tweens.add({ targets: t.c, alpha: 1, duration: this.ms(300) });
            this.floater(t.c.x, t.c.y - 24, e.why === 'noise' ? 'Heard you!' : 'Ambush!', FL.bad, 15);
          }
          await this.wait(450);
          break;
        }
        case 'turn':
          this.refreshHud();
          break;
        default:
          break;
      }
    }
    for (const u of this.battle.units) this.drawHp(u);
  }

  /** An animation length at the Battle speed setting (D-225). */
  private ms(n: number): number {
    const speed = this.hooks.speed?.() ?? 'normal';
    return animMs(n, this.rush ? rushSpeed(speed) : speed);
  }

  /** A tap, A or Enter while the foes act: play the rest of their turns faster, until the player's next turn. */
  private speedUp(): void {
    if (this.rush || !this.busy || this.hero() || this.battle.outcome()) return;
    if (rushSpeed(this.hooks.speed?.() ?? 'normal') === (this.hooks.speed?.() ?? 'normal')) return;
    this.rush = true;
    this.refreshHud();
  }

  private wait(ms: number): Promise<void> {
    return new Promise((r) => this.time.delayedCall(this.ms(ms), r));
  }

  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    const duration = typeof cfg.duration === 'number' ? this.ms(cfg.duration) : cfg.duration;
    return new Promise((r) => this.tweens.add({ ...cfg, duration, onComplete: () => r() }));
  }

  /** One square of a walk: the figure turns that way and glides there with a small hop (D-254). */
  private async animStep(id: string, to: Pos): Promise<void> {
    const t = this.tokens.get(id)!;
    const u = this.battle.unit(id);
    const n = spaceOf(u);
    const from = { x: Math.round((t.c.x - (n * TILE) / 2) / TILE), y: Math.round((t.c.y - (n * TILE) / 2) / TILE) };
    if (t.turn) {
      const f = facingFor(from, to, t.turn.facing);
      if (f !== t.turn.facing) {
        t.turn.facing = f;
        turnFigure(this, t.turn.img, t.turn.id, f);
      }
    }
    t.c.setDepth(10 + Math.max(to.y, from.y) + n - 1);
    if (!this.reducedMotion()) this.tween({ targets: t.body, y: { from: t.by, to: t.by - 4 }, duration: 55, yoyo: true, ease: 'Sine.easeOut' });
    const [x, y] = this.spaceCenter(u, to);
    await this.tween({ targets: t.c, x, y, duration: 115 });
    t.body.y = t.by;
    t.c.setDepth(10 + to.y + n - 1);
  }

  /** A downed unit: three white flashes, then it sinks and fades. */
  /**
   * A unit drops (D-354): a foe that carries loot tips over, turns gray and loses its HP bar, so it cannot pass for a
   * hurt foe still standing; anyone else fades out.
   */
  private async animFall(u: Unit, t: Token): Promise<void> {
    if (u.side !== 'haterades' && this.battle.carries(u)) {
      this.flash(t, 2);
      await this.wait(260);
      this.layFallen(t, true);
      this.drawLoot();
      await this.wait(260);
      return;
    }
    await this.animDown(t);
  }

  /** The fallen look (D-354): on its side, gray, no HP bar or tag, under the units still standing. */
  private layFallen(t: Token, animate: boolean): void {
    t.hp.setVisible(false);
    t.tag.setVisible(false);
    for (const i of t.imgs) i.setTint(0x8a8a8a);
    t.c.setDepth(5);
    if (animate && !this.reducedMotion()) this.tweens.add({ targets: t.c, angle: 90, alpha: 0.85, duration: this.ms(260), ease: 'Quad.easeIn' });
    else t.c.setAngle(90).setAlpha(0.85);
  }

  private async animDown(t: Token): Promise<void> {
    this.flash(t, 2);
    await this.wait(260);
    await this.tween({ targets: t.c, alpha: 0, scale: t.c.scale * 0.6, y: t.c.y + 8, duration: 300, ease: 'Quad.easeIn' });
  }

  /**
   * One attack (D-254): the attacker turns to the target, draws back and lunges. A hit flashes the target white and
   * knocks it back a little; a crit shakes the camera; a miss makes the target sidestep. Then the number pops.
   */
  private async animAttack(r: AttackResult, hpAfter?: number): Promise<void> {
    const a = this.tokens.get(r.attacker)!;
    const tu = this.battle.unit(r.target);
    const t = this.tokens.get(r.target)!;
    const au = this.battle.unit(r.attacker);
    this.face(r.attacker, tu.pos);
    this.face(r.target, au.pos);
    const ax = a.c.x, ay = a.c.y;
    const len = Math.max(1, Math.hypot(t.c.x - ax, t.c.y - ay));
    const ux = (t.c.x - ax) / len, uy = (t.c.y - ay) / len;
    const reach = Math.min(len * 0.3, TILE * 0.45);
    if (r.aoo) this.floater(a.c.x, a.c.y - 26, 'Attack of opportunity!', FL.warn, 13);
    this.showRoll(rollLine(r, this.battle), r.hit);
    const calm = this.reducedMotion();
    if (!calm) await this.tween({ targets: a.c, x: ax - ux * 5, y: ay - uy * 5, duration: 70, ease: 'Quad.easeOut' });
    await this.tween({ targets: a.c, x: ax + ux * reach, y: ay + uy * reach, duration: 80, ease: 'Quad.easeIn' });
    // Only the damage floats over the target (D-253); the roll is in the forecast and the log.
    const pop = damagePopup(r);
    const tx = t.c.x, ty = t.c.y;
    if (r.hit && pop.tone !== 'none') {
      this.flash(t);
      if (!calm) this.tweens.add({ targets: t.c, x: tx + ux * 6, y: ty + uy * 6, duration: this.ms(60), yoyo: true, ease: 'Quad.easeOut', onComplete: () => t.c.setPosition(tx, ty) });
      const shake = shakeFor(r);
      if (shake && !calm) this.cameras.main.shake(this.ms(r.downed ? 240 : 170), shake);
    } else if (!calm) {
      // A miss: the target leans aside, across the line of the swing.
      this.tweens.add({ targets: t.c, x: tx - uy * 8, y: ty + ux * 8, duration: this.ms(90), yoyo: true, ease: 'Sine.easeOut', onComplete: () => t.c.setPosition(tx, ty) });
    }
    this.floater(t.c.x, t.c.y - 4, pop.text, pop.tone === 'crit' ? FL.gold : pop.tone === 'hit' ? FL.bad : '#d8d8d8', pop.tone === 'crit' ? 24 : 20);
    if (r.paralysis?.paralyzed) this.floater(t.c.x, t.c.y + 16, 'Paralyzed!', '#b8a8ff', 15);
    this.drawHp(tu, hpAfter);
    this.refreshHud();
    await this.tween({ targets: a.c, x: ax, y: ay, duration: 130, ease: 'Quad.easeOut' });
    await this.wait(320);
    if (r.downed) await this.animFall(tu, t);
  }

  /** A number or word that pops over the map, bounces into place, then rises and fades (its time is not sped up: D-225). */
  private floater(x: number, y: number, text: string, color: string, size: number): void {
    const f = this.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color, stroke: '#000', strokeThickness: 5 })
      .setOrigin(0.5).setDepth(50);
    this.floaters.add(f);
    if (!this.reducedMotion()) {
      f.setScale(0.3);
      this.tweens.add({ targets: f, scale: 1, y: y - 10, duration: 220, ease: 'Back.easeOut' });
    }
    this.tweens.add({ targets: f, y: y - 34, alpha: 0, delay: 650, duration: 700, ease: 'Sine.easeIn', onComplete: () => this.dropFloater(f) });
  }

  private dropFloater(f: Phaser.GameObjects.Text): void {
    this.floaters.delete(f);
    this.tweens.killTweensOf(f);
    f.destroy();
  }

  /** A new preview starts: old roll and damage popups go, so they do not cover it. */
  private clearFloaters(): void {
    for (const f of [...this.floaters]) this.dropFloater(f);
  }

  private toClient(x: number, y: number): { x: number; y: number } {
    const rect = this.game.canvas.getBoundingClientRect();
    return { x: rect.left + (x / this.L.w) * rect.width, y: rect.top + (y / this.L.h) * rect.height };
  }
}

/** Art comes from public/art, or from data URIs when the page is one inlined file. */
const inlineArt = (): Record<string, string> | undefined => (window as unknown as { __ART?: Record<string, string> }).__ART;
const artUrl = (name: string): string => inlineArt()?.[name] ?? `art/${name}`;
/** Art files in this build: the inlined set, or the public/art listing that vite.config.ts writes in at build time. */
const artFiles = (): Set<string> => new Set(inlineArt() ? Object.keys(inlineArt()!) : __ART_FILES__);

/** Fallback hero colours when the party look is not passed in. */
const HERO_COLORS = [0x3d8bfd, 0x8e44ad, 0x16a085, 0xd4a017, 0x2e86c1, 0xe84393]; // no reds: foes are red

const initials = (name: string): string => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

/** A filled token shape (circle, diamond, square, hex) with a dark edge. */
function drawShape(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, shape: string, color: number): void {
  g.fillStyle(color).lineStyle(3, 0x11121a, 0.9);
  if (shape === 'square') {
    g.fillRect(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7).strokeRect(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7);
    return;
  }
  if (shape === 'diamond' || shape === 'hex') {
    const n = shape === 'diamond' ? 4 : 6;
    const pts = Array.from({ length: n }, (_, i) => {
      const a = (Math.PI * 2 * i) / n - Math.PI / 2;
      return new Phaser.Math.Vector2(cx + r * Math.cos(a), cy + r * Math.sin(a));
    });
    g.fillPoints(pts, true).strokePoints(pts, true);
    return;
  }
  g.fillCircle(cx, cy, r).strokeCircle(cx, cy, r);
}

const sgn = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
