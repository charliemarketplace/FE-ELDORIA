# Saves

The save system writes the whole `GameState` as JSON into a slot in the browser's localStorage, reads it back,
upgrades and repairs old or hand-edited saves, and exports and imports save files. Settings are also stored outside
any game, so the title screen and a new game use them. All save logic is pure TypeScript in `src/rpg/save.ts`. Only
`localStore()` touches the browser, and it takes its `Storage` as an argument so tests can pass a fake.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/src/rpg/save.ts](../proto-ts/src/rpg/save.ts) | Slots, stores, `save`, `load`, `list`, `newest`, `remove`, `exportSave`, `importSave`, `readEnvelope`, `upgrade`, `repair`, `shapeProblems`, settings storage (`normalizeSettings`, `loadSettings`, `storeSettings`). |
| [../proto-ts/src/rpg/types.ts](../proto-ts/src/rpg/types.ts) | `GameState`, `SAVE_VERSION`, `SaveMeta`, `Settings`, `DEFAULT_SETTINGS`. |
| [../proto-ts/src/rpg/session.ts](../proto-ts/src/rpg/session.ts) | `newGameState` (a fresh state), `Session` (the live game: `update`, `d20`, `battleSeed`, `addGold`, `unlock`, `logLine`). |
| [../proto-ts/src/main.ts](../proto-ts/src/main.ts) | The store (`localStore()`), `autosave`, the play-time clock, Continue, `startGame`, `begin` (what runs after a load). |
| [../proto-ts/src/ui/saveView.ts](../proto-ts/src/ui/saveView.ts) | `openSaves`: the save and load window, export and import. |
| [../proto-ts/src/ui/settingsView.ts](../proto-ts/src/ui/settingsView.ts) | `openSettings`, which calls `storeSettings`. |
| [../proto-ts/src/rpg/battles.ts](../proto-ts/src/rpg/battles.ts) | `holdBattle`, `pendingBattle`, `releaseBattle`: the battle a save was made just before. |
| [../proto-ts/src/story/engine.ts](../proto-ts/src/story/engine.ts) | `fillDefaults`: story flags and quests added since a save get their defaults on load. |
| [../proto-ts/src/world/load.ts](../proto-ts/src/world/load.ts) | `ensureWorldFlags`: world flags added since a save get their defaults on load. |
| [../proto-ts/src/game/spellBook.ts](../proto-ts/src/game/spellBook.ts) | `cleanPrefs`: cleans a hero's saved spell picker prefs on load. |
| [../proto-ts/src/rpg/prologue.ts](../proto-ts/src/rpg/prologue.ts) | `validPrologue`: checks a saved new-game opening. |
| [../proto-ts/tests/save.test.ts](../proto-ts/tests/save.test.ts), [settings.test.ts](../proto-ts/tests/settings.test.ts), [duel-save.test.ts](../proto-ts/tests/duel-save.test.ts) | Unit tests. See [Tests](#tests). |

## How it works

### Envelope and version

A slot and an exported file hold the same JSON envelope (D-070):

```json
{ "game": "fe-eldoria", "version": 1, "savedAt": "2026-12-11T10:00:00.000Z", "state": { } }
```

- `game` is `GAME_ID` = `fe-eldoria`.
- `version` is the state's `version`. A new game gets `SAVE_VERSION` (now 1) from `newGameState`.
- `savedAt` is an ISO time from a clock function. Pure code never reads the time itself: views pass
  `() => new Date().toISOString()` (D-072).
- `state` is the full `GameState`.

`readEnvelope(text)` reads both slots and files and throws a plain message for each kind of bad text: not JSON, no
`game` header, another game, no version, a newer version than the game reads.

### Slots and storage keys

`SLOTS` is `['auto', 'slot1', 'slot2', 'slot3']`. `slotLabel` names them "Autosave", "Slot 1", "Slot 2", "Slot 3".

| localStorage key | What it holds |
| --- | --- |
| `fe-eldoria:save:auto` | The autosave envelope. |
| `fe-eldoria:save:slot1` to `fe-eldoria:save:slot3` | Hand saves. |
| `fe-eldoria:settings` | Settings outside any game, as JSON. |
| `fe-eldoria:probe` | Read once (never written) to test that storage works. |

A `SaveStore` has `get`, `set`, `remove`, `keys` and an optional `note`. The store keys are `save:<slot>` and
`settings`. `localStore()` adds the prefix `fe-eldoria:` and hides it in `keys()` (D-071). `memoryStore()` keeps keys
in a `Map` for tests.

When localStorage cannot be opened (private mode, blocked storage), `localStore()` returns a memory store with a
`note` that says saves last until the page closes (D-074). The save window shows the note. A full store makes `set`
throw "The browser has no room left for this save..." (`QuotaExceededError`).

### Save, load and list

- `save(store, slot, state, clock)` writes a JSON copy and returns a `SaveResult` with the `SaveMeta`, the size in
  bytes and a `warning` when the save is over `BIG_SAVE_BYTES` (1 MB).
- `load(store, slot)` returns the upgraded and repaired `GameState`, or throws "Slot 1 is empty." or "Slot 1 could not
  be read. <reason>".
- `list(store, place?)` returns one `SlotInfo` for each slot, in slot order: `meta` is null for an empty slot,
  `error` is set for a damaged one (D-073).
- `newest(store)` returns the slot with the latest `savedAt`, or null. The title screen's Continue loads it.
- `remove`, `putText` (copy a checked text into a slot) and `slotText` (the raw text, for export) work on one slot.

`metaOf` builds the `SaveMeta` the save window shows: place (`placeName` turns `eldoria_market` into "Eldoria
Market"), hero names, highest level, gold (`story.flags.gold`) and play time.

### Export and import

`openSaves(host, session, store, opts)` is the save window. `opts.mode` is `save` or `load`. The Menu has Save and
Load tiles. The title screen has Load.

- Save mode shows the autosave card read-only (D-080). Load mode can load any good slot. A damaged slot shows the
  reason and a Delete button.
- "Export this game" downloads `exportSave(session.state, clock)`. Export on a slot card downloads `slotText`. The
  file name is `fe-eldoria-<what>-<date>-<time>.json`.
- "Import a file" reads a file with `importSave`, shows its party, gold and play time, then offers "Load it now" or
  "Copy to Slot N" (D-079).

`exportSave` writes the same envelope with an indent of 1, so a person can read and edit the file.

### Upgrade and repair on load

Every read goes through `upgrade(raw)`, in this order:

1. Copy the state through JSON, so the loaded state shares no objects with anything else.
2. Read `version`. A state with no version is version 0. A version above `SAVE_VERSION` throws.
3. Run each step in `UPGRADES` from that version up to `SAVE_VERSION`. `UPGRADES[n]` turns a version n state into
   version n + 1 (D-077). The only step now is `0`, which adds an empty `victories`.
4. `normalizeSettings(s.settings)`: missing or bad settings get their defaults, unknown fields are dropped.
5. `repair(s)` fixes what it can (D-021):
   - missing story lists (`cutscenes`, `offers`, `battles`, `mapActions`, `party`) become `[]`, missing
     `story.skills` becomes `{}`;
   - missing queue marks `story.shown` are set to the end of each queue, so an old save replays no cutscene or choice;
     a mark that is not a number is set the same way, and a number is cut to a whole number inside its list (D-310);
   - a missing `story.made` (the choices made) is rebuilt from the log's `Choice:` lines; entries that are not
     `{ choice, option }` strings are dropped (D-313);
   - a `pendingBattle` that is not a string is dropped;
   - `campedSinceFight` or `restHintShown` that is not `true` is dropped;
   - missing tutorial fields get defaults, an unknown tutorial status becomes `done`;
   - `scrollWeb` in the bag becomes `scrollAcidArrow`, added to any count already there (D-338: Web left the game);
   - bag items not in `ITEMS` (or with a count that is not a number) are dropped;
   - a hero colour that is not plain `#hex` becomes `#888888` (colours go into style attributes), an unknown shape
     becomes `circle`, an `art` slug with other characters than `a-z`, `0-9` and `-` is dropped;
   - a hero's `spellPicker` is cleaned with `cleanPrefs` or dropped (D-286);
   - a hero's `spentSpells` keeps only whole positive counts for known spell keys, or is dropped (D-292). No record
     means full spells, so an old save loads with every spell ready. A spent `web` key is no longer a known spell, so
     it is dropped (D-338).
     Class ability keys (`ability:rage`, `ability:smite`, `ability:turnUndead`, `ability:music`) count up to 99;
     `ability:layOnHands` counts hit points, up to 999 (D-322, D-323);
   - a ranger's `favoredEnemies` keeps only known kinds (`FAVORED_KINDS`), each once, five at most, or is dropped
     (D-324). No record means the game's pick.
   - `runes` (D-346) keeps a slot record only when its item is a weapon and its `plus` is 1 to 3; effects keep known
     runes, each once, up to a total bonus of 3; a bane needs a kind from `BANE_KINDS`; a name is cut to 20 characters.
6. `shapeProblems(s)` checks what repair cannot fix and names each broken part: numbers (`version`, `seed`, `rolls`,
   `playSeconds`), the party (each hero's id, name, race, class, level, HP, scores, gear, skills, feats), story
   state, world position, `npcs`, `codex`, `tutorial`, `log`, `victories` and the opening (`validPrologue`).
   Any problem throws "The save is damaged: ...". A save that fails sends the player back to the title with the
   reason.

After a load, `main.ts` `begin` runs more repair that needs the story and world data (D-023):

- `ensureWorldFlags` and `fillDefaults`: flags and quests added since the save get their defaults.
- `Session.update` refreshes `story.party` and `story.skills` from the party.
- A save with `pendingBattle` set goes straight back into that battle (D-145, D-148). A save with `prologue` set goes
  back to the opening.

### Autosave

`main.ts` `autosave()` saves to the `auto` slot. A failure shows the toast "Autosave failed: <reason>" and the game
goes on. It runs (D-016, D-022):

| When | Where in `main.ts` |
| --- | --- |
| The last window over the field closes (buys, level-ups, choices, rebuilds). | `syncPause` |
| The field map changes, and every 25 steps on one map. | the world scene's `moved` hook |
| A game starts or loads (after `begin` sets things up), the opening goes on, training is skipped, classes are picked. | `begin`, `runPrologue`, `openClasses` |
| A chest is opened. | the field object handler, `case 'chest'` |
| Just before a field battle, after `holdBattle` and before the battle seed is drawn. | `startBattle` |
| After a field battle ends. | `endBattle` |
| Before an arena wave, and after it is won or lost. | `fightArenaWave`, `endArenaWave` |
| Quit to the title, and the end screen's "title" button. | the menu's `quit`, the `openEnd` call |
| The test hook `window.__eldoria.rest`. | `rest` |

The autosave before a battle comes before the seed, so a reload rebuilds the same battle with the same rolls.
`Session.d20` and `Session.battleSeed` derive each seed from `state.seed` and the `state.rolls` counter, and both are
in the save.

### Play time

`state.playSeconds` goes up by 1 each second while a game is running and the tab is visible.

### Settings

`Settings` live in two places:

- `fe-eldoria:settings`: settings outside any game. The title screen's Settings window edits them.
  `loadSettings(store)` reads them (defaults when missing or bad). `storeSettings(store, s)` writes them.
- `GameState.settings`: the settings of one game. A new game copies them from `loadSettings(store)`.

Changes in a game (Menu Settings, the battle speed, the fight view) update `state.settings` and call
`storeSettings`, so the next new game starts with them too. A loaded save applies its own `state.settings` and does
not write them to `fe-eldoria:settings`.

`normalizeSettings` keeps only known values: `uiMode`, `fightView`, `screen`, `controls`, `confirmMoves`, `avoidAoO`,
`textScale` (1, 1.25 or 1.5), `reducedMotion`, `highContrast`, `difficulty`, `tips`, `battleSpeed`, `leftHand`.
Everything else gets its `DEFAULT_SETTINGS` value. See [ui-and-controls.md](ui-and-controls.md).

### What is saved and what is not

Saved (every field of `GameState`):

| Field | What it holds |
| --- | --- |
| `version`, `seed`, `rolls` | Save version, the run seed, the roll counter. |
| `party` | Mode, heroes (with current HP, spell uses spent since the last rest, gear and spell picker prefs), the bag. Gold is the story flag `gold` (D-005). |
| `story` | Flags, quests, party tags, party skills, cutscenes, offers, battles and map actions queued, the queue marks (`shown`) and the choices made (`made`). |
| `world` | Map id, x, y, facing. |
| `npcs`, `codex`, `tutorial`, `settings`, `log` (last 200 lines), `playSeconds`, `victories` | NPC memory, unlocked Encyclopedia entries, tutorial state, settings, the out-of-battle log, play time, battles won by id. |
| `prologue?` | The new-game opening, while it runs. |
| `camp?` | Removed (D-350): camp bonds and talks seen. `repair` drops it from an older save. |
| `pendingBattle?` | The field battle the save was made just before. |
| `campedSinceFight?`, `restHintShown?` | Rest marks ([classes-and-party.md](classes-and-party.md)). |

Not saved:

- The battle in progress. The save holds only its id (`pendingBattle`). The battle is rebuilt from the seed.
- The Tutorial Arena run (`ArenaRun`, held in `main.ts`). A reload during a run goes back to the field, with the XP of
  the waves already beaten.
- The last battle log, open windows, the field pause and the step counter.

## Data shape

`SaveEnvelope` in `src/rpg/save.ts` and `GameState` in `src/rpg/types.ts` (comments shortened):

```ts
export interface SaveEnvelope {
  game: string;
  version: number;
  savedAt: string;
  state: GameState;
}

export interface GameState {
  prologue?: Prologue;
  camp?: { bonds: Record<string, number>; seen: string[] };
  /** Save schema version. Bump and add an upgrade step in src/rpg/save.ts when this shape changes. */
  version: number;
  seed: number;
  rolls: number;
  party: Party;
  story: StoryState;
  world: WorldPos;
  npcs: Record<string, NpcMemory>;
  codex: string[];
  tutorial: TutorialState;
  settings: Settings;
  log: string[];
  playSeconds: number;
  victories: Record<string, number>;
  pendingBattle?: string;
  campedSinceFight?: true;
  restHintShown?: true;
}

export const SAVE_VERSION = 1;
```

Example: the test game in `tests/save.test.ts` (functions `hero` and `game`). It is a real `GameState` built with
`newGameState`, and the tests write it with the envelope header `{ game: 'fe-eldoria', version: SAVE_VERSION, savedAt:
T1, state: s }`.

```ts
function hero(id: string, name: string, level: number): Character {
  return {
    id, name, race: 'human', cls: 'fighter', level, xp: 0,
    base: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 },
    method: 'pointBuy', ranks: { climb: 4 }, feats: ['powerAttack'], equipment: { weapon: 'longsword', armor: 'chainmail' },
    role: 'lead', look: { color: '#c44', shape: 'circle' }, hp: 12, respecs: 0,
  };
}

function game(seed = 7): GameState {
  return newGameState(story, { seed, party: { mode: 'custom', members: [hero('a', 'Ada', 3), hero('b', 'Bram', 5)], bag: { potionCureLight: 2 } } });
}
```

## How to add a new saved field

Use an optional field when an old save can load without it. This is the usual case and needs no version bump
(D-146 is the model).

1. Add the field to `GameState` in `src/rpg/types.ts` as optional (`name?: Type`). Write a doc comment that says
   "Absent in older saves." Put it on the object that owns it (for a hero, `Character`).
2. Read it with a default where the game uses it (`state.name ?? defaultValue`). Never assume it is there.
3. In `repair` in `src/rpg/save.ts`, drop or fix a value of the wrong type. A save file can be edited by hand.
   Never put text from a save into HTML or a style attribute without a check (see the hero colour rule).
4. When a broken value must stop the load, add a check to `shapeProblems` that names the part in plain words.
5. Clear the field where its meaning ends (for example `releaseBattle` deletes `pendingBattle`).
6. In `tests/save.test.ts`, add a test that a save without the field loads, a save with a bad value is repaired,
   and a save with the field comes back equal after `save` and `load`.
7. Run `npx vitest run tests/save.test.ts` in `proto-ts/`.

Bump the version only when the shape of an existing field changes (a rename, a new required field, a new meaning):

1. Add 1 to `SAVE_VERSION` in `src/rpg/types.ts`.
2. Add one step to `UPGRADES` in `src/rpg/save.ts`, keyed by the old version. The step changes a version n state
   into version n + 1. It must not throw on a state that already has the new shape.
3. Add a test in the `upgrade` block of `tests/save.test.ts`: build a state of the old version, call `upgrade`, check
   the new shape and `version`.
4. Add a decision row to `docs/decisions.md`.
5. Run `npx vitest run` in `proto-ts/`.

A new story flag or quest needs no save change: `fillDefaults` gives it its default on load (D-023). A new setting
needs a line in `normalizeSettings` and a value in `DEFAULT_SETTINGS`.

## Tests

Run from `proto-ts/`: `npx vitest run tests/save.test.ts tests/settings.test.ts tests/duel-save.test.ts`.

| Test file | What it checks |
| --- | --- |
| `tests/save.test.ts` | Save and load give an equal, separate copy; a played game comes back exactly; `list`, `newest`, `remove`; damaged and empty slots; the 1 MB warning; export and import, with a reason for each bad file; missing settings; upgrade from version 0 and from no version; no downgrade; the local store prefix, a full store, the memory fallback; `formatPlayTime`; `repair` and the hero checks. |
| `tests/settings.test.ts` | Default settings, the settings key, repair of bad values, battle speed (D-225) and left-hand layout (D-227) through a store and a load. |
| `tests/duel-save.test.ts` | A reload during the market fight resumes it once; any held field battle resumes; a missing or unknown one is ignored; an old save without the field loads. |
| `tests/rest.test.ts` | Repair of the rest marks. |
| `tests/prologue.test.ts` | A reload during the opening. |

Browser scripts that run in CI (`.github/workflows/proto-ts.yml`) and read or use saves:

- `scripts/browser-smoke.mjs`: quit and Continue.
- `scripts/browser-prologue.mjs`: a reload during the opening.
- `scripts/browser-duel-reload.mjs`: reads `pendingBattle` from `fe-eldoria:save:auto` and reloads mid-fight.
- `scripts/browser-default-squad.mjs`: reads the party from `fe-eldoria:save:auto`.
- `scripts/browser-owl-camp.mjs`: Continue after a reload.
- `scripts/browser-ci.mjs` (`prepareContext`): writes `battleSpeed` into `fe-eldoria:settings` before each script.

No browser script opens the save window, exports or imports. See [testing.md](testing.md).

## Known gaps

- The arena run is not saved (see above).
- `memberProblem` accepts hero levels 1 to 20, but `MAX_LEVEL` is 10.
- Item ids in a hero's `equipment` are not checked on load. Only bag ids are.
- `camp` is not checked by `repair` or `shapeProblems`.
- There are three hand slots and one autosave. The number is fixed in `SLOTS`.
- A loaded save uses its own settings. A player who changed settings on the title screen sees them replaced by the
  save's settings until they change them again in the game.
- No browser script covers the save window, export or import.

## Related

- [classes-and-party.md](classes-and-party.md), [enemies.md](enemies.md), [story.md](story.md),
  [field-map.md](field-map.md), [ui-and-controls.md](ui-and-controls.md), [testing.md](testing.md).
- Decisions: D-005, D-016, D-021, D-022, D-023, D-070, D-071, D-072, D-073, D-074, D-077, D-079, D-080, D-145,
  D-146, D-147, D-148, D-225, D-227, D-286, D-292.
