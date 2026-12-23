/**
 * FE-ELDORIA entry point: title screen -> party -> field -> battles, with menus as HTML over the canvas.
 * ?mode=battle opens the plain Gravewatch Ford battle from the rules core (with ?seed=N), as before.
 */
import Phaser from 'phaser';
import './ui/style.css';
import './ui/shell.css';
import './ui/codex.css';
import './ui/minimap.css';
import './ui/tutorial.css';
import './ui/characters.css';
import './ui/dialogue.css';
import './ui/pad.css';
import './ui/camp.css';
import './ui/map.css';
import './ui/battle.css';
import './ui/motion.css';
import { BattleScene, layoutFor, type BattleHooks } from './game/BattleScene';
import { WorldScene, type WorldHooks } from './game/WorldScene';
import { hiDpiCanvas } from './game/hidpi';
import { DEFAULT_SEED, isFight, newBattle } from './scenario';
import type { Battle, Outcome } from './rules/battle';
import { buildStory } from './story/load';
import { fillDefaults } from './story/engine';
import { nextQueued } from './story/queue';
import type { Cutscene } from './story/types';
import { ensureWorldFlags, loadWorld, withWorldFlags } from './world/load';
import { spawnPos } from './world/field';
import { autoBattle } from './rules/ai';
import { Session, newGameState } from './rpg/session';
import type { GameState, Party, Prologue, Settings, WorldPos } from './rpg/types';
import { finishPrologue, startWithDefaultSquad } from './rpg/prologue';
import { declineTutorial, startTutorial } from './rpg/tutorial';
import { openClassChoice, openTraining } from './ui/prologueView';
import { localStore, load, loadSettings, newest, save, storeSettings } from './rpg/save';
import { derive, partyUnitDefs, restoreSpells } from './rpg/character';
import { FIELD_BATTLES, holdBattle, openFieldBattle, pendingBattle, releaseBattle } from './rpg/battles';
import { battleAftermath, replaceState } from './rpg/aftermath';
import { battleStoryStep, mapActionNotes, watchBattle, type BattleStoryWatch } from './rpg/battleStory';
import { VERAS_STALL } from './rpg/shop';
import { monsterEntryId, npcEntryId, placeEntryId } from './rpg/codex';
import { trialGoalNotes } from './rpg/trials';
import type { TutorialEvent } from './rpg/tutorial';
import { h, openWindow, toast, type Host } from './ui/dom';
import { wipe } from './ui/wipe';
import { battleDeckCss, setPadField, setPadLayout } from './ui/gbaPad';
import { controlsLayout } from './world/camera';
import { openTitle } from './ui/titleView';
import { openMenu } from './ui/menuView';
import { openSaves } from './ui/saveView';
import { applySettings, openSettings } from './ui/settingsView';
import { openJournal } from './ui/journalView';
import { openCamp } from './ui/campView';
import { openWorldMap } from './ui/mapView';
import { travelTarget } from './rpg/worldMap';
import { mountMinimap, type Minimap } from './ui/minimapView';
import { openLog } from './ui/logView';
import { openCodex } from './ui/codexView';
import { askTutorial, restoreHint, tutorialEvent } from './ui/tutorialView';
import { openNewParty } from './ui/creatorView';
import { openParty } from './ui/partyView';
import { openShop } from './ui/shopView';
import { openRespec } from './ui/respecView';
import { openRest } from './ui/restView';
import { openDialogue, openNote } from './ui/dialogueView';
import { openCutscene } from './ui/cutsceneView';
import { openStagedCutscene } from './ui/stagedCutscene';
import { fieldBeat } from './rpg/ending';
import { supportTable } from './rpg/camp';
import { ARENA_ID, ARENA_TITLE, arenaAftermath, arenaBlocked, newArenaRun, startArenaWave, type ArenaAftermath, type ArenaRun } from './rpg/tutorialArena';
import { openArenaBreak } from './ui/arenaView';
import { openEnd } from './ui/endView';

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
let layout = layoutFor(window.innerWidth, window.innerHeight);

// One canvas pixel per device pixel (src/game/hidpi.ts): the stretched 1x canvas was what made the game look blurry.
// Phaser needs an explicit renderer type with a canvas of our own; without WebGL it makes its own canvas as before.
const hiDpi = hiDpiCanvas();
const webgl = ((): boolean => {
  try {
    const probe = document.createElement('canvas');
    const ctx = (probe.getContext('webgl') ?? probe.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    ctx?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!ctx;
  } catch {
    return false;
  }
})();
const game = new Phaser.Game({
  type: webgl ? Phaser.WEBGL : Phaser.CANVAS,
  canvas: webgl ? hiDpi.canvas : undefined,
  parent: 'game',
  backgroundColor: '#dfe6f2',
  width: layout.w,
  height: layout.h,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 3 },
  render: { antialias: true },
});
hiDpi.attach(game);

if (params.get('mode') === 'battle') {
  // The plain prototype: ?seed=N, ?fight=ghouls|mummy (default the ghoul fight, as the golden test and scripts expect).
  const fightParam = params.get('fight');
  const fight = isFight(fightParam) ? fightParam : 'ghouls';
  game.scene.add('battle', BattleScene, true, { battle: newBattle(Number(seedParam ?? DEFAULT_SEED), fight), layout, fight });
} else {
  boot();
}

// Turning a phone switches between the portrait and landscape layouts, in the plain battle and in the game's battles.
// The battle scene restarts with the new layout and the same Battle object, fight, hooks, looks and Avoid AoO setting.
// The field (WorldScene) sizes its own canvas on resize and is left alone here.
let pendingResize = 0;
window.addEventListener('resize', () => {
  clearTimeout(pendingResize);
  pendingResize = window.setTimeout(() => {
    const next = layoutFor(window.innerWidth, window.innerHeight, battleDeckCss());
    if (next.kind === layout.kind && next.w === layout.w && next.h === layout.h) return;
    layout = next;
    const scene = game.scene.getScene('battle') as BattleScene | null;
    if (!scene || !game.scene.isActive('battle')) return; // the next battle starts with the new layout
    game.scale.setGameSize(layout.w, layout.h);
    scene.scene.restart(scene.restartData(layout));
  }, 250);
});

/** 'arena': the Tutorial Arena's break window, between waves (the field waits, paused, under it). */
type Mode = 'title' | 'field' | 'battle' | 'arena';

function boot(): void {
  const ui = h('div', { id: 'ui' });
  document.body.append(ui);
  const host: Host = { root: ui };
  const store = localStore();
  const world = loadWorld();
  const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  const story = withWorldFlags(buildStory(storyFiles), world);
  const clock = (): string => new Date().toISOString();
  const placeName = (id: string): string => world.maps[id]?.title ?? id.replace(/_/g, ' ');
  const npcName = (id: string): string => world.npcs[id]?.name ?? id;

  let session: Session | null = null;
  let mode: Mode = 'title';
  const setMode = (m: Mode): void => {
    mode = m;
    ui.dataset.mode = m;
  };
  let worldScene: WorldScene | null = null;
  /** The minimap on the field (D-352); mounted again with each field start, because a new game clears the UI. */
  let minimap: Minimap | null = null;
  let lastBattleLog: string[] = [];
  let stepsSinceSave = 0;
  let lastMap = '';
  let currentBattle: Battle | null = null;
  let currentBattleId = '';
  /** In-battle story events of the field battle in progress (src/rpg/battleStory.ts); null with no story map. */
  let battleWatch: BattleStoryWatch | null = null;
  /** The Tutorial Arena run, from the Arena tile until the party leaves or loses a wave. */
  let arena: ArenaRun | null = null;
  let closeArenaBreak: (() => void) | null = null;

  applySettings(loadSettings(store));

  // ------------------------------------------------------------ field pause and resume
  // A window or a dialogue box over the field pauses it. When the last one closes, the field takes input again.
  const overlayOpen = (): boolean => !!ui.querySelector(':scope > .scrim, :scope > .dlg');
  const syncPause = (): void => {
    if (mode !== 'field' || !worldScene) return;
    if (overlayOpen()) {
      if (!worldScene.isPaused) worldScene.pause();
    } else if (worldScene.isPaused) {
      worldScene.resume();
      // Choices, buys, rebuilds and level-ups happen in windows: save when the last one closes.
      autosave();
      afterOverlays();
    }
  };
  new MutationObserver(syncPause).observe(ui, { childList: true });
  const resumeSoon = (): void => {
    setTimeout(syncPause, 0);
  };

  // For headless tests and for debugging in the browser console.
  const debug = {
    get session() {
      return session;
    },
    get mode() {
      return mode;
    },
    game,
    host,
    store,
    /** Test hooks: the same paths the field uses, without walking there first. */
    talk: (npcId: string) => fieldHooks().talk(npcId),
    battle: (id: string) => startBattle(id),
    menu: () => openGameMenu(),
    /** Open the Tutorial Arena, as the menu's Arena tile does. */
    openArena: () => openArena(),
    /** The Tutorial Arena run in progress, or null. */
    get arena() {
      return arena;
    },
    rest: () => rest(),
    /** Use a field object on the current map by id, as walking up to it and pressing the button does. */
    use: (id: string) => {
      const obj = session && world.maps[session.state.world.map]?.objects.find((o) => o.id === id);
      if (!obj) throw new Error(`no object ${id} on this map`);
      fieldHooks().use(obj.id, obj.kind, obj.ref ?? '');
    },
    cutscene: (id: string) => playCutscene(id),
    /** Names of the creatures in the current battle (tests only). */
    foes: () => currentBattle?.units.filter((u) => u.side !== 'haterades').map((u) => u.name) ?? [],
    /** Lets the computer play both sides of the current battle to the end (tests only). */
    finishBattle: () => {
      if (mode !== 'battle' || !currentBattle) return null;
      const b = currentBattle;
      autoBattle(b);
      endBattle(currentBattleId, b.outcome(), b);
      return b.outcome();
    },
  };
  (window as unknown as { __eldoria: typeof debug }).__eldoria = debug;

  // ------------------------------------------------------------ play time and autosave
  setInterval(() => {
    if (session && mode !== 'title' && document.visibilityState === 'visible') session.state.playSeconds += 1;
  }, 1000);

  const autosave = (): void => {
    if (!session) return;
    try {
      save(store, 'auto', session.state, clock);
    } catch (e) {
      toast(host, `Autosave failed: ${(e as Error).message}`, 3500);
    }
    stepsSinceSave = 0;
  };

  const tut = (e: TutorialEvent): void => {
    if (session) tutorialEvent(host, session, e);
  };

  // ------------------------------------------------------------ title
  const stopScenes = (): void => {
    for (const k of ['battle', 'world']) if (game.scene.getScene(k)) game.scene.remove(k);
    worldScene = null;
  };

  /**
   * The pad on the title screen (D-289): the same layout as on the field, so New game, Load and the windows over the
   * title work with the d-pad and A, and no tap is needed. A desk (keyboard) layout shows no pad.
   */
  const titlePad = (): void => {
    if (mode !== 'title') return;
    const touch = navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches === true;
    const kind = controlsLayout(window.innerWidth, window.innerHeight, touch, loadSettings(store).controls ?? 'auto').kind;
    setPadField(null);
    setPadLayout(kind);
  };

  const showTitle = (): void => {
    setMode('title');
    stopScenes();
    session = null;
    ui.replaceChildren();
    ui.classList.remove('in-battle');
    const closeTitle = openTitle(host, {
      hasSaves: newest(store) !== null,
      onContinue: () => {
        const slot = newest(store);
        if (!slot) return;
        try {
          const state = load(store, slot);
          closeTitle();
          startGame(state, true);
        } catch (e) {
          toast(host, (e as Error).message, 4000);
        }
      },
      onNewGame: () => newGame(closeTitle),
      onLoad: () =>
        openSaves(host, null, store, {
          mode: 'load',
          placeName,
          onLoad: (state) => {
            closeTitle();
            startGame(state, true);
          },
        }),
      onCodex: () => openCodex(host, scratchSession()),
      onSettings: () =>
        openSettings(host, null, {
          settings: loadSettings(store),
          store,
          onChange: (s) => (applySettings(s), titlePad()),
        }),
    });
    titlePad();
  };

  /** A throwaway session so the encyclopedia can open from the title screen. */
  const scratchSession = (): Session =>
    new Session(newGameState(story, { seed: 1, party: { mode: 'custom', members: [], bag: {} } }), story);

  // ------------------------------------------------------------ new game
  const newGame = (closeTitle: () => void): void => {
    const seed = seedParam ? Number(seedParam) : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    openNewParty(host, null, {
      seed,
      onDone: ({ party, prologue, squad }: { party: Party; prologue?: Prologue; squad?: true }) => {
        const start = world.maps.eldoria_market ? spawnPos(world.maps.eldoria_market) : undefined;
        const state = newGameState(story, { seed, party, start });
        state.settings = { ...loadSettings(store) };
        if (prologue) state.prologue = prologue;
        // The default squad (D-282): made like any new party, then training skipped and their classes and feats picked.
        const heroes = squad ? startWithDefaultSquad(state) : null;
        closeTitle();
        startGame(state, false);
        if (heroes && session) toast(host, `${heroes.map((c) => c.name.split(' ')[0]).join(', ')} set out from the market.`, 3500);
      },
    });
  };

  // ------------------------------------------------------------ start or load a game
  const startGame = (state: GameState, loaded: boolean): void => {
    try {
      begin(state, loaded);
    } catch (e) {
      console.error(e);
      showTitle();
      toast(host, `That save could not start: ${(e as Error).message}`, 5000);
    }
  };

  /** Story flags and quests added since the save was made get their defaults; a missing main quest becomes active. */
  const fillStoryDefaults = (st: GameState): void => fillDefaults(story, st.story);

  const begin = (state: GameState, loaded: boolean): void => {
    const s = new Session(state, story);
    session = s;
    s.on(() => minimap?.update());
    ensureWorldFlags(s.state.story, world);
    fillStoryDefaults(s.state);
    s.update(() => {});
    applySettings(s.state.settings);
    s.unlock(placeEntryId(state.world.map));
    ui.replaceChildren();
    startField();
    // A save made as a battle started goes straight back into that battle (the choices before it are already made).
    const held = loaded ? pendingBattle(s.state) : null;
    if (held) {
      startBattle(held);
      // A scene that the battle's battle_start queued plays first (cutsceneOpen); the fight starts when it ends.
      if (mode === 'battle' || cutsceneOpen) {
        restoreHint(host, s, 'battle');
        toast(host, `Welcome back. ${FIELD_BATTLES[held].title}.`);
        return;
      }
    }
    if (s.state.prologue) {
      // The new-game opening: the training fight with the Haterades, then class choice (src/rpg/prologue.ts).
      if (loaded) toast(host, 'Welcome back. Your heroes are waiting at the ford.');
      runPrologue();
      autosave();
      return;
    }
    if (loaded) {
      restoreHint(host, s);
      toast(host, `Welcome back. ${placeName(state.world.map)}.`);
    } else if (s.state.tutorial.status === 'unasked') {
      askTutorial(host, s, resumeSoon);
    }
    autosave();
  };

  // ------------------------------------------------------------ new-game opening
  /** Show the step of the opening the game is at: the training question, or class choice. */
  const runPrologue = (): void => {
    const s = session;
    const p = s?.state.prologue;
    if (!s || !p) return;
    if (p.stage === 'classes') {
      openClasses();
      return;
    }
    openTraining(host, s, {
      onTrain: (hints) => {
        s.update((st) => {
          if (hints) startTutorial(st.tutorial);
          else declineTutorial(st.tutorial);
        });
        startBattle('training');
      },
      onSkip: () => {
        s.update((st) => {
          declineTutorial(st.tutorial);
          if (st.prologue) st.prologue.stage = 'classes';
        });
        autosave();
        openClasses();
      },
    });
  };

  /** Class choice and level-up; then the heroes become the party and the field starts again with them. */
  const openClasses = (): void => {
    const s = session;
    if (!s) return;
    openClassChoice(host, s, {
      onDone: (heroes) => {
        s.update((st) => finishPrologue(st, heroes));
        s.logLine(`The party sets out: ${heroes.map((c) => c.name).join(', ')}.`);
        startField();
        autosave();
        restoreHint(host, s);
        toast(host, `${heroes.map((c) => c.name.split(' ')[0]).join(', ')} set out from the market.`, 3500);
      },
    });
  };

  // ------------------------------------------------------------ field
  const fieldHooks = (): WorldHooks => ({
    talk: (npcId) => {
      const s = session;
      if (!s) return;
      tut('world:talked');
      s.unlock(npcEntryId(npcId));
      openDialogue(
        host,
        s,
        npcId,
        {
          shop: () => openStall(),
          respec: () => openRespec(host, s),
          // The box calls this once for each cutscene it queued: the first call plays the queue, the rest find a scene open.
          cutscene: () => playQueued(),
          battle: (id) => (cutsceneOpen ? pendingBattles.push(id) : startBattle(id)),
          closed: resumeSoon,
        },
        { world },
      );
    },
    use: (id, kind, ref) => {
      const s = session;
      if (!s) return;
      const obj = world.maps[s.state.world.map]?.objects.find((o) => o.id === id);
      switch (kind) {
        case 'sign':
          openNote(host, obj?.name ?? 'Sign', ref, resumeSoon);
          break;
        case 'chest':
          openNote(host, obj?.name ?? 'Chest', ref ? `Found: ${ref}.` : 'It is empty.', resumeSoon);
          autosave();
          break;
        case 'shrine':
          openRespec(host, s);
          break;
        case 'shop':
          openStall();
          break;
        case 'camp':
          openRest(host, s, 'camp');
          break;
        case 'inn':
          openRest(host, s, 'inn');
          break;
        case 'arena':
          openArena();
          break;
        default:
          resumeSoon();
      }
    },
    battle: (id) => startBattle(id),
    menu: () => openGameMenu(),
    moved: () => {
      const s = session;
      if (!s) return;
      tut('world:moved');
      minimap?.update();
      const map = s.state.world.map;
      if (map !== lastMap) {
        lastMap = map;
        s.unlock(placeEntryId(map));
        autosave();
      } else if (++stepsSinceSave >= 25) {
        autosave();
      }
    },
  });

  const startField = (): void => {
    if (!session) return;
    setMode('field');
    lastMap = session.state.world.map;
    minimap?.destroy();
    minimap = mountMinimap(host, () => session, world, story);
    if (game.scene.getScene('world')) game.scene.remove('world');
    game.scene.add('world', WorldScene, true, { session, hooks: fieldHooks(), world });
    worldScene = game.scene.getScene('world') as WorldScene;
  };

  let cutsceneOpen = false;
  const pendingBattles: string[] = [];
  const playCutscene = (id: string): void => {
    const scene = story.cutscenes.find((c) => c.id === id);
    if (scene) playScene(scene);
  };

  /**
   * Play a cutscene, or a queued choice as a one-line scene. When it ends: the next queued cutscene or choice (a choice
   * in this scene may have queued one), then a battle it queued, else the field. With `then` (scenes that a battle's
   * battle_start queued) the queue plays out and then `then` starts that fight; a battle these scenes queue is not
   * started, because one fight is already waiting.
   */
  const playScene = (scene: Cutscene, then?: () => void): void => {
    const s = session;
    if (!s) return;
    cutsceneOpen = true;
    worldScene?.pause();
    const opts = {
      world,
      onDone: (battles: string[]) => {
        cutsceneOpen = false;
        if (then) {
          if (!playQueued(then)) then();
          return;
        }
        pendingBattles.push(...battles);
        if (playQueued()) return;
        const next = pendingBattles.splice(0);
        if (next.length) startBattle(next[0]);
        else resumeSoon();
      },
    };
    // A staged scene plays on the field with the characters when the party stands on its map; otherwise as the panel.
    const onStage = scene.staged && mode === 'field' && worldScene && game.scene.isActive('world') && s.state.world.map === scene.map;
    if (onStage && worldScene) openStagedCutscene(host, s, world, worldScene, scene, opts);
    else openCutscene(host, s, scene, opts);
  };

  /**
   * Show the next queued story cutscene or choice (src/story/queue.ts, D-310, D-311). False when nothing waits or a
   * scene is already open (its end plays the rest of the queue).
   */
  const playQueued = (then?: () => void): boolean => {
    const s = session;
    if (!s || cutsceneOpen) return false;
    const next = nextQueued(story, s.state.story);
    if (!next) return false;
    s.update(() => {});
    playScene(next.scene, then);
    return true;
  };

  /** The field takes input again: the crypt scene after the ford, then the end of this build (src/rpg/ending.ts). */
  const afterOverlays = (): void => {
    const s = session;
    // Cutscenes and choices that a battle, a scene or a window queued come first (src/story/queue.ts).
    if (s && mode === 'field' && playQueued()) return;
    const beat = s && mode === 'field' ? fieldBeat(s.state) : null;
    if (beat?.kind === 'cutscene') playCutscene(beat.id);
    else if (beat?.kind === 'end' && s) openEnd(host, s, { key: beat.key, onTitle: () => (autosave(), showTitle()), onClose: resumeSoon });
  };

  const openStall = (): void => {
    if (!session) return;
    tut('world:shop-opened');
    openShop(host, session, VERAS_STALL);
  };

  /**
   * Test hook only (window.__eldoria.rest): a full rest with no roll, so browser scripts can heal between fights.
   * Players rest through the rest window at a campfire or the inn (src/ui/restView.ts, src/rpg/rest.ts).
   */
  const rest = (): void => {
    const s = session;
    if (!s) return;
    s.update((st) => {
      for (const m of st.party.members) m.hp = derive(m).hpMax;
      restoreSpells(st.party);
    });
    s.logLine('Rested at camp: hit points and spells restored.');
    autosave();
    const { body, close } = openWindow(host, { title: 'Camp', id: 'camp' });
    body.append(
      h('p', {}, 'The party makes camp. Wounds are bound, spells are prepared again, and everyone sleeps a full night.'),
      h('p.dim', {}, 'Hit points and spells are back to full. The game saved to the autosave slot.'),
      h('button.primary', { onclick: () => close(), 'data-testid': 'camp-ok' }, 'Break camp'),
    );
  };

  /** Fast travel (D-351): put the party on another known place and start the field there. */
  const fastTravel = (to: WorldPos): void => {
    const s = session;
    if (!s) return;
    s.update((st) => {
      st.world = to;
    });
    autosave();
    startField();
    const point = world.region.points.find((p) => p.id === to.map);
    toast(host, `The party travels to ${point?.name ?? world.maps[to.map]?.title ?? to.map}.`);
  };

  // ------------------------------------------------------------ menu
  const openGameMenu = (): void => {
    const s = session;
    if (!s) return;
    tut('menu:opened');
    const closeMenu = openMenu(
      host,
      s,
      {
        party: () => openParty(host, s),
        codex: () => {
          tut('codex:opened');
          openCodex(host, s);
        },
        journal: () => openJournal(host, s, { npcName, placeName }),
        map: () => {
          // Fast travel (D-351) is for the field: not from a menu opened during a cutscene.
          const onTravel =
            mode === 'field' && !cutsceneOpen
              ? (id: string): void => {
                  const to = travelTarget(world, story, s.state, id);
                  if (!to) return;
                  closeMap();
                  closeMenu();
                  fastTravel(to);
                }
              : undefined;
          const closeMap = openWorldMap(host, s, { world, story, onCodex: (id) => openCodex(host, s, id), onTravel });
        },
        camp: () => openCamp(host, s),
        arena: () => openArena(closeMenu),
        log: () => openLog(host, s, lastBattleLog),
        settings: () =>
          openSettings(host, s, {
            settings: s.state.settings,
            onChange: (next: Settings) => {
              s.update((st) => {
                st.settings = next;
              });
              applySettings(next);
              // Confirm moves (D-319) takes effect in a fight that is already on.
              if (game.scene.isActive('battle')) (game.scene.getScene('battle') as BattleScene).setConfirmMoves(next.confirmMoves);
              try {
                storeSettings(store, next);
              } catch {
                toast(host, 'Settings could not be stored on this device; they last until you close the game.', 3500);
              }
            },
          }),
        save: () => {
          tut('world:saved');
          openSaves(host, s, store, { mode: 'save', placeName, onLoad: (st) => startGame(st, true) });
        },
        load: () => openSaves(host, s, store, { mode: 'load', placeName, onLoad: (st) => startGame(st, true) }),
        quit: () => {
          autosave();
          showTitle();
        },
      },
      { placeName, onClose: resumeSoon },
    );
  };

  // ------------------------------------------------------------ battle
  const startBattle = (battleId: string): void => {
    const s = session;
    if (!s) return;
    const def = FIELD_BATTLES[battleId];
    if (!def) {
      toast(host, `There is no battle called ${battleId} yet.`);
      resumeSoon();
      return;
    }
    // Save before the battle seed is drawn, so loading this save gives the same battle again.
    // The save holds the battle id: Continue after a reload goes straight back into it (see begin).
    holdBattle(s.state, battleId);
    autosave();
    let battle: Battle;
    try {
      battle = openFieldBattle(s, battleId);
    } catch (e) {
      releaseBattle(s.state);
      openNote(host, def.title, `The party cannot fight now: ${(e as Error).message}.`, resumeSoon);
      return;
    }
    battleWatch = watchBattle(def);
    // Cutscenes and choices that battle_start queued (story/maps triggers) play before the fight (D-311).
    if (!playQueued(() => fight(s, battle, battleId))) fight(s, battle, battleId);
  };

  /** The battle is built and its battle_start scenes are over: show the fight. */
  const fight = (s: Session, battle: Battle, battleId: string): void => {
    const def = FIELD_BATTLES[battleId];
    setMode('battle');
    currentBattle = battle;
    currentBattleId = battleId;
    ui.querySelectorAll(':scope > .scrim, :scope > .dlg').forEach((n) => n.remove());
    // A trial floor: say how to win it (src/rpg/trials.ts).
    const goal = trialGoalNotes(battleId, s.state.story.flags);
    if (goal.length) toast(host, goal.join(' '), 7000);
    if (def.storyMap === 'market_duel') s.unlock(npcEntryId('theodogre'));
    else s.unlock(...battle.units.filter((u) => u.side !== 'haterades').map((u) => monsterEntryId(u.race)));
    // The field may still be loading (a save that continues straight into a battle). Both scenes load the
    // same sprite sheets and map tiles, and a second load of a key Phaser already holds is an error, so the
    // battle starts once the field's files are in.
    const world = game.scene.getScene('world');
    if (world && world.load.isLoading()) {
      world.load.once(Phaser.Loader.Events.COMPLETE, () => startBattleScene(s, battle, battleId));
      return;
    }
    startBattleScene(s, battle, battleId);
  };

  /** Fire the in-battle story events since the last call (src/rpg/battleStory.ts) and show what their map actions say. */
  const storyInBattle = (s: Session, b: Battle): void => {
    const watch = battleWatch;
    if (!watch) return;
    const step = battleStoryStep(story, s.state.story, watch, b, () => s.d20());
    if (!step.ran.length) return;
    s.update(() => {});
    for (const note of mapActionNotes(step.mapActions)) toast(host, note, 4000);
  };

  const startBattleScene = (s: Session, battle: Battle, battleId: string, title = FIELD_BATTLES[battleId]?.title): void => {
    if (currentBattle !== battle) return;
    game.scene.sleep('world');
    if (game.scene.getScene('battle')) game.scene.remove('battle');
    // The field gives back the canvas size it found, which may be from before the window last changed shape.
    // On a portrait phone the pad deck has the bottom of the screen (D-275): the battle layout leaves it free.
    layout = layoutFor(window.innerWidth, window.innerHeight, battleDeckCss());
    if (game.scale.width !== layout.w || game.scale.height !== layout.h) game.scale.setGameSize(layout.w, layout.h);
    // Undo rebuilds the fight as a new Battle object. Follow it, so the end of the fight is seen (the game stuck
    // on the fight screen after an undo).
    let live = battle;
    const hooks: BattleHooks = {
      event: (name) => tut(name as TutorialEvent),
      end: (outcome, b) => endBattle(battleId, outcome, b),
      story: (b) => storyInBattle(s, b),
      replaced: (b) => {
        if (currentBattle === live) currentBattle = b;
        live = b;
      },
      speed: () => s.state.settings.battleSpeed,
      // The speed choice on the pad and in Options (D-277). It is the same setting as on the settings screen.
      setSpeed: (sp) => {
        s.update((st) => {
          st.settings.battleSpeed = sp;
        });
        try {
          storeSettings(store, s.state.settings);
        } catch {
          // The choice still lasts for this game.
        }
      },
      view: {
        get: () => s.state.settings.fightView === 'expanded',
        set: (on) => {
          s.update((st) => {
            st.settings.fightView = on ? 'expanded' : 'simple';
          });
          try {
            storeSettings(store, s.state.settings);
          } catch {
            // The choice still lasts for this game.
          }
        },
      },
    };
    const sideName = s.state.party.mode === 'haterades' ? 'The Haterades' : 'Your party';
    ui.classList.add('in-battle');
    wipe(ui, 'battle', s.state.settings.battleSpeed);
    const defs = partyUnitDefs(s.state.party);
    // The spell picker (D-286): each caster's stars and book filters live on the hero, so the next save keeps them.
    const heroIndex = (unitId: string): number => defs.findIndex((d) => d?.id === unitId);
    hooks.spellPrefs = {
      get: (unitId) => {
        const m = s.state.party.members[heroIndex(unitId)];
        return m?.spellPicker ? JSON.parse(JSON.stringify(m.spellPicker)) : undefined;
      },
      set: (unitId, prefs) => {
        const i = heroIndex(unitId);
        if (i < 0) return;
        s.update((st) => {
          const m = st.party.members[i];
          if (m) m.spellPicker = JSON.parse(JSON.stringify(prefs));
        });
      },
    };
    const looks = Object.fromEntries(s.state.party.members.map((m, i) => [defs[i]?.id ?? m.id, m.look]));
    game.scene.add('battle', BattleScene, true, { battle, layout, hooks, title, avoidAoO: s.state.settings.avoidAoO, confirmMoves: s.state.settings.confirmMoves, leftHand: s.state.settings.leftHand, sideName, looks });
    tut('battle:started');
  };

  const endBattle = (battleId: string, outcome: Outcome, b: Battle): void => {
    const s = session;
    if (!s || mode !== 'battle' || currentBattle !== b) return;
    currentBattle = null;
    // The last in-battle events (the last foe down) fire before battle_won, also when the scene had no refresh since.
    storyInBattle(s, b);
    battleWatch = null;
    lastBattleLog = b.log.map((l) => `Round ${l.round}: ${l.text}`);
    if (battleId === ARENA_ID) {
      endArenaWave(s, outcome, b);
      return;
    }
    // XP, gold, victories, 1 HP wake, story events and result lines: src/rpg/aftermath.ts (unit tested).
    const result = battleAftermath(s.state, s.story, world, battleId, outcome, b);
    s.update((st) => replaceState(st, result.state));
    const { won, lines } = result;
    if (won) tut('battle:won');
    const training = battleId === 'training' && !!s.state.prologue;
    if (training) s.update((st) => { st.prologue!.stage = 'classes'; });
    game.scene.remove('battle');
    ui.classList.remove('in-battle');
    setMode('field');
    wipe(ui, 'field', s.state.settings.battleSpeed);
    game.scene.wake('world');
    autosave();
    const { body, close } = openWindow(host, { title: won ? 'Victory' : 'Defeat', id: 'battle-result', modal: true });
    body.append(
      h('p', { class: won ? 'good' : 'bad' }, result.headline),
      ...lines.map((l) => h('p', {}, l)),
      h(
        'div.row',
        {},
        h('button', { onclick: () => openLog(host, s, lastBattleLog), 'data-testid': 'result-log' }, 'Battle log'),
        h('button.primary', { onclick: () => { close(); if (training) openClasses(); }, 'data-testid': 'result-ok' }, training ? 'Choose classes' : 'Continue'),
      ),
    );
    worldScene?.pause();
  };

  // ------------------------------------------------------------ Tutorial Arena (src/rpg/tutorialArena.ts)
  /** From the menu's Arena tile: the break window before wave 1, over the paused field. */
  const openArena = (closeMenu?: () => void): void => {
    const s = session;
    if (!s || mode !== 'field') return;
    const why = arenaBlocked(s.state);
    if (why) {
      openNote(host, ARENA_TITLE, why, resumeSoon);
      return;
    }
    arena = newArenaRun(s.battleSeed());
    // Arena mode first: closing the menu must not resume the field under the arena window.
    setMode('arena');
    worldScene?.pause();
    closeMenu?.();
    s.logLine(`The party enters the ${ARENA_TITLE}.`);
    showArenaBreak(s, null);
  };

  const showArenaBreak = (s: Session, result: ArenaAftermath | null): void => {
    const run = arena;
    if (!run) return;
    closeArenaBreak?.();
    closeArenaBreak = openArenaBreak(host, s, {
      run,
      result,
      onFight: () => fightArenaWave(),
      onParty: () => openParty(host, s),
      onShop: (shop) => openShop(host, s, shop),
      onLog: () => openLog(host, s, lastBattleLog),
      onLeave: () => leaveArena(),
    });
  };

  const fightArenaWave = (): void => {
    const s = session;
    const run = arena;
    if (!s || !run || mode !== 'arena') return;
    let battle: Battle;
    try {
      battle = startArenaWave(run, s.state.party, s.state.settings.difficulty, s.battleSeed(), supportTable(s.state.party, s.state));
    } catch (e) {
      toast(host, `The party cannot fight now: ${(e as Error).message}.`, 4000);
      return;
    }
    // The run is not held in the save: a reload during a wave goes back to the field, with the XP of the waves beaten.
    autosave();
    setMode('battle');
    closeArenaBreak?.();
    closeArenaBreak = null;
    currentBattle = battle;
    currentBattleId = ARENA_ID;
    ui.querySelectorAll(':scope > .scrim, :scope > .dlg').forEach((n) => n.remove());
    s.unlock(...battle.units.filter((u) => u.side !== 'haterades').map((u) => monsterEntryId(u.race)));
    startBattleScene(s, battle, ARENA_ID, `${ARENA_TITLE}: wave ${run.wave}`);
  };

  const endArenaWave = (s: Session, outcome: Outcome, b: Battle): void => {
    const run = arena ?? newArenaRun();
    const result = arenaAftermath(s.state, run, outcome, b);
    s.update((st) => replaceState(st, result.state));
    if (result.won) tut('battle:won');
    game.scene.remove('battle');
    ui.classList.remove('in-battle');
    wipe(ui, 'field', s.state.settings.battleSpeed);
    game.scene.wake('world');
    worldScene?.pause();
    if (result.won) {
      arena = result.run;
      setMode('arena');
      autosave();
      showArenaBreak(s, result);
      return;
    }
    arena = null;
    setMode('field');
    autosave();
    const { body, close } = openWindow(host, { title: 'Defeat', id: 'battle-result', modal: true });
    body.append(
      h('p.bad', {}, result.headline),
      ...result.lines.map((l) => h('p', {}, l)),
      h(
        'div.row',
        {},
        h('button', { onclick: () => openLog(host, s, lastBattleLog), 'data-testid': 'result-log' }, 'Battle log'),
        h('button.primary', { onclick: () => close(), 'data-testid': 'result-ok' }, 'Continue'),
      ),
    );
  };

  /** Leave after a wave (or before the first): back to the field where the party opened the menu. */
  const leaveArena = (): void => {
    const s = session;
    const run = arena;
    if (!s || !run || mode !== 'arena') return;
    arena = null;
    s.logLine(`The party leaves the ${ARENA_TITLE} after ${run.cleared} wave${run.cleared === 1 ? '' : 's'}.`);
    // Field mode first: when the window goes, syncPause resumes the field and autosaves.
    setMode('field');
    closeArenaBreak?.();
    closeArenaBreak = null;
    if (run.cleared) toast(host, `You leave the arena: ${run.cleared} wave${run.cleared === 1 ? '' : 's'} beaten, ${run.xpEach} XP each.`, 3500);
  };

  showTitle();
}
