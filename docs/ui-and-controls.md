# UI and controls

The player sees two layers. The Phaser canvas draws the field map and the battle map. HTML over the canvas
draws every menu, window, talk box, cutscene, the on-screen game pad and the battle's info boxes (D-003).
The game plays by the pad alone: a cross d-pad, A, B, L, R and Start. A tap or a click on the screen is an
extra way in, never the only one (D-289). A keyboard drives the same actions on a desktop. This doc covers
the screen layouts, the pad, the keys, the battle HUD, the menu windows, the settings and the test hooks.

For how to run the game, see the [README](../README.md). For code rules, see
[CONTRIBUTING.md](../CONTRIBUTING.md).

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/src/main.ts](../proto-ts/src/main.ts) | Boot, the `#ui` layer, the four modes (`title`, `field`, `battle`, `arena`), scene start and stop, field pause, autosave, `window.__eldoria` test hooks. |
| [../proto-ts/src/ui/dom.ts](../proto-ts/src/ui/dom.ts) | `h()` element builder, `Host`, `openWindow()` with `WindowOpts`, `clear()`, `toast()`. Every window uses it. |
| [../proto-ts/src/ui/gbaPad.ts](../proto-ts/src/ui/gbaPad.ts) | The on-screen pad: `PadKind`, `PadField`, `PadShortcut`, `setPadLayout()`, `setPadField()`, `pushPadField()`, `setPadHint()`, `setPadShortcutLabel()`, `battleDeckCss()`, `padKind()`, `CONFIRM_MS`. |
| [../proto-ts/src/ui/pad.css](../proto-ts/src/ui/pad.css) | Pad look and the four pad layouts, the battle deck grid, the cursor ring `.pad-cur`, room for windows (`--pad-b`, `--pad-x`). |
| [../proto-ts/src/ui/padNav.ts](../proto-ts/src/ui/padNav.ts) | `spatialNext()`: which control the d-pad cursor goes to in a window (D-260). No DOM. |
| [../proto-ts/src/world/camera.ts](../proto-ts/src/world/camera.ts) | `controlsLayout()` (which pad layout), `fieldGameSize()`, `fieldView()`, `DECK_CSS`, `WING_CSS`, `ControlsPref`. |
| [../proto-ts/src/game/layout.ts](../proto-ts/src/game/layout.ts) | `layoutFor()`: the battle layout (`desktop`, `portrait`, `landscape`), `Layout`, `PORTRAIT_INFO_H`, `TILE`. No Phaser. |
| [../proto-ts/src/game/battleUx.ts](../proto-ts/src/game/battleUx.ts) | Battle HUD geometry: `phoneHud()`, `deskHud()`, `COMMANDS`, `ACTION`, `MORE`, `PHONE_MIN_TEXT`, `frameUnits()`, `damagePopup()`. No Phaser, no DOM. |
| [../proto-ts/src/game/actionBar.ts](../proto-ts/src/game/actionBar.ts) | The action bar (D-257): `Act`, `heroActs()`, `nextAct()`, `actLabel()`, `backStep()` (what B does, D-262), `nextTarget()` (what R does, D-270). |
| [../proto-ts/src/game/squareMenu.ts](../proto-ts/src/game/squareMenu.ts) | The square menu (D-271, D-284): `squareMenu()`, `mapMenu()`, `attackOn()`, `MenuItem`, `MenuId`. |
| [../proto-ts/src/game/battleScreens.ts](../proto-ts/src/game/battleScreens.ts) | The map menu screens (D-277): `unitRows()`, `statusLines()`, `equipRows()`, `rollLine()`, `SPEEDS`, `nextSpeed()`. |
| [../proto-ts/src/game/forecastCard.ts](../proto-ts/src/game/forecastCard.ts) | The two-sided forecast card (D-276): `duel()`, `critPct()`, `bestReply()`. |
| [../proto-ts/src/game/juice.ts](../proto-ts/src/game/juice.ts) | `cursorKey()` (battle keys), `cursorStep()`, `rushSpeed()`, `pointVerb()`, the round banner and shake rules (D-254). |
| [../proto-ts/src/game/hidpi.ts](../proto-ts/src/game/hidpi.ts) | `hiDpiCanvas()`, `textResolution()`, `crispTexture()`, `canvasScale()`: a sharp canvas on high-density screens. |
| [../proto-ts/src/game/BattleScene.ts](../proto-ts/src/game/BattleScene.ts) | Draws the battle and binds the pad, keys and taps to the helpers above. Sets `window.__proto`. |
| [../proto-ts/src/game/WorldScene.ts](../proto-ts/src/game/WorldScene.ts) | Draws the field, binds the pad and keys for walking. Sets `window.__world`. |
| [../proto-ts/src/ui/titleView.ts](../proto-ts/src/ui/titleView.ts) | Title screen: `openTitle()`, `TitleOpts`. |
| [../proto-ts/src/ui/menuView.ts](../proto-ts/src/ui/menuView.ts) | The game menu: `openMenu()`, `MenuActions`, the `TILES` list. |
| [../proto-ts/src/ui/partyView.ts](../proto-ts/src/ui/partyView.ts) | Party window, hero sheets, paper doll equip (D-259), level up: `openParty()`, `token()`. |
| [../proto-ts/src/ui/settingsView.ts](../proto-ts/src/ui/settingsView.ts) | Settings window: `openSettings()`, `applySettings()`, `settingsStyle()`, `CONTROLS_TEXT`, `BATTLE_SPEED_TEXT`, `DIFFICULTY_TEXT`, `TEXT_SIZES`. |
| [../proto-ts/src/ui/wipe.ts](../proto-ts/src/ui/wipe.ts), [../proto-ts/src/ui/motion.css](../proto-ts/src/ui/motion.css) | Screen wipe into and out of a battle, window and button motion (D-255). |
| [../proto-ts/src/ui/style.css](../proto-ts/src/ui/style.css) | `#ui` layer, colours, `--scale`, `--font`, the type scale `--fs-xs` to `--fs-xl` (D-258), `.scrim`, `.win`. |
| [../proto-ts/src/ui/battle.css](../proto-ts/src/ui/battle.css) | HTML parts of a battle: square menu `.b-menu`, info boxes `.b-info`, forecast card, roll line, spellbook, battle windows. |
| [../proto-ts/src/rpg/types.ts](../proto-ts/src/rpg/types.ts) | `Settings`, `DEFAULT_SETTINGS`, `BattleSpeed`, `animMs()`. |
| [../proto-ts/src/rpg/save.ts](../proto-ts/src/rpg/save.ts) | `normalizeSettings()`, `loadSettings()`, `storeSettings()`, `localStore()`. |
| [../proto-ts/src/data/codex/controls.ts](../proto-ts/src/data/codex/controls.ts) | The Encyclopedia's "controls" entries that tell the player what each button does. |
| [../proto-ts/scripts/browser-pad-only.mjs](../proto-ts/scripts/browser-pad-only.mjs) | Browser check that the whole game plays by pad buttons only (D-289). |

## How it works

### The two layers and the boot flow (D-003, D-013)

1. `main.ts` makes one `Phaser.Game` on the `#game` element. With WebGL it passes the canvas from
   `hiDpiCanvas()`. `?mode=battle` adds only `BattleScene` with the plain prototype battle and stops there.
2. Otherwise `boot()` adds `<div id="ui">` to the body. `Host` is `{ root: ui }`. Every view gets this host.
3. `setMode(m)` writes `ui.dataset.mode`. The values are `title`, `field`, `battle` and `arena` (the arena
   break window over the paused field). CSS reads `#ui[data-mode=...]` to place the pad and windows.
4. `showTitle()` removes both scenes, clears `#ui` and calls `openTitle()`. On a touch screen `titlePad()`
   shows the pad on the title screen (D-289).
5. `startField()` adds `WorldScene`. `startBattle()` autosaves, builds the `Battle`, then
   `startBattleScene()` sleeps the field, adds `BattleScene` and runs `wipe()`. `endBattle()` removes the
   battle scene, wakes the field and opens the `battle-result` window. Only one canvas exists at a time.
6. A `MutationObserver` on `#ui` calls `syncPause()`. Any `:scope > .scrim` or `:scope > .dlg` child pauses the
   field. When the last one goes, the field resumes, autosaves and runs `afterOverlays()` (D-015, D-022).

### Windows (src/ui/dom.ts)

- `openWindow(host, { title, id, onClose, wide, modal })` adds `div.scrim > section.win` to `#ui`. `id` becomes
  the `data-testid` of the window, and `<id>-close` is the test id of the close button.
- Escape closes the top window only. It does not close a `modal` window, and it does not close a window
  under a dialogue box (D-020).
- A talk box is `section.dlg` (src/ui/dialogueView.ts), not a `.scrim`. The pad and the field pause treat both
  the same.
- `toast(host, text, ms)` shows a short status line.

### The pad (src/ui/gbaPad.ts)

The pad is one HTML element, `div.gba-pad`, kept in `#ui`. `ensure()` builds it once. It has the cross
(`pad-up`, `pad-down`, `pad-left`, `pad-right`), A (`btn-a`), B (`btn-b`), L (`btn-l`), R (`btn-r`), Start
(`btn-menu`), a desk Menu button (`btn-menu-desk`), the context line (`pad-hint`) and the shortcut strip
(`pad-sc-<id>`). Pad buttons have `tabindex="-1"`, so they never take focus.

Layouts (`PadKind`), picked by `controlsLayout(W, H, touch, pref)` in src/world/camera.ts:

| Kind | When (`controls` setting `auto`) | Look |
| --- | --- | --- |
| `deck` | Touch and portrait. Also `split` on any portrait screen or on a desktop. | Split screen like a DS. Map on top, pad below. Field deck is 236 css px (`DECK_CSS`). |
| `wings` | `split` on a landscape touch screen. | A pad column each side of the map, 164 css px each (`WING_CSS`). |
| `side` | Touch and landscape. Also `over` on any screen. | The pad floats over the map corners. |
| `desk` | No touch. | Only a Menu button in the top right. Keyboard play. Hidden in a battle. |

`setPadLayout(kind)` sets the class and writes `--pad-b` (deck height) and `--pad-x` (side column width) on
`#ui`. Windows in `field`, `arena`, `battle` and `title` mode pad themselves by these values, so a window never
sits under the pad (pad.css, "windows over the field leave the pad uncovered").

What a press does. `overlay(root)` finds the top `.dlg`, `.scrim` or `.title-screen`:

| Button | A window, talk or title screen is on top | No window: the field (`WorldScene`) | No window: a battle (`BattleScene`) |
| --- | --- | --- | --- |
| Cross | Moves the cursor to the control that lies that way (`spatialNext`, D-260). Held: repeats (340 ms, then every 150 ms). Left and right step a `<select>`. | Walks. | Moves the yellow cursor one square. In the square menu, moves the pick. |
| A | Presses the control under the cursor. Steps a `<select>`. In a talk with no answers, sends Enter. | Talk, read, open, use. | `cursorCmd('act')`: confirm a preview, preview the attack on a foe (`foePreview()`, D-356), preview a walk (D-284), or open the square menu. |
| B | Sends Escape: closes the window or talk. | Held: the party walks faster. The only hold left (D-289). | `cancel()`: close the menu, drop the preview; with nothing to clear, the first B arms the undo and a second B within 3 s undoes (`undoPress()`, D-262, D-356). |
| L | Nothing. | Not shown on the field. | Turns the action on the bar, in every state; the forecast follows (D-270, D-356). |
| R | Nothing. | Not shown on the field. | Puts the cursor on the next foe in reach, nearest first, with its forecast (`pickTarget()`, `targetPool()`, D-270, D-356). |
| Start | Closes a window (Escape). In a cutscene, skips to the next choice or the end (D-287). | Opens the game menu. | `pressStart()`: Go round on a risky move (D-264); on an attack preview, the foe's menu; else the hero's own menu (D-356). |

Rules that keep the pad safe to use:

- The cursor stops are every visible focusable control in the window. Answers (`.dlg-opt`,
  `cutscene-choice-*`) come first when they show. Text boxes are left out, so a phone keyboard never opens
  (D-289). A control with `data-pad="off"` is left out too, for example the cutscene Skip (D-287).
- `.pad-cur` marks the control under the cursor with a gold ring, because a browser hides its own focus
  ring after a tap (D-256). `onFocusIn` marks the first button of a new window at once.
- `PRESSABLE` lists what A clicks: buttons, links and the roles `button`, `radio`, `switch`, `tab`,
  `option`, `checkbox`.
- A quick second A on answers that just appeared only shows the cursor. The next A picks. This stops a
  thumb that is still pressing A from picking an answer by accident.
- When a window redraws itself after A (Settings), the cursor goes back to the control with the same
  `data-testid` (D-289).

Who gets the presses. `setPadField(field)` sets the `PadField` that gets presses while no window is open.
`WorldScene` sets its field in `create()`. `BattleScene` calls `pushPadField()`, which returns a function that
gives the pad back to the field when the battle ends. The battle's spellbook pushes its own field on top in
the same way.

### Shortcuts and the two-tap End turn (D-275, D-278, D-288)

On a portrait phone in a battle (`deck`), `BattleScene.shortcuts()` gives three shortcuts: `aux`, `end` and
`speed`. The strip is at the top of the deck, between L and R (D-280).

- `end` has `confirm: 'Tap again to end turn'`. The first tap arms it: the button turns gold, pulses and shows
  that text. A second tap within `CONFIRM_MS` (3000 ms) runs `endPlayerTurn()`. A second tap sooner than
  150 ms is the same touch and does nothing. Any other press, a tap elsewhere, a key or the time running out
  disarms it (D-288). This replaced the 0.7 s hold of D-278.
- `aux` runs `auxShortcut()` (D-357): it switches the group on the bar. On a spell it reads Weapon and puts a weapon on; on a weapon it reads Spells for a hero with spells and puts a starred spell on; a hero with no spells gets Weapon, which steps to the next weapon. `auxLabel()` names it. The forecast box (ring row) follows.
- `speed` runs `cycleSpeed()`: Normal, Fast, Instant, and back (D-277). It works on the foes' turn too.
- In the spellbook the strip holds `star`, `filter` and `sort` instead.

On other layouts there is no strip. End turn is the HUD button `end`, or the square menu on the hero's own
square, or the map menu.

### The battle screen (layout.ts, battleUx.ts)

`layoutFor(winW, winH, deckCss)` picks one of three layouts. `main.ts` passes `battleDeckCss()`, which is the
deck's height when the pad is a `deck` and `#ui` is in `battle` mode, else 0.

| Layout | Condition | Shape |
| --- | --- | --- |
| `landscape` | Aspect over 1.3 and window under 600 css px high. | Game 400 high. Map left, HUD panel 360 wide on the right. Pad cross and A, B over the map corners. |
| `desktop` | Aspect 0.8 or more. | `deskLayout()` tries the HUD on the right and under the map, and keeps the one that shows squares bigger. Scale 1 up to 1440 x 900, at most 1.6. |
| `portrait` with deck | Aspect under 0.8 and `deckCss > 0`. | Game 320 to 480 wide. Map on top, info panel `PORTRAIT_INFO_H` (90) under it, the HTML pad deck at the bottom. No canvas buttons. |
| `portrait` without deck | Aspect under 0.8, pad not a deck (`over` setting). | Full phone HUD (362 to 380 game px) with canvas buttons, pad over the map corners. |

The portrait info panel has five short rows: portrait, name, round and turn; class, level, HP, AC, speed; the HP
bar; actions left and conditions; one hint or warning line (D-279). The deck's context line says what three of A, B, L,
R do now (`writePadHint()`, `padHintParts()`, D-356); it names no weapon or spell, the ring row does (D-357). The ring row sits under the forecast card (D-361): `placeRing()` puts it right under a card at the top of the map, and at the foot of the map under a low card, in the place of the Map, -, + and Fit buttons, which fade out (`fadeZoom()`) while the card or the ring row is up. Its side slots use `ringNeighbour()`: a Power Attack or Smite entry reads "PA · Longsword" or "Smite · Longsword", so a cut never hides which entry is which. On a 390 x 844 phone the deck is 302 px tall and the
map is 452 px tall (D-278, D-279, D-280).

The canvas box `#game` (index.html) is `position: fixed; inset: 0`, the same box as `#ui`, where the deck sits at
`bottom: 0`. `layoutFor()` gets the window's `innerHeight`, so the canvas and the deck share one frame. Do not size
`#game` with `100vh`: on a phone with a browser address bar, 100vh is taller than the screen, Phaser centres the
canvas in the taller box, and the deck then covers the bottom of the info panel by half the bar's height (D-321).

On the other layouts the canvas HUD draws `COMMANDS` (`view`, `undo`, `confirm`, `end`), the action bar
`ACTION` (`act`), and in Expanded view the sheet `MORE` (`full`, `withdraw`, `rise`, `avoid`, `auto`).
`BattleScene.buildHud()` binds each name in `this.commands`. Every phone tap target is at least 44 px and every
phone text at least 13 px (`PHONE_MIN_TEXT`). The Left-hand layout setting mirrors the portrait buttons (D-227).

HTML parts over the battle map, all added to `#ui` by `BattleScene`:

| Part | Test id | Decision |
| --- | --- | --- |
| Square menu `.b-menu` | `square-menu`, items `menu-<MenuId>` | D-271, D-284 |
| Unit and square info boxes | `unit-info`, `square-info` | D-275 |
| Forecast card | `duel-card` | D-276 |
| Roll line | `roll-line` | D-277 |
| Ring row (every hero with two or more actions, D-357) and spellbook | `ring-row`, `spellbook` | D-286 |
| Map overview `.b-mini` | `mini-panel`, `mini-map`, `mini-close` | D-331 |
| Units, Status, Options, Equip windows | `battle-units`, `battle-status`, `battle-options`, `battle-equip` | D-277 |

`BattleScene` also writes `--bmap-x`, `--bmap-y`, `--bmap-w`, `--bmap-h` on `#ui` and sets `data-bmap="short"`
when the map is under 260 css px high. pad.css uses them to put the cross and A, B over the map corners.

### The battle camera and the map overview (D-330, D-331)

- A drag pans and a pinch or the wheel zooms. The zoom buttons sit over the map's bottom-right corner on a portrait
  phone (`mapButtons()`), in the control row on a desktop and in the compact landscape HUD.
- Until the player zooms, a phone turn starts at the tap-sized zoom (`tapZoom()`) and may zoom out to show the
  nearest foes. Once the player zooms, later turns keep that zoom and only pan (`turnZoom()`, `frameTurn()`).
- A restart of the scene for a new layout keeps the zoom and the point in view (`BattleInit.camera`, `restartData()`).
- Fit shows the whole map. While the map is at Fit after a zoom, the button reads Back and returns to that zoom.
- Map (or the M key) opens `.b-mini` (test ids `mini-panel`, `mini-map`, `mini-close`): the whole field, one colour
  per square (`MINI_COLOR`), heroes green, foes red, the active hero ringed in gold, trial exits gold, the camera's
  view framed in white. A tap moves the camera to that square and closes the overview. Esc closes it too. A foe turn
  closes it, because the picture is a snapshot. A Large or Huge creature is a dot 2 or 3 times as big, in the middle
  of its space (D-332).

### Big creatures on the battle map (D-332, D-333)

- A Large or Huge creature's token is drawn 2 or 3 times as big, centred on its 2 x 2 or 3 x 3 space
  (`spaceCenter`, `tokenDepth`). Its red target fill and outline, the danger outline and the white target frame cover
  the whole space (`spaceRect`). A tap on any square of its space picks it, and A or Enter on any of its squares
  confirms the attack (`planAt` in `tapPlan.ts`; before 2026-12-20 only the top-left square confirmed, so the pad
  reopened the square menu instead).
- The red edges of threatened squares follow its reach: an ogre's band is 2 squares wide.
- An enlarged hero's move dots mark the top-left square of where its space would go; the previewed move shows the
  whole space it will fill. A tap on any of its own squares opens its own square menu.
- Enlarge Person: the spell's yellow range counts from the caster's nearest square; allies it can grow are green; the
  preview shows the 2 x 2 space in yellow. The token grows (and later shrinks) with a short tween (the `size` event).
- The unit panel lists `Large 2x2, reach 10 ft.` for a big creature and `Enlarged N rd` while the spell lasts.
- The attack forecast's first line (kept in the Simple view) lists the bonuses that help, such as `Bless +1` and
  `Flanking +2` (D-334).

### The square menu (src/game/squareMenu.ts)

A on a square calls `squareMenu(b, u, t, options, currentAct)`:

| Square | Items |
| --- | --- |
| A live foe (A previews the attack instead when one reaches; Start on that preview opens this menu, D-356) | Attack, or Cast X or Throw flask (`attackOn()` picks the action used last if it reaches, else the first that does), All spells (when spells are off the ring), Details, Danger area. |
| The hero's own square | Stand up or Break free, Rage and Turn undead with the uses left (D-303), Inspire courage (bard) and Lay on hands on yourself when hurt (paladin) (D-322, D-323), Cast Bless and Cast a cure on yourself, Drink for each potion carried (D-356), Withdraw (retreat), Equip, Action book (every hero, D-359), Full attack on or off and Auto (D-356), Undo, End turn. After a move, End turn comes first (D-276). Start opens this menu from any square (D-356). |
| An ally | Lay on hands on that ally when it is hurt and next to the paladin (D-322). Cast a cure on that ally, after a walk next to it when it is not next to the hero (D-303). Else the map menu. |
| An open square | Move here, Double move here or 5-foot step here, Open door, Smash, each area spell, Throw flask here. |
| Anything else | `mapMenu()`: Back to hero, Units, Status, Danger area (all foes), Options, Undo, End turn (D-277). |

Rage and Turn undead open a preview with what they do (rage: the bonuses, the rounds and the fatigue after; turn
undead: the undead in range and the Hit Dice the check can reach). A again, or Confirm, uses them. Rage is a free
action: the hero can still move and attack after it.

The action bar (`heroActs`) has one more entry for a paladin with a smite left: the melee weapon with "Smite evil"
(D-303). The forecast says whether the foe is evil; against a foe that is not evil it warns that the smite is used
up and does nothing. After one smite the bar goes back to the plain weapon.

The map and the status line show class magic: green squares on allies a picked cure can heal, green plants on
Entangle squares, token tags `RAGE n`, `TIRED`, `TURNED n`, and status words Raging, Fatigued, Blessed, Turned,
Held by plants, Evil, Singing, Inspired +N (rounds), the hero's uses left (Rage x1, Smite x1, Turn undead x1, Song x2, Lay on hands N hp) and a ranger's favored enemies. A foe that is a ranger's favored enemy shows that ranger's damage bonus. A cure shows a green +N over the
healed unit.

Since D-284, A on an open square the hero can walk to shows the route at once (`walkPreview()`). The menu does
not open for a plain move. A again moves.

### Keyboard

| Where | Keys |
| --- | --- |
| Field (WorldScene `bindKeys()`) | Arrows or WASD walk. Space, Enter or E act. Esc or M opens the menu. Hold Shift to walk faster. |
| Windows (dom.ts) | Escape closes the top non-modal window. Tab moves focus. Enter or Space presses the focused button. |
| Talks and cutscenes | Enter or Space goes on. Number keys 1 to 9 pick an answer. Escape closes a talk. |
| Battle (`BattleScene.onKey()`, `cursorKey()`) | Arrows or WASD move the cursor. Enter, Space or Z is A. Esc, X or Backspace is B. Tab and Shift+Tab turn the action. Q is L and E is R (Shift goes back). H is Start: the hero's own menu (D-356). B opens the action book (D-359). |
| Action book (`bookKey()`, D-359) | Arrows or WASD move. Enter, Space or Z picks. Esc, X, Backspace or B goes back. Q, E, Tab and Shift+Tab step the tabs: ★, All, Weapons, Abilities, Spells by level, Items. A caster with a reserve feat has a Reserve tab before the 1st-level tab (D-339). F stars. G filters by school. O sorts. |

A key reaches the battle only when no `.scrim` or `.dlg` is open and focus is not in a text box.

### Phone, landscape and desktop on the field

`fieldGameSize()` makes a portrait window 480 game px wide. Other windows get 600 to 1100 game px high.
`fieldView()` keeps the leader in the middle of the band between the hint area and the pad on touch layouts,
also next to a map edge (D-269). A desktop clamps the camera at the map edge.

### Sharp drawing (src/game/hidpi.ts)

With WebGL, the canvas drawing buffer is the game size times R, where R is device pixels per css pixel times
css pixels per game pixel, at most 3 and at most about 8.3 million pixels. Text is drawn at
`textResolution()`. Textures whose keys start with `CRISP_PREFIXES` (`sheet-`, `spr-`, `tiles`) use nearest
filtering. With the Canvas renderer R stays 1.

### Settings and battle speed

`Settings` lives in `session.state.settings` during a game, and under the local storage key
`fe-eldoria:settings` for the title screen. `applySettings()` writes `--scale` on `:root` and the body classes
`hc` and `reduced-motion`.

| Field | Values | Used by |
| --- | --- | --- |
| `difficulty` | `story`, `normal`, `hard` | Battles and foe counts. |
| `fightView` | `simple`, `expanded` | Battle HUD (D-257). Start or the `view` button switches it. |
| `uiMode` | `simple`, `informative` | Character sheets in partyView and creatorView. |
| `controls` | `auto`, `split`, `over` | `controlsLayout()`. |
| `battleSpeed` | `normal`, `fast`, `instant` | `animMs()`: fast is 35 %, instant is 5 % of each animation (D-225). Damage numbers keep normal time. |
| `confirmMoves` | boolean | On (default): a tap previews, a second tap acts. Off: a tap moves at once when the move provokes nothing (`skipsPreview`, D-319). |
| `avoidAoO` | boolean | Route choice in battle. |
| `tips` | boolean | Tutorial tips. |
| `textScale` | `1`, `1.25`, `1.5` | `--scale`. |
| `highContrast`, `reducedMotion` | boolean | Body classes `hc` and `reduced-motion`. |
| `leftHand` | boolean | Mirrors the portrait phone HUD from the next battle (D-227). |
| `screen` | `dual`, `single` | Kept for old saves only. |

During the foes' turn, a tap, A or Enter plays the rest of their turns one speed faster until the player's
next turn (`speedUp()`, `rushSpeed()`, D-256).

### Test ids and test hooks (D-017)

Browser scripts find controls by `data-testid`. Every button that a script presses needs one. Pad buttons use
the ids listed above. Windows use their `WindowOpts.id`.

`window.__eldoria` (main.ts) has: `session`, `mode`, `game`, `host`, `store`, `talk(npcId)`, `battle(id)`,
`menu()`, `openArena()`, `arena`, `rest()`, `use(objectId)`, `cutscene(id)`, `foes()`, `finishBattle()`.
`finishBattle()` lets the computer play both sides to the end. `rest()` heals with no roll, for tests only.

`window.__proto` (BattleScene) has: `battle`, `scene`, `tileToClient(x, y)`, `buttonToClient(name)`, `zoom(f)`,
`camera()` (zoom, view center, view size, fit zoom, square size), `miniOpen()`, `sheetOpen()`, `layout()`,
`isIdle()`, `command(name)`, `can(name)`, `label(name)`. `buttonToClient()` returns
null on the deck layout, which has no canvas buttons. Use `command(name)` there.

`window.__world` (WorldScene) has: `scene`, `pos`, `tileToClient(x, y)`, `isIdle()`, `walkTo(x, y)`, `layout()`.

## Data shape

```ts
// src/ui/gbaPad.ts
export type PadKind = 'deck' | 'wings' | 'side' | 'desk';
export interface PadField {
  dir(d: Facing | null): void;
  a(): void;
  b(down: boolean): void;
  start(): void;
  l?(): void;
  r?(): void;
  shortcuts?: PadShortcut[];
  shortcut?(id: string): void;
}
export interface PadShortcut { id: string; label: string; confirm?: string }
```

Example: the field's pad field, from `WorldScene.create()` in
[../proto-ts/src/game/WorldScene.ts](../proto-ts/src/game/WorldScene.ts):

```ts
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
```

## How to add a new menu screen

1. Make `proto-ts/src/ui/<name>View.ts`. Export `open<Name>(host: Host, session: Session, ...)` that calls
   `openWindow(host, { title, id: '<name>' })` and returns the close function.
2. Build the body with `h()`. Give every button a `data-testid`. Use real `<button>` elements or the roles in
   `PRESSABLE`, so the pad cursor stops on them and A presses them.
3. Put focus on the first control after you build it (`.focus()`), so the pad ring shows at once.
4. Do not make a text box the only way to set a value. The pad skips text boxes. Give each one a default.
5. Mark a control that the pad must never rest on with `data-pad="off"`.
6. Put styles in a CSS file in `src/ui/` and import it in `main.ts` if it is new. Use the type scale
   variables `--fs-xs` to `--fs-xl` (D-258).
7. Open the window from its caller. For a game menu tile: add the id to `MenuActions` and `TILES` in
   `menuView.ts`, then add the action in `openGameMenu()` in `main.ts`.
8. The field pauses and autosaves by itself when the window opens and closes (`syncPause()`).
9. Put any logic that needs a test in a module with no DOM, and test it in `tests/<area>.test.ts`.
10. Add a step to [../proto-ts/scripts/browser-pad-only.mjs](../proto-ts/scripts/browser-pad-only.mjs) that opens
    the window and uses it with pad presses only.
11. Run `npx tsc --noEmit` and `npm test` in `proto-ts/`.

## How to add a pad action

1. Decide which field gets it: the field map (`WorldScene`), the battle (`BattleScene`), or a sub-screen that
   pushes its own field (as the spellbook does with `pushPadField()`).
2. For a button that already exists (A, B, L, R, Start, the cross), add the behaviour in that field's handler.
   Keep the rule in a pure helper (for example `backStep()` or `nextTarget()` in actionBar.ts) and test it.
3. For a new shortcut on the portrait battle deck, add a `PadShortcut` in `BattleScene.shortcuts()` and a case in
   the `shortcut(id)` handler in `create()`. Its test id is `pad-sc-<id>`. Set `confirm` for an action that is
   hard to undo.
4. Do not add a hold. Hold B on the field is the only hold (D-289).
5. Update the context line in `writePadHint()` so the deck says what the button does now.
6. Give the same action a key in `BattleScene.onKey()` or `WorldScene.bindKeys()`.
7. Update the `control.pad` entry in [../proto-ts/src/data/codex/controls.ts](../proto-ts/src/data/codex/controls.ts).
   If the tutorial or a tip names the control, give that step or tip a `padText` in `src/rpg/tutorial.ts` (D-360):
   `hintText()` shows it while the pad is on screen (`padKind()` is not `desk`), and the tap or click text otherwise.
8. Add a row to [decisions.md](decisions.md).
9. Run `npm test`, then the browser scripts that press the pad: browser-pad-only.mjs and browser-smoke.mjs.

## How to make a new control reachable by pad

1. In a window: use a `<button>`, a link, or an element with a role in `PRESSABLE` and a `tabindex`. The
   `FOCUSABLE` selector in gbaPad.ts then includes it, and `spatialNext()` finds it by its place on screen.
2. A `<select>` works: A and left or right step it.
3. A checkbox or radio works: A clicks it.
4. In a battle, a control drawn on the canvas is not reachable by pad. Give its action to a pad button, a
   shortcut, or an item in `squareMenu()` or `mapMenu()`.
5. A control that only a tap reaches breaks D-289. Check it in browser-pad-only.mjs.

## Tests

| Test file | What it checks |
| --- | --- |
| `tests/pad-nav.test.ts` | `spatialNext()` picks the control that lies in the pressed direction (D-260). |
| `tests/battle-deck.test.ts` | Map, info panel and deck fill a portrait screen with no overlap at four phone sizes. |
| `tests/layout.test.ts`, `tests/battle-ux.test.ts` | `layoutFor()`, desktop HUD sizes, phone HUD sizes, `frameUnits()`, `clampScroll()`. |
| `tests/square-menu.test.ts` | `squareMenu()` and `mapMenu()` items per square (D-271, D-284). |
| `tests/battle-screens.test.ts` | Units, Status, Equip rows, the roll line and the speed cycle (D-277). |
| `tests/back-step.test.ts` | What B and Esc do in a fight (D-262). |
| `tests/next-target.test.ts` | R picks the nearest foe in reach first (D-270). |
| `tests/fight-controls.test.ts` | The two-press undo, a caster's opening spell, the three-part pad line, potions in the hero menu (D-356). |
| `tests/seed-confirm.test.ts` | `skipsPreview`: which taps skip the preview with Confirm moves off (D-319). |
| `tests/settings.test.ts` | `settingsStyle()`, stored settings, battle speed (D-225), left-hand layout (D-227). |
| `tests/world-camera.test.ts` | `fieldGameSize()`, `fieldView()`, `controlsLayout()`. |
| `tests/big-map-camera.test.ts` | The turn camera keeps the player's zoom; the Map button and the overview fit every phone size (D-330, D-331). |
| `tests/juice.test.ts`, `tests/wipe.test.ts`, `tests/type-scale.test.ts` | Battle feel helpers, the wipe, the feat picker (D-258). |
| `tests/critic-ui.test.ts` | Menu labels and badges (src/ui/uiText.ts). |

Run them with `npm test` in `proto-ts/`. Vitest runs in Node with no DOM, so gbaPad.ts and the view modules have
no unit tests. The browser scripts cover them in CI:

| Script | UI it covers |
| --- | --- |
| `scripts/browser-pad-only.mjs` | Title, new party, menu, Settings, a fight, spellbook, result, Arena and Quit by pad buttons only. |
| `scripts/browser-smoke.mjs` | Phone and desktop: title to battle and back, one attack by pad (D-272), deck layout. |
| `scripts/browser-cutscene.mjs` | A goes on in a cutscene, Skip is off the pad, scenes stay out of the pad's room (D-287). |
| `scripts/browser-walk.mjs` | Walking by real touch and keyboard input on phone and desktop. |
| `scripts/browser-spellbook.mjs` | The spellbook by hero menu, tabs, sort, filter and stars (D-286). |
| `scripts/browser-hero-panel.mjs` | The battle info panel is above the deck and inside the window on five screens (D-321). |
| `scripts/browser-big-map.mjs` | Water trial on two phones: the zoom kept across a turn, the Map overview and its jump, Fit and Back (D-330, D-331). |

See [testing.md](testing.md) for how to run them.

## Known gaps

- The comment over the `B` key in `BattleScene.onKey()` says "as holding L or R does on the pad". The hold on L
  and R was removed in D-289.
- On the desktop layout the pad is hidden in a battle. A desktop fight uses the keyboard or the mouse and the
  canvas HUD buttons.
- The two-tap End turn exists only on the portrait deck. The HUD `end` button on other layouts ends the turn on
  one press.
- `screen` in `Settings` does nothing. It stays so old saves load.
- Square menu items use the test id pattern `menu-<MenuId>`, the same pattern as the game menu tiles
  (`menu-party`). No id is in both lists today. A new `MenuId` or menu tile must not take an id from the other list.
- No unit test covers gbaPad.ts, dom.ts or any view module, because Vitest has no DOM here.
- No browser script plays rage, smite evil, turn undead or a cure. `tests/class-magic.test.ts` covers the menu items, the plans and the bar text.

## Related

- [combat.md](combat.md), [spells.md](spells.md), [field-map.md](field-map.md),
  [cutscenes-and-dialogue.md](cutscenes-and-dialogue.md), [saves.md](saves.md), [encyclopedia.md](encyclopedia.md),
  [testing.md](testing.md), [ci-and-deploy.md](ci-and-deploy.md), [README.md](README.md).
- Decisions: D-003, D-013, D-015, D-017, D-020, D-225, D-227, D-254 to D-258, D-260, D-262, D-264, D-269 to D-271,
  D-275 to D-280, D-284, D-286 to D-289, D-303, D-322 to D-324.
