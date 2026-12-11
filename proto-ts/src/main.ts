/**
 * FE-ELDORIA entry point: title screen -> party -> field -> battles, with menus as HTML over the canvas.
 * ?mode=battle opens the plain Gravewatch Ford battle from the rules core (with ?seed=N), as before.
 */
import Phaser from 'phaser';
import './ui/style.css';
import './ui/shell.css';
import './ui/codex.css';
import './ui/tutorial.css';
import './ui/characters.css';
import './ui/dialogue.css';
import { BattleScene, layoutFor, type BattleHooks } from './game/BattleScene';
import { WorldScene, type WorldHooks } from './game/WorldScene';
import { DEFAULT_SEED, newBattle } from './scenario';
import type { Battle, Outcome } from './rules/battle';
import { buildStory } from './story/load';
import { ensureWorldFlags, loadWorld, withWorldFlags } from './world/load';
import { afterBattle, spawnPos } from './world/field';
import { autoBattle } from './rules/ai';
import { Session, newGameState } from './rpg/session';
import type { GameState, Party, Settings } from './rpg/types';
import { localStore, load, loadSettings, newest, save, storeSettings } from './rpg/save';
import { applyBattleResult, canLevelUp, derive } from './rpg/character';
import { FIELD_BATTLES, startFieldBattle } from './rpg/battles';
import { VERAS_STALL } from './rpg/shop';
import { monsterEntryId, npcEntryId, placeEntryId } from './rpg/codex';
import type { TutorialEvent } from './rpg/tutorial';
import { h, openWindow, toast, type Host } from './ui/dom';
import { openTitle } from './ui/titleView';
import { openMenu } from './ui/menuView';
import { openSaves } from './ui/saveView';
import { applySettings, openSettings } from './ui/settingsView';
import { openJournal } from './ui/journalView';
import { openLog } from './ui/logView';
import { openCodex } from './ui/codexView';
import { askTutorial, restoreHint, tutorialEvent } from './ui/tutorialView';
import { openNewParty } from './ui/creatorView';
import { openParty } from './ui/partyView';
import { openShop } from './ui/shopView';
import { openRespec } from './ui/respecView';
import { openDialogue, openNote } from './ui/dialogueView';

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const layout = layoutFor(window.innerWidth, window.innerHeight);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#11121a',
  width: layout.w,
  height: layout.h,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 3 },
  render: { antialias: true },
});

if (params.get('mode') === 'battle') {
  game.scene.add('battle', BattleScene, true, { battle: newBattle(Number(seedParam ?? DEFAULT_SEED)), layout });
} else {
  boot();
}

type Mode = 'title' | 'field' | 'battle';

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
  let lastBattleLog: string[] = [];
  let stepsSinceSave = 0;
  let lastMap = '';
  let currentBattle: Battle | null = null;
  let currentBattleId = '';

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
    rest: () => rest(),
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
          onChange: (s) => applySettings(s),
        }),
    });
  };

  /** A throwaway session so the encyclopedia can open from the title screen. */
  const scratchSession = (): Session =>
    new Session(newGameState(story, { seed: 1, party: { mode: 'custom', members: [], bag: {} } }), story);

  // ------------------------------------------------------------ new game
  const newGame = (closeTitle: () => void): void => {
    const seed = seedParam ? Number(seedParam) : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    openNewParty(host, null, {
      seed,
      onDone: (party: Party) => {
        const start = world.maps.eldoria_market ? spawnPos(world.maps.eldoria_market) : undefined;
        const state = newGameState(story, { seed, party, start });
        state.settings = { ...loadSettings(store) };
        closeTitle();
        startGame(state, false);
      },
    });
  };

  // ------------------------------------------------------------ start or load a game
  const startGame = (state: GameState, loaded: boolean): void => {
    const s = new Session(state, story);
    session = s;
    ensureWorldFlags(s.state.story, world);
    applySettings(s.state.settings);
    s.unlock(placeEntryId(state.world.map));
    ui.replaceChildren();
    startField();
    if (loaded) {
      restoreHint(host, s);
      toast(host, `Welcome back. ${placeName(state.world.map)}.`);
    } else if (s.state.tutorial.status === 'unasked') {
      askTutorial(host, s, resumeSoon);
    }
    autosave();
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
          battle: (id) => startBattle(id),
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
          rest();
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
      const map = s.state.world.map;
      if (map !== lastMap) {
        lastMap = map;
        s.unlock(placeEntryId(map));
        autosave();
      } else if (++stepsSinceSave >= 25) {
        autosave();
      }
      resumeSoon();
    },
  });

  const startField = (): void => {
    if (!session) return;
    setMode('field');
    lastMap = session.state.world.map;
    if (game.scene.getScene('world')) game.scene.remove('world');
    game.scene.add('world', WorldScene, true, { session, hooks: fieldHooks(), world });
    worldScene = game.scene.getScene('world') as WorldScene;
  };

  const openStall = (): void => {
    if (!session) return;
    tut('world:shop-opened');
    openShop(host, session, VERAS_STALL);
  };

  const rest = (): void => {
    const s = session;
    if (!s) return;
    s.update((st) => {
      for (const m of st.party.members) m.hp = derive(m).hpMax;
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

  // ------------------------------------------------------------ menu
  const openGameMenu = (): void => {
    const s = session;
    if (!s) return;
    tut('menu:opened');
    openMenu(
      host,
      s,
      {
        party: () => openParty(host, s),
        codex: () => {
          tut('codex:opened');
          openCodex(host, s);
        },
        journal: () => openJournal(host, s, { npcName, placeName }),
        log: () => openLog(host, s, lastBattleLog),
        settings: () =>
          openSettings(host, s, {
            settings: s.state.settings,
            onChange: (next: Settings) => {
              s.update((st) => {
                st.settings = next;
              });
              applySettings(next);
              storeSettings(store, next);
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
    let battle: Battle;
    try {
      battle = startFieldBattle(battleId, s.state.party, s.state.settings.difficulty, s.battleSeed());
    } catch (e) {
      openNote(host, def.title, `The party cannot fight now: ${(e as Error).message}.`, resumeSoon);
      return;
    }
    autosave();
    setMode('battle');
    currentBattle = battle;
    currentBattleId = battleId;
    ui.querySelectorAll(':scope > .scrim, :scope > .dlg').forEach((n) => n.remove());
    s.unlock(...battle.units.filter((u) => u.side !== 'haterades').map((u) => monsterEntryId(u.race)));
    game.scene.sleep('world');
    if (game.scene.getScene('battle')) game.scene.remove('battle');
    const hooks: BattleHooks = {
      event: (name) => tut(name as TutorialEvent),
      end: (outcome, b) => endBattle(battleId, outcome, b),
    };
    const sideName = s.state.party.mode === 'haterades' ? 'The Haterades' : 'Your party';
    ui.classList.add('in-battle');
    game.scene.add('battle', BattleScene, true, { battle, layout, hooks, avoidAoO: s.state.settings.avoidAoO, sideName });
    tut('battle:started');
  };

  const endBattle = (battleId: string, outcome: Outcome, b: Battle): void => {
    const s = session;
    if (!s || mode !== 'battle' || currentBattle !== b) return;
    currentBattle = null;
    const won = outcome === 'haterades';
    const def = FIELD_BATTLES[battleId];
    lastBattleLog = b.log.map((l) => `Round ${l.round}: ${l.text}`);
    const lines: string[] = [];
    s.update((st) => {
      applyBattleResult(st.party, b.units);
      // Downed heroes are stabilized after the fight and wake with 1 hit point (decision D-014).
      for (const m of st.party.members) m.hp = Math.max(1, m.hp);
      if (won) {
        st.victories[battleId] = (st.victories[battleId] ?? 0) + 1;
        for (const m of st.party.members) m.xp += def.xpEach;
      }
    });
    if (won) {
      tut('battle:won');
      s.addGold(def.gold, `${def.title} victory`);
      afterBattle(s, world, battleId, true);
      lines.push(`Each hero gains ${def.xpEach} XP.`, `The party finds ${def.gold} gp on the riverbank.`);
      const ready = s.state.party.members.filter((m) => canLevelUp(m)).map((m) => m.name.split(' ')[0]);
      if (ready.length) lines.push(`Ready to level up: ${ready.join(', ')}. Open the menu, then Party.`);
    } else {
      lines.push('The party pulls back across the river and wakes on the bank, hurt but alive.', 'Rest at a camp before you try again.');
    }
    s.logLine(`${def.title}: ${won ? 'victory' : 'defeat'} in round ${b.round}.`);
    game.scene.remove('battle');
    ui.classList.remove('in-battle');
    setMode('field');
    game.scene.wake('world');
    autosave();
    const { body, close } = openWindow(host, { title: won ? 'Victory' : 'Defeat', id: 'battle-result', modal: true });
    body.append(
      h('p', { class: won ? 'good' : 'bad' }, won ? `${def.title} is clear.` : `The fight at ${def.title} is lost.`),
      ...lines.map((l) => h('p', {}, l)),
      h(
        'div.row',
        {},
        h('button', { onclick: () => openLog(host, s, lastBattleLog), 'data-testid': 'result-log' }, 'Battle log'),
        h('button.primary', { onclick: () => close(), 'data-testid': 'result-ok' }, 'Continue'),
      ),
    );
    worldScene?.pause();
  };

  showTitle();
}
