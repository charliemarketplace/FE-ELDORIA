# LT content authoring guide — for programmatic / AI editing

> **Classic game only.** This document is about the older Python (Lex Talionis) version of Eldoria,
> which the live site still serves at `/classic/`. The main game is the TypeScript game in
> [`proto-ts/`](proto-ts/). For the current setup, see the [README](README.md) and
> [CONTRIBUTING.md](CONTRIBUTING.md).

**Audience: an LLM (or human) starting with zero context.** This document is
self-contained: it explains what this repo is, where every kind of game data
lives, how the pieces reference each other, how to verify your changes, and
how to discover valid values instead of guessing. All facts below were
verified against the actual files on 2026-07-08; paths are given so you can
re-verify anything.

> ⚠️ **This doc predates the Eldoria fork and describes the sibling `lt_web`
> project (running *The Lion Throne*), which this repo (`Eldoria/`) was
> cloned from.** The JSON data model, cross-reference rules, and
> edit→test→rebuild workflow described here apply unchanged. But concrete
> Lion-Throne-specific facts and numbers (13 levels, 243 events, the demo
> chapters `DEBUG`/`TRIAL`/`TOWN`/`RIVER`, `title`/`game_nid`) describe the
> *other* project's content, not Eldoria's. Eldoria has 7 levels (`CAPITAL`,
> `S1`, `S2`, `SHUB`, `S3`, `S4`, `S5`) and 60 events — re-verify any number
> against the live files in `lion_throne.ltproj/game_data/` rather than
> trusting this doc.

## 0. Orientation — what you are looking at

This repo (`lt_web/`) is a **browser (WebAssembly) build of the Lex Talionis
(LT) engine** — a Python/pygame Fire-Emblem-style tactics engine — running a
complete custom fangame, *The Lion Throne*. The project goal: game content
that an AI can create/edit by writing JSON, playable in a browser.

Layout of this repo:

| path | what it is |
|---|---|
| `main.py` | pygbag entry point + WASM shims (threading, save persistence, boot logging, `?level=` jump) |
| `app/` | engine source (LT-Maker build 83ddbf13 = release 2025.03.13a); no editor code |
| `lion_throne.ltproj/` | **the game — all content you would edit lives here** |
| `lt.tmpl` | custom pygbag HTML template (controls card, save export buttons) |
| `web_config.json` | `music_base_url` (null = silent; audio is stripped from this build) |
| `smoke_test.py` | native headless load test — run this after any data edit |
| `README.md` | build/run commands and web-specific engine modifications |
| `AUTHORING_CASE_STUDY.md` | the verified end-to-end authoring process (discover → author → smoke test → rebuild → headless verify → commit), with worked examples and a pattern catalog |

Sibling directories on this machine (outside this git repo, useful for
comparison but do not edit them as part of web work):

- `../lt_editor/lt_editor/` — the LT editor distribution, including
  `default.ltproj` (the Sacred Stones demo game, 7 levels). Same engine,
  different game, and stored in the *chunked* layout (see §1).
- `../LT_Engine/lion-throne/lt_engine/` — the desktop distribution
  `lion_throne.ltproj` was copied from (that copy still has its audio).

**Key architectural fact:** a game is pure data — JSON manifests + PNG
sheets + (optional) OGG audio inside a `.ltproj` directory. There is no
compile step for content. The engine loads it at boot via
`app/data/resources/resources.py` (`RESOURCES.load`) and
`app/data/database/database.py` (`DB.load`); see `main.py` lines ~160-195
for the exact boot sequence.

## 1. The .ltproj data model

### 1.1 Two on-disk layouts

`lion_throne.ltproj/metadata.json` contains `"as_chunks": false` →
**monolithic**: each data type is one JSON array file. The demo
`default.ltproj` uses `"as_chunks": true` → **chunked**: a directory per data
type, one JSON file per entity, plus a `.orderkeys` file listing nids in
display order. **The engine reads both layouts.**

| data | monolithic (this game) | chunked (the demo) |
|---|---|---|
| unique characters | `game_data/units.json` | `game_data/units/<Nid>.json` + `units/.orderkeys` |
| classes | `game_data/classes.json` | `game_data/classes/…` |
| items | `game_data/items.json` | `game_data/items/…` |
| skills | `game_data/skills.json` | `game_data/skills/…` |
| levels/chapters | `game_data/levels.json` | `game_data/levels/…` |
| event scripts | `game_data/events.json` | `game_data/events/…` |

Editing rules: in monolithic files, append to the array (array order = menu
display order). In chunked layouts, also append the nid to `.orderkeys`.

### 1.2 Singleton files (same in both layouts), all under `game_data/`

- `constants.json` — ~80 game-rule toggles/values. **Serialized as a list of
  `[key, value]` pairs, not a dict.** Controls mechanics like `crit`,
  `def_double`, `line_of_sight`, `auto_promote`, EXP curve, `game_nid`
  (save namespace), `title`.
- `equations.json` — combat formulas as expressions over stat names (§4).
- `stats.json` — the stat definitions themselves (HP/STR/MAG/SKL/SPD/LCK/DEF/RES/CON/MOV).
- `terrain.json`, `mcost.json` — terrain properties and movement-cost matrix (§5).
- `weapons.json`, `weapon_ranks.json` — weapon types, triangle advantage, rank thresholds.
- `ai.json` — named AI presets (read it to see valid `ai` values for unit placements).
- `factions.json`, `teams.json`, `parties.json`, `tags.json`,
  `difficulty_modes.json`, `translations.json`, `lore.json`, `support_*`.

### 1.3 Cross-reference model

Everything links by string `nid` (namespaced ID). The chain for a character
on a map:

```
levels.json placement (nid) ─→ units.json unit (klass) ─→ classes.json class
                                    │ (portrait_nid)          │ (map_sprite_nid, combat_anim_nid)
                                    ▼                          ▼
              resources/portraits/<nid>.png + portraits.json   resources/map_sprites/<nid>-stand.png etc.
```

A dangling nid usually fails at boot or on first use — `smoke_test.py`
catches boot-time breaks (§7).

## 2. Levels (chapters)

File: `lion_throne.ltproj/game_data/levels.json` — 13 entries. Anatomy of
Chapter I (`nid: "1"`), fields verbatim from the file:

```json
{
  "nid": "1", "name": "Chapter I",
  "tilemap": "Chapter 1",            // nid in resources/tilemaps/tilemap_data/tilemaps.json
  "bg_tilemap": null,
  "party": "Resistance",             // -> parties.json
  "music": {"player_phase": "Airship Thunderchild", "enemy_phase": "...", ...},
  "objective": {"simple": "Defeat Boss", "win": "Defeat Sidney",
                "loss": "Ophies dies,Any two of your units are defeated"},
  "roam": false, "roam_unit": null,
  "go_to_overworld": false, "should_record": true, "tags": [],
  "units": [ ...placements, see below... ],
  "regions": [ ...interaction hotspots, see §5.2... ],
  "unit_groups": [{"nid": "EnemyRein", "units": ["108","109","110"], "positions": {}}],
  "ai_groups": []
}
```

⚠️ **`objective` is display text only.** Actual win/loss logic is implemented
in events (§5.3) — e.g. Chapter I is won by an event with trigger
`combat_end`, condition `game.check_dead('Sidney')`, body `win_game`.

Unit placements (the `units` array) come in two flavors:

- **Unique** (`"generic": false`): `{"nid": "Ophie", "team": "player",
  "ai": "None", "starting_position": [3, 7], "starting_traveler": null, ...}`
  — references `units.json` by nid; stats/items come from there.
- **Generic** (`"generic": true`): self-contained enemy/NPC —
  `{"nid": "101", "klass": "Archer", "level": 1, "faction": "Soldier",
  "starting_items": [["Willow Bow", false]], "starting_skills": [],
  "team": "enemy", "ai": "Defend", "starting_position": [16, 4], ...}`.
  Stats are rolled from the class at that level. The bool in
  `starting_items` pairs = droppable. **All rank-and-file enemies are these;
  adding one touches only the level entry.**

`unit_groups` name sets of placed units so event commands can move/spawn
them together (reinforcements). `team` values come from `teams.json`:
`player`, `enemy`, `enemy2`, `other` (= neutral/green).

**Minimum new level** = a tilemap nid (reuse an existing one to start), a
`levels.json` entry, a `level_start` event, and win/lose events. Chapter
order/flow: the next chapter is set by event command `set_next_chapter` or
follows array order at `win_game`.

## 3. Characters (units, enemies, neutrals)

### 3.1 Unique units — `game_data/units.json` (28 entries)

Verbatim structure (Ophie, the lord):

```json
{
  "nid": "Ophie", "name": "Ophie", "desc": "A strong-hearted renegade...",
  "variant": "", "level": 1, "klass": "Myrmidon", "tags": ["Lord"],
  "bases":   {"HP": 12, "STR": 3, "MAG": 1, "SKL": 5, "SPD": 7, "LCK": 2, "DEF": 1, "RES": 1, "CON": 5, "MOV": 5},
  "growths": {"HP": 105, "STR": 55, ...},        // percent chance per level-up
  "stat_cap_modifiers": {},
  "starting_items": [["Iron Sword", false]],      // [item_nid, droppable]
  "learned_skills": [],                           // personal skills: [[level, skill_nid], ...]
  "wexp_gain": {"Sword": [true, 8, null], "Lance": [false, 0, null], ...},
  "alternate_classes": [], "portrait_nid": "Ophie", "affinity": null,
  "unit_notes": [], "fields": []
}
```

`wexp_gain` per weapon type: `[usable?, starting_wexp, cap]`; wexp thresholds
for ranks D/C/B/A/S are in `weapon_ranks.json`. Enemies/bosses/neutrals are
not a separate concept — a boss is typically a unique unit placed with tag
`Boss` and team `enemy`.

### 3.2 Classes — `game_data/classes.json`

Classes carry the other half of a character: `bases`/`growths`/`max_stats`
contributions, `movement_group` (row in `mcost.json`), promotion data
(`promotes_from`, `turns_into`, `promotion` stat gains, `tier`, `max_level`),
class `wexp_gain`, class `learned_skills` (e.g. Myrmidon:
`[[1, "TLT_Riposte"], [5, "TLT_Vantage"], [8, "Feat"]]`), and the art links:

- `map_sprite_nid` → `resources/map_sprites/<nid>-stand.png` and
  `<nid>-move.png` (team recolors are automatic via palettes)
- `combat_anim_nid` → `resources/combat_anims/<nid>-<WeaponAnim>.png`
  (battle animations; **optional** — if missing, combat resolves on the map,
  no crash)

### 3.3 Art assets for a character (all under `lion_throne.ltproj/resources/`)

| asset | files | manifest |
|---|---|---|
| dialogue portrait | `portraits/<Nid>.png` (96×80-grid sheet: face, chibi, blink+smile mouths) | `portraits/portraits.json` — entry with `blinking_offset`/`smiling_offset` `[x, y]` |
| map sprite | `map_sprites/<Class>-stand.png`, `<Class>-move.png` | `map_sprites/map_sprites.json` |
| battle anim | `combat_anims/<Class>-<Anim>.png` | `combat_anims/combat_anims.json` |
| icons (items/skills) | `icons16/`, `icons32/`, `icons80/` sheets | referenced by `icon_nid` + `icon_index` [col, row] |

**Cheapest new character**: new `units.json` entry using an *existing* class
(inherits map sprite + battle anim) + an existing or new portrait + a
placement in a level. Only genuinely new art requires PNG work.

## 4. Items, skills, and combat math

### 4.1 Items — `game_data/items.json` (102 entries)

An item = `nid/name/desc` + icon ref + **a list of `[component_nid, value]`
pairs**. The complete Iron Sword:

```json
"components": [
  ["weapon", null], ["target_enemy", null], ["level_exp", null],
  ["damage", 3], ["hit", 90], ["weapon_type", "Sword"], ["weapon_rank", "D"],
  ["weight", 3], ["value", 450], ["min_range", 1], ["max_range", 1],
  ["uses", 45], ["uses_options", {"lose_uses_on_miss": false, "one_loss_per_combat": false}]
]
```

Component implementations: `app/engine/item_components/*.py` (181 component
types: weapon, usable, aoe, targeting, exp, special...). Each is a small
class declaring `nid`, a value type, and hook methods the combat engine
calls. A staff, a tome, a potion, a brave/effective/siege weapon are all
just different component combinations. **New items from existing components
= JSON only, zero code.**

### 4.2 Skills & statuses — `game_data/skills.json` (118 entries)

Same component pattern; implementations in `app/engine/skill_components/*.py`.
Real examples from this game:

```json
"Canto":        [["class_skill", null], ["canto", null]]
"TLT_Riposte":  [["dynamic_damage", "3 if (mode == 'defense') else 0"], ["class_skill", null]]
"TLT_Poison":   [["stat_change", [["STR",-2],["MAG",-2],["SKL",-2],["SPD",-2],["DEF",-2],["RES",-2]]],
                 ["unit_anim", "MapPoison"], ["time", 4], ["negative", null]]
"Regeneration": [["regeneration", 0.3], ["class_skill", null]]
```

Note `TLT_Riposte`: component values can be **Python eval strings** with
combat context (`mode`, `unit`, `target`, `item`) — conditional combat
bonuses are pure data. Statuses (poison, stun, buffs) are just skills with
`time`/`negative` components. Skills attach via class `learned_skills`,
unit `learned_skills`, terrain (§5.1), item components (`status_on_hit`),
or the event command `give_skill`.

### 4.3 Combat math — `game_data/equations.json` + `app/engine/combat_calcs.py`

**The stat formulas are data**, evaluated over stat names. Lion Throne:

```json
{"nid": "HIT",   "expression": "SKL*3 + LCK"}
{"nid": "AVOID", "expression": "SPD*3 + LCK"}
{"nid": "DAMAGE","expression": "STR"}   ... etc
```

Resolution pipeline in `compute_hit` (`app/engine/combat_calcs.py:357`):
equation HIT + item `hit` component + item dynamic hooks (effectiveness)
± weapon triangle (`weapons.json` advantage tables) + support bonuses
− defender's AVOID ± skill dynamic hooks (`dynamic_accuracy`/`dynamic_avoid`),
clamped 0-100. `compute_damage` (line ~456) is analogous with
DAMAGE/DEFENSE vs MAGIC_DAMAGE/MAGIC_DEFENSE chosen by the item's components.
Doubling threshold is itself an equation (`SPEED_TO_DOUBLE`). Difficulty
scaling: `difficulty_modes.json` (Hard/Lunatic/Grandmaster enemy bonuses).

## 5. Maps, terrain, interactions, win conditions

### 5.1 Tilemaps & terrain

`resources/tilemaps/tilemap_data/tilemaps.json` — per map: `nid`, `size`
`[w, h]`, `tilesets` used (PNGs in `resources/tilesets/`), and `layers`, each
with a `terrain_grid` (`"x,y": terrain_nid`) plus a sprite grid. Layers can
be shown/hidden by event commands (destroyed bridge, opened wall).
`terrain_nid` → `game_data/terrain.json`: name, avoid/def bonuses, movement
class, and optionally an **attached skill nid** — forts heal because the
terrain grants a regeneration-style skill. Movement costs:
`game_data/mcost.json` matrix (terrain movement class × unit
`movement_group`).

A brand-new map does **not** require per-tile art: a "tileset" can be one
full-map PNG whose sprite grid maps every cell 1:1 (see the Riverhollow
pipeline in `AUTHORING_CASE_STUDY.md`, including generating the image with
an AI image model). ⚠️ The two resource manifests (`tilesets.json`,
`tilemaps.json`) are LF-terminated, unlike `game_data/*.json` (CRLF).

### 5.2 Regions — interaction hotspots (defined per level, in the level entry)

```json
{"nid": "House1", "region_type": "event", "position": [12, 3], "size": [1, 1],
 "sub_nid": "Visit", "condition": "unit.team == 'player'",
 "only_once": true, "interrupt_move": false, "time_left": null}
```

`region_type: "event"` + `sub_nid` = an interaction verb: the engine shows a
menu option named `sub_nid` to a unit standing in the region, and selecting
it fires an event whose `trigger` equals that sub_nid. Sub_nids used in this
game: `Visit`, `Chest`, `Door`, `Switch`, `Search`, `Armory`, `Vendor`,
`Seize`, `Escape`, `Secret`. Other region types: `status` (grants a skill
while inside), `formation` (prep-screen deployment slots), `time` (expires).

### 5.3 Events — the actual game logic

`game_data/events.json` — 243 entries in `lt_web`/Lion Throne, 60 in Eldoria
(re-count via `len(json.load(open(...)))` rather than trusting either number).
Fields:

```
nid, name, trigger, level_nid (null = fires in any chapter),
condition (Python eval string), _source (the script: list of "command;arg;arg" lines),
only_once, priority
```

⚠️ **The script lives in `_source`** (list of semicolon-delimited command
lines). The `commands` field is a legacy serialization and is typically an
empty list — write `_source`.

Real examples from this game:

```
# Win condition — nid "1 WinGame", trigger: combat_end, level_nid: "1",
#                 condition: game.check_dead('Sidney')
win_game

# Loss condition — trigger: combat_end, condition: len(game.get_units_in_party()) < 3
alert;You have lost too many members of your party.
if;game.game_vars.get('_current_turnwheel_uses', 0) > 0
activate_turnwheel
else
lose_game
end

# House visit — nid "1 House", trigger: Visit (fired by region House1)
transition;Close
change_background;House
multi_add_portrait;Man4;Left;{unit};Right
speak;Man4;Hmmm... You're fighting the Empire?|Take this.
give_item;{unit};Hand Axe
has_attacked;{unit}
```

Trigger vocabulary (~40, defined in `app/events/triggers.py`; counts are this
game's usage): `turn_change` (63), `unit_death` (30), `combat_start` (22),
`combat_end` (16), `level_start` (14), `level_end` (11), region sub_nids
(`Visit` 12, `Door` 9, ...), `on_talk` (7), `on_base_convo`, `on_turnwheel`,
`unit_wait`, `unit_level_up`, `on_startup`, etc. Conditions and `{brace}`
interpolations eval with `game`, `unit`, and helpers like `check_pair(...)`
in scope.

Event command vocabulary: **208 commands**, defined with docstrings in
`app/events/event_commands.py` — dialogue (`speak`, portraits, backgrounds),
camera, unit spawning/moving (works with level `unit_groups`), map layer
changes, shops, `give_item`/`give_skill`/`give_exp`, variables
(`game_var`/`level_var`), flow control (`if`/`elif`/`else`/`end`), chapter
flow (`win_game`, `lose_game`, `set_next_chapter`, `activate_turnwheel`).

### 5.4 Compound win conditions (1-of-N / N-of-M)

`win_game` (`app/events/event_functions.py:658-659`) is one line:

```python
def win_game(self: Event, flags=None):
    self.game.level_vars['_win_game'] = True
```

It doesn't care what trigger or condition led to it — any event, on any
trigger, can call it. "Compound" win conditions aren't a feature, they're
just an event whose `condition` (or in-script `if`) does more than check one
thing before reaching `win_game`.

**N-of-N (all required) already ships**: `S5 QuenchWin`
(`lion_throne.ltproj/game_data/events.json`, trigger `Quench`, level `S5`):

```
"condition": "game.game_vars.get('valve1') and game.game_vars.get('valve2') and game.game_vars.get('valve3')"
```

Three independent regions/events each do `game_var;valveN;1` (see §10.1
flavor B); the win-checking event only fires `win_game` once all three are
truthy. Its sibling `S5 QuenchFail` uses the negated condition to give a
"not yet" line instead.

| shape | mechanism | condition shape |
|---|---|---|
| N-of-N (all) | one `game_var` per requirement, `and` them | `game.game_vars.get('a') and game.game_vars.get('b') and ...` — real: `S5 QuenchWin` |
| 1-of-N (any) | `check_dead`/`unit.nid` OR-chain, no new vars needed | `game.check_dead('X') or game.check_dead('Y') or ...` |
| K-of-N (at least K) | counter var bumped by `inc_game_var` (nickname `ginc`), threshold check | `game.game_vars.get('counter', 0) >= K` |

`inc_game_var` (`app/events/event_commands.py:828-839`, nickname `ginc`)
takes `Nid` and an optional `Expression` (defaults to +1) — that's the K-of-N
counter primitive.

1-of-N needs no new content in this project: `S4` already places three
nidded generic units (`S4Warrior1`/`S4Warrior2`/`S4Warrior3`, `"generic":
true`, team `enemy`) alongside the unique boss `Garrow`
(`lion_throne.ltproj/game_data/levels.json`) — "defeat any 1 of 3
commanders" is purely a condition string over nids that already exist, no
new units/portraits/art. `unit_death`'s trigger exposes the dying unit as
both `unit1` and `unit` in the eval context (`app/engine/evaluate.py:52-53`,
`temp_globals.update({'unit1': unit1, 'unit': unit1, ...})`), which is why
`unit.nid == '...'` works in a `unit_death` condition (see `S4 LoseGame`:
`"trigger": "unit_death", "condition": "unit.nid == 'Rowan'"`).

Copy-pasteable worked example — "win once any one of the three S4 warriors
falls" (1-of-N, zero new units), as a `combat_end` check instead of
per-unit `unit_death` so it also catches deaths from status effects, not
just combat:

```
# events.json, new entry, level_nid "S4", trigger "combat_end"
if;game.check_dead('S4Warrior1') or game.check_dead('S4Warrior2') or game.check_dead('S4Warrior3')
win_game
end
```

K-of-N variant of the same roster ("win once 2 of the 3 have fallen") —
one `unit_death` event, condition narrows to the three nids, script does the
counting:

```
# events.json, new entry, level_nid "S4", trigger "unit_death",
# condition: unit.nid in ('S4Warrior1', 'S4Warrior2', 'S4Warrior3')
inc_game_var;commanders_down
if;game.game_vars.get('commanders_down', 0) >= 2
win_game
end
```

## 6. Discovering valid values (do this instead of guessing)

| you need | where to look |
|---|---|
| all item component nids | grep `nid = '` in `app/engine/item_components/*.py` (181 hits; class docstring/`desc` explains each, `expose` shows the value type) |
| all skill component nids | same pattern in `app/engine/skill_components/*.py` |
| all event commands + arg signatures | `app/events/event_commands.py` — each class: `nid`, `keywords`, `optional_keywords`, docstring |
| all event triggers | `app/events/triggers.py` — each class docstring says when it fires and what's in scope |
| valid AI preset names | `game_data/ai.json` nids |
| valid team / faction / tag / party nids | `game_data/teams.json`, `factions.json`, `tags.json`, `parties.json` |
| valid terrain nids & movement classes | `game_data/terrain.json`, `mcost.json` |
| valid weapon types/ranks | `game_data/weapons.json`, `weapon_ranks.json` |
| existing icon sheets & indices | `resources/icons16/` etc.; copy `icon_nid`/`icon_index` from a similar existing item/skill |
| condition-eval helpers (`game.*`, `check_pair`...) | `app/events/event_functions.py` and `app/engine/query_engine.py`; or copy patterns from existing events |

When in doubt, **find the closest existing entity and copy its shape** — the
demo (`../lt_editor/lt_editor/default.ltproj`) doubles your example pool, in
per-entity chunked files that are easy to read.

## 7. Workflow: make a change and prove it works

1. **Edit** JSON in `lion_throne.ltproj/` (or add PNGs + manifest entries).
2. **Native smoke test** (seconds, catches boot-time breakage — bad nids,
   malformed JSON, missing resources):
   ```sh
   uv run --no-project --python 3.12 --with pygame-ce --with typing-extensions python smoke_test.py
   ```
3. **Rebuild the web bundle** (game data ships inside the pygbag archive —
   the browser will NOT see edits without this):
   ```sh
   uvx pygbag --build --template lt.tmpl .        # from lt_web/; output in build/web/
   uvx pygbag --ume_block 0 --template lt.tmpl .  # or: build + serve at http://localhost:8000
   ```
   (Run from the parent dir as `uvx pygbag --ume_block 0 --template lt_web/lt.tmpl lt_web` if serving alongside other work.)
4. **Jump straight to the level under test**: open
   `http://localhost:8000/?level=<nid>` (e.g. `?level=CAPITAL` or
   `?level=S1` in Eldoria; `?level=DEBUG` in the sibling `lt_web` repo) — boots
   directly into that chapter via `game_state.start_level`, skipping the
   title screen (~9 s page-load to map). Unknown nids log the valid list to
   the JS console and fall back to the title screen. Implemented in
   `main.py` (`get_url_param`).
5. **Verify in-browser, headlessly.** Boot milestones print to the JS console
   as `LT_BOOT:` lines; crashes print full tracebacks as `LT_BOOT: BOOT
   CRASH:`. Boot takes ~7 s to the engine main loop ("entering main loop").
   Drive it with Playwright (`uv run --no-project --python 3.12 --with
   playwright python <script>.py`, `channel='chrome'`, headless) or the
   chrome-devtools MCP tools: navigate, wait for the boot line, send keys,
   screenshot.
   **In-game controls for scripted playthroughs**: arrows move · S/Space/Enter
   confirm · A cancel · W info · Q cycle units · Tab start menu ·
   1/2/5 game speed ×1/×2/×5 · mouse works. Title → press Tab → menu;
   New Game → S through difficulty prompts.
6. Saves/settings persist in browser localStorage (`lt_save:*` keys) — if a
   data change makes old saves incompatible, clear them
   (`localStorage.clear()`) or bump `game_nid` awareness accordingly.

## 8. What requires code/codegen vs. JSON only

| change | needed |
|---|---|
| new/edited units, items, skills, levels, events, equations, constants, terrain — **using existing component types & event commands** | JSON edit + web rebuild. No code. |
| new PNG assets | PNG + manifest entry + rebuild |
| **new component type** or **new event command** | Python class in `app/engine/*_components/` or `app/events/event_commands.py`, then rerun codegen: `python -c "from app.engine.codegen import source_generator; source_generator.generate_all()"` — regenerates `app/engine/skill_system.py`, `item_system.py`, `app/events/python_event_command_wrappers.py`. Required because the web build sets `sys.frozen` (`main.py`) which skips runtime codegen. Then rebuild. |
| engine behavior changes | edit `app/engine/…` directly; keep the web-specific patches listed in `README.md` (async driver loop, sound fallbacks, time_scale, key defaults) intact |

## 9. Demo vs Lion Throne — why the two games feel different (all data!)

Same engine; every behavioral difference is in `game_data`. Verified diffs:

**Layout/scale**: demo is chunked, 7 levels (nids 0-5 + DEBUG), engine-format
version 2025.03.13a. Lion Throne is monolithic, 13 levels (nids 0-11 +
DEBUG), 28 unique units, 102 items, 118 skills (incl. custom `TLT_*` family
— all built from stock components), 243 events, saved by 2024.10.25a (loads
fine in this engine).

**`equations.json` diffs** (demo → Lion Throne):

| nid | demo (GBA-like) | Lion Throne |
|---|---|---|
| HIT | `SKL*2 + LCK//2` | `SKL*3 + LCK` |
| AVOID | `SPD*2 + LCK` | `SPD*3 + LCK` |
| CRIT_HIT | `SKL//2` | `SKL` |
| CRIT_AVOID | `LCK` | `LCK*2` |
| CRIT_MULT | `3` (triple dmg) | `1` (and constant `crit: false` — crits fully off) |

**`constants.json` diffs** (demo → Lion Throne), the notable ones:
`crit` true→false; `def_double` true→false (defenders never double);
`line_of_sight` false→true; `aura_los` false→true; `attack_stance_only`
false→true; `auto_promote` false→true; `enemy_leveling` Dynamic→Fixed;
`give_and_take` false→true; `convoy_on_death` false→true;
`kill_wexp`/`double_wexp` true→false; `attack_zero_dam`/`attack_zero_hit`
true→false; EXP tuning `exp_curve` 0.035→0.22, `default_exp` 11→15,
`kill_multiplier` 3.0→2.5; `overworld` true→false; `game_nid` LT→LionThrone;
`title` → "The Lion Throne".

The takeaway for authoring: **a total-conversion level of behavior change
required zero engine edits** — that is the property this whole pipeline
relies on.

## 10. Switches, layer reveals, and gated progression/loot

A recurring content pattern — "step on a switch, something elsewhere
unlocks" (a wall opens, a door opens, a chest becomes reachable, a boss
event arms) — is not a single engine feature. It's the same three building
blocks from §5.2/§5.3 (region → event → world-state mutation) composed
twice: once for the trigger, once for whatever downstream thing checks the
resulting state. There is no dedicated "Switch" mechanic in the engine;
`Switch` is just a conventional `sub_nid` string, same as `Visit` or
`Search`.

### 10.1 The two gating flavors used in this project

**A. Layer-reveal gating** (terrain literally changes) — worked example:
`S3` ("The Last Reliquary"). The tilemap prefab
(`resources/tilemaps/tilemap.json`, nid `"Chapter 3"`) has extra layers
beyond `base`, each with a `terrain_grid` that overrides specific tiles when
shown: `SwitchWest`/`SwitchNorth`/`SwitchSouth`/`SwitchCenter` (each turns
one or two `Wall` tiles into passable `Floor`/`Stairs` elsewhere on the map,
plus redraws the switch's own tile as "activated"), `DoorWest`/`DoorEast`
(same idea, opens a `Door` tile), and `ChestWest`/`ChestNorth`/`ChestSouth`/
`ChestCenter` (sprite-only, no terrain change — purely a "chest is here"
decoration layer; the underlying `Chest` terrain tile is already part of
`base` and is walkable from level start, it's just unreachable until a wall
opens). All layers start with a `visible` flag in the tilemap prefab; a
level event calls `show_layer;<LayerNid>` to flip it on permanently (there's
also `hide_layer` to flip one off — e.g. for a bridge that burns down).

The region + event pair, once per switch:

```json
// levels.json, S3's "regions" list
{"nid": "SwitchWest", "region_type": "event", "position": [2, 9], "size": [1, 1],
 "sub_nid": "SwitchWest", "condition": "unit.team == 'player'",
 "time_left": null, "only_once": true, "interrupt_move": false}
```
```
# events.json, level_nid "S3", trigger "SwitchWest"
show_layer;SwitchWest
speak;Iska;The wall gave way. There's a path through, west.
```

Then a second, independent region+event sits on the now-reachable chest
tile itself and hands out the loot on visit — it needs no extra gating
condition, because the tile is *physically* unreachable until the switch
fires (see §10.2 on proving that):

```json
{"nid": "ChestWest", "region_type": "event", "position": [2, 12], "size": [1, 1],
 "sub_nid": "ChestWest", "condition": "unit.team == 'player'",
 "time_left": null, "only_once": true, "interrupt_move": false}
```
```
# events.json, level_nid "S3", trigger "ChestWest"
give_item;{unit};Silence
speak;Sable;A relic, still humming. Careful with it.
```

S3 has four independent switch→chest pairs (West/North/South/Center) plus
two separately-authored `Door` layers gating the critical path — read
`S3`'s full `regions` list and its `S3 Switch*`/`S3 Chest*` events for all
four worked examples side by side.

**B. `game_var` gating** (no terrain change, just a flag) — worked example:
`S5`, regions `Valve1`/`Valve2`/`Valve3` (`region_type: "event"`,
`only_once: true`). Each fires an event that sets a boolean
(`game_var;valve1;1`), then checks all three together:

```
game_var;valve1;1
speak;Iska;Valve's open. Pressure's already dropping on this side.
if;game.game_vars.get('valve1') and game.game_vars.get('valve2') and game.game_vars.get('valve3')
speak;Rowan;All three are open. To the core, before Voss cracks it.
end
```

A separate region (`VaultCore`, sub_nid `Quench`) checks the same three
`game_vars` in its own `condition` string to decide whether interacting
with it should succeed. Use this flavor when the "unlock" isn't a physical
wall — a scripted event, a boss becoming vulnerable, a chapter objective
flipping — or when N switches need to jointly gate one thing in an order
-independent way (raw layer-reveals can do this too by all targeting the
same layer, but a shared `game_var` check is clearer to read).

Nothing stops combining both in one switch: `S3`'s `SwitchCenter` region
shows a single layer that breaches two separate walls at once (a `show_layer`
layer can have more than one tile in its `terrain_grid`), and a `game_var`
could additionally be set there if some other event later needs to know
"has the center switch been thrown" without re-deriving it from terrain.

### 10.2 Don't ship an unreachable switch or a soft-lock — prove reachability first

The bug this section exists to prevent: S3 originally shipped with the
`Switch`/`Chest` art layers in place but **zero regions or events** wired
to them — a player could see the switches and chests but nothing happened,
and the chests were unreachable. The fix wasn't guessing at plausible tile
coordinates; it was running an actual reachability simulation over the raw
`terrain_grid` data before authoring a single region, using each tile's
`mtype` from `game_data/terrain.json` (`Wall` = impassable, everything else
= passable for a basic ground unit — good enough for placement purposes;
it ignores movement-type-specific costs, which don't matter for a yes/no
reachability check):

```python
import json
from collections import deque

tm = json.load(open('lion_throne.ltproj/resources/tilemaps/tilemap.json'))
terrain = json.load(open('lion_throne.ltproj/game_data/terrain.json'))
mtype = {t['nid']: t.get('mtype') for t in terrain}
chapter = next(t for t in tm if t['nid'] == '<TilemapNid>')
layers = {l['nid']: l for l in chapter['layers']}
W, H = chapter['size']

def build_grid(active_layers):
    grid = {}
    for lname in ['base'] + active_layers:
        for k, v in layers[lname].get('terrain_grid', {}).items():
            x, y = map(int, k.split(','))
            grid[(x, y)] = v
    return grid

def walkable(grid, pos):
    return grid.get(pos) is not None and mtype.get(grid[pos]) != 'Wall'

def bfs(grid, start):
    seen, q = {start}, deque([start])
    while q:
        x, y = q.popleft()
        for dx, dy in [(1,0),(-1,0),(0,1),(0,-1)]:
            np = (x+dx, y+dy)
            if 0 <= np[0] < W and 0 <= np[1] < H and np not in seen and walkable(grid, np):
                seen.add(np); q.append(np)
    return seen
```

Use it to check, for every switch→gated-thing pair you're about to author:
1. **The switch's own trigger tile is reachable with nothing else
   triggered** (`bfs(build_grid([]), start_pos)` — or whatever's already
   guaranteed shown, e.g. `Door*` layers here since those open
   unconditionally at `level_start`) — otherwise you've authored an
   unreachable switch, a soft-lock.
2. **The gated tile is *not* reachable before the switch fires** — otherwise
   the "puzzle" does nothing and the switch is inert set dressing.
3. **The gated tile *is* reachable once only that one switch's layer is
   shown** — confirms the switch actually controls that gate and isn't
   coincidentally already open some other way, and that you haven't
   accidentally required two switches when you only meant to require one
   (or vice versa — `SwitchCenter` here was deliberately required for
   `ChestCenter` alone, discoverable by noticing its two breach tiles sit
   on both sides of a fully wall-enclosed room, per §10.1).

This is cheap (milliseconds, pure Python, no game boot needed) and it's the
difference between a puzzle and a bug. Do it *before* picking tile
coordinates for regions, not after — let the reachability data tell you
where the trigger and the reward actually are, rather than eyeballing
sprite positions in the layer's `sprite_grid`.

### 10.3 After authoring: verify at runtime, not just at load time

`smoke_test.py`'s content validator (see the top-level `DBChecker` wiring)
catches dangling nid references (an event `give_item`-ing an item that
doesn't exist, a component pointing at a missing skill) but it does **not**
execute events or simulate movement — a region on the wrong tile, a
`show_layer` with a typo'd layer nid, or a wrong item nid in `give_item`
will load fine and only fail when a player actually steps there. There is
currently no automated headless test that drives a level turn-by-turn and
fires region interactions; if you're authoring a new switch/gate, the
verified way to catch this is a throwaway headless script (native, dummy
SDL driver) that boots the level via `game_state.start_level(<nid>)`,
places/moves a unit onto the trigger tile, fires the region's event the
same way the engine's region-interaction menu does (trigger nid
`on_region_interact`, see `app/events/triggers.py`), and re-checks
reachability/inventory afterward. This is slower than the static BFS check
in §10.2 (needs a real engine boot) — use the BFS check to get placement
right the first time, and a runtime script to confirm the wiring (region
sub_nid ↔ event trigger ↔ layer/item nid) actually fires end-to-end.

## 11. Branching dialogue: Choice and Unchoice

`Choice` (`app/events/event_commands.py:2756-2820`, keywords `Nid`/`Title`/
`Choices`, optional `RowWidth`/`Orientation`/`Alignment`/`BG`/`EventNid`/
`EntryType`/`Dimensions`/`TextAlign`, flags including `persist`/
`expression`/`backable`) pops a menu and writes the pick to two `game_vars`:
the choice's own `nid` and `_last_choice` (`app/engine/player_choice.py:104-106`,
`PlayerChoice.choose()`):

```python
def choose(self, selection):
    action.do(action.SetGameVar(self.nid, selection))
    action.do(action.SetGameVar('_last_choice', selection))
```

While the menu is up, the *currently hovered* (not yet chosen) option is
written every input tick to `game_vars[nid + '_choice_hover']`
(`player_choice.py:173`) — useful for a live preview panel, but don't
mistake it for the final answer.

**`Choices` is either a literal comma-separated list or a Python
expression — and you must say which with the `expression` flag.** Without
it, the string is naively `.split(',')` (`app/events/event.py:769-784`,
`_get_rows_of_table`); it is never eval'd, so `game.level_vars['pool']` as a
bare string would show up as a single literal option reading exactly that.
With the flag, `_get_rows_of_table` routes through
`_eval_str_func_factory` (`event.py:751`), which returns a closure —
`PlayerChoiceState.update()` (`player_choice.py:175-182`) re-invokes it every
frame (`if self.is_callable: data = self.data()`), so the option list is
genuinely live: it can grow or shrink while the menu is open, in response to
whatever the expression reads.

`nid|display text` splits stored value from shown label — the stored
`game_vars[nid]` value is always the nid half, e.g.
`ArmorKnight_Sun|Solar Knight` stores `ArmorKnight_Sun` regardless of what
the player sees.

⚠️ **There is no "fire a different sub-event per option" feature.** The
optional `Event`/`EventNid` keyword fires exactly one event, unconditionally,
regardless of which option was picked — it's a single hook fired on any
selection, not a dispatch table. The idiom used throughout this project is
inline `if`/`elif`/`end` on `game_vars[<choice_nid>]` in the *same* event,
immediately after the `choice` line. `Unchoice` (`event_commands.py:2822-2829`)
is engine-supported (prevents a non-`persist` choice from auto-closing) but
is used **nowhere** in this project's content — zero hits for `unchoice` in
`events.json`.

Real production example — `CAPITAL Intro`
(`lion_throne.ltproj/game_data/events.json`, `nid: "CAPITAL Intro"`) is by
far the heaviest user of `choice` (23 calls in this one event alone) and
demonstrates every piece above at once. `choice` ships in 3 events total —
re-count via `sum(1 for e in json.load(open(...)) for l in e['_source'] if
l.startswith('choice;'))` rather than trusting a fixed number here: the
other two are `S2 Intro` (the `S2Gambit` Push-Through/Make-Camp choice) and
`SHUB MonsterApproach`, one call each.

```
"level_var;capital_pool;['Kael', 'Elara', 'Ren', 'Briar']",
...
"choice;GreetPick;Who will you greet first?;game.level_vars['capital_pool'];expression",
"level_var;capital_pool;[n for n in game.level_vars['capital_pool'] if n != game.game_vars['GreetPick']]",
"if;game.game_vars['GreetPick'] == 'Kael'",
"add_portrait;Kael;Left",
"speak;Kael;I've walked farther than I can count. One more road won't hurt.",
"choice;RecruitKael;Bring Kael along?;Yes|Welcome aboard.,Wait|One more question first.",
"if;game.game_vars['RecruitKael'] == 'Wait'",
"speak;Kael;Where I go isn't as important as making myself useful. Point me at the road.",
"end",
"speak;Rowan;Glad to have you, Kael.",
"remove_portrait;Kael",
"add_unit;Kael;10,9;immediate",
"game_var;kael_joined;1",
"elif;game.game_vars['GreetPick'] == 'Elara'",
...
"end",
```

— an `expression`-driven `choice;GreetPick` over `game.level_vars['capital_pool']`
whose pool shrinks by one name (`level_var;capital_pool;[n for n in ... if n
!= game.game_vars['GreetPick']]`) after every pick, so asking "who's next?"
four times in a row never re-offers someone already greeted; each branch
nests a second, plain (non-expression) `choice;RecruitKael;...;Yes|...,Wait|...`
to confirm the recruit. Later in the same event, a `for;OutfitTarget;
['Kael', 'Elara', 'Ren', 'Briar']` loop contains
`choice;FeatPick;Choose a feat for {OutfitTarget};...;EntryType=type_skill`,
whose per-iteration answer is consumed immediately via
`give_skill;{OutfitTarget};{v:FeatPick};persistent` — a `type_skill`
`EntryType` choice feeding straight into a skill-granting command.

## 12. Recruitment and switching sides

This already works with **zero engine code** — it's an existing command/
trigger chain, not a feature that needed building. The chain:
`add_talk;A;B` → `TalkAbility` (`app/engine/abilities.py:50-68`) makes `A`
show a "Talk" option when adjacent to `B` → selecting it fires
`game.events.trigger(triggers.OnTalk(unit, u, unit.position))`, trigger nid
`on_talk` → an `on_talk` event (condition `unit2.nid == '<target>'`) runs
`change_team;<target>;player`.

`ChangeTeam` (`app/engine/action.py:2726-2771`) is a full `do`/`reverse`
action pair (turnwheel-safe): `do()` pulls the unit off the map, flips
`unit.team`, re-adds it, and updates fog-of-war for both the old and new
team; `reverse()` undoes all of it symmetrically, so rewinding the
turnwheel past a recruitment un-recruits cleanly.

It ships four times — three `on_talk` recruitments, structurally identical
(`S2 TalkTamsin`, `SHUB TalkCorwin`, `S3 TalkYsolde`), plus a fourth via the
`on_skill_check` idiom in §14 (`S1 SkillCheckResolve`, `change_team;{unit2};
player` on a successful check) — same primitive, different trigger. Re-count
via `grep -c 'change_team;' lion_throne.ltproj/game_data/events.json` (counts
lines, so also catches any future non-`on_talk` use) rather than trusting a
fixed number here. Canonical `on_talk` recipe, `S2 TalkTamsin` (trigger
`on_talk`, condition `unit2.nid == 'Tamsin'`, `only_once: true`):

```
"add_portrait;Tamsin;Right",
"add_portrait;Iska;Left",
"speak;Iska;You've got that look. The one where the orders stopped making sense.",
"speak;Tamsin;I was told to count the sick. Not to ask why there were so many.",
"speak;Tamsin;I saw what's near that ruin. I'm done counting for them.",
"change_team;Tamsin;player",
"give_item;Tamsin;EMB_ScoutsBow",
"game_var;tamsin_joined;1",
"remove_talk;Iska;Tamsin",
"remove_portrait;Tamsin",
"remove_portrait;Iska"
```

Note the shape: `change_team` first, then a join reward (`give_item`), then
a `<name>_joined` `game_var` flag (readable later by other events — e.g. the
`S5 QuenchWin` example in §5.4 checks `ysolde_joined` to branch dialogue on
whether that unit is in the party), then `remove_talk;Iska;Tamsin` so the
option doesn't linger now that the recruit already happened.

⚠️ **Gotcha: `ChangeTeam.do()` only clears AI when the destination team is
`'player'`** (`action.py:2744-2746`, `if self.team == 'player': ... Make
sure player unit's don't keep their AI`). There is no symmetric clear for
the other direction. A player unit defecting to `'enemy'` keeps whatever AI
it had — which for a player unit is normally `'None'` — and will sit inert
on the enemy team, doing nothing on enemy phase. Content that flips a unit
*out* of the player team must pair it with `change_ai;X;<AIName>`
(a valid preset nid from `game_data/ai.json`, e.g. `change_team;X;enemy`
then `change_ai;X;Defend`) or the "defector" will just stand there.

## 13. The Merchant

The Merchant is a persistent, single, non-roster unit that banks donated
party exp and levels up over the course of the campaign, granting feats
that discount prices. **Current scope: the Merchant's feats affect the
prep-menu market only** (`prep_market` state, reached from Manage → Market
during deployment prep). They do **not** affect `item_funcs.buy_price`/
`sell_price` globally, so the event-driven `shop` command (`ShopState`,
e.g. `CAPITAL Vendor`) is untouched by design. See §13.5 for what an
every-shop version would need.

### 13.1 How the Merchant entity is created and persisted

The Merchant is a normal unit prefab (`lion_throne.ltproj/game_data/units.json`,
`nid: "Merchant"`, `klass: "Citizen"`, no `starting_items`, all-zero
`growths`) with no special-cased engine support for its existence — it is
built and kept alive by the exact same mechanisms every other non-roster
ally uses.

**Construction (`app/engine/merchant.py`, `get_merchant()`)**: the first
time anything asks for the Merchant, `game.get_unit('Merchant')` returns
`None` (old saves, or a fresh game that has never donated XP or opened a
market). At that point `get_merchant()` builds it the same way
`event_functions.load_unit` builds any non-level unit: the raw
`UnitPrefab` from `DB.units.get('Merchant')` is **not** passed to
`UnitObject.from_prefab` directly. Doing that would hit the
`is_level_unit = not isinstance(prefab, UnitPrefab)` branch in
`app/engine/objects/unit.py:143`, which is `False` for a raw prefab — that
branch silently skips the entire items/skills block and force-sets
`team='player'`. Instead the prefab is wrapped:
`UniqueUnit('Merchant', 'other', 'None', None)`, then
`UnitObject.from_prefab(unique_unit, game.current_mode)`. That makes
`is_level_unit` `True`, so `team` actually comes from the `UniqueUnit`
(`'other'`) and items/skills resolve for real instead of being skipped.
The resulting `UnitObject` is registered via
`action.do(action.RegisterUnit(merchant))` — a normal, reversible Action
(turnwheel-safe), exactly like any other unit registration.

**Why `team='other'` keeps it out of the roster**: `teams.json` marks
`other` as allied to `player`, so the Merchant is friendly and reachable
via `game.get_unit('Merchant')` anywhere in the engine, but
`get_units_in_party`/`get_all_units_in_party` (`game_state.py`) only
return units where `team == 'player'`. The Merchant is filtered out of
both, so it never appears in Pick Units, Formation, Manage, or any
roster-driven menu.

**Why it persists with zero new save-format code**: `game.save()`
serializes every unit in `unit_registry` unconditionally, and
`game.clean_up(full=True)` (run at every chapter boundary) only strips
units where `unit.persistent` is falsy. `UnitObject.from_prefab`'s
`is_level_unit` branch sets `persistent = not prefab.generic`, and the
Merchant's `UniqueUnit` has `generic=False` (the dataclass default), so
`persistent` is `True`. That's sufficient — the Merchant rides along in
every save and every `clean_up()` like any other persistent ally, with no
migration and no new keys in the save dict.

**Old saves**: a save from before the Merchant existed simply has no
`'Merchant'` entry in its serialized `units` list. Loading it does not
crash — `game.get_unit('Merchant')` just returns `None`, same as any
unknown nid. The first subsequent call to `get_merchant()` (from Donate
XP, or from a market screen that needs to check for one) creates and
registers it then, exactly as on a brand-new save. There is deliberately
no migration step.

### 13.2 Donate XP

`PrepMainState` (`app/engine/prep.py`) grows a "Donate XP" entry, inserted
into its option list only when `game.game_vars.get('_prep_donate')` is
truthy — content that wants this feature must set that game_var (e.g. via
`game_var;_prep_donate;1` in an event). Selecting it pushes the
`prep_donate_xp` state (`PrepDonateXPState`, registered in
`app/engine/state_machine.py`), which is a single-frame, non-visual state:
its `start()` pops itself with `game.state.back()` **first**, then calls
`app.engine.merchant.donate_xp()`. This order is load-bearing, not
cosmetic — it was originally donate-then-pop and that hung the prep menu:
`StateMachine.temp_state` is a flat queue of pending ops applied in order at
the end of the same `update()` call, so a pop queued *after* `donate_xp()`
has already queued one `feat_choice` push per Merchant level gained is
processed *after* those pushes and removes the last-pushed `feat_choice`
screen instead of `prep_donate_xp` itself — silently eating the final feat
pick and leaving `prep_donate_xp` stuck on the stack forever (it has no
`take_input`/`update` of its own to recover). Popping first means every
`feat_choice` push `donate_xp()` queues lands cleanly on top of `prep_main`,
one screen per level gained, exactly as intended.

`donate_xp()` does the actual pooling:

1. `total = merchant.exp + sum(unit.exp for unit in game.get_units_in_party())`.
2. Every donor's exp is zeroed via `action.do(action.SetExp(donor, 0))` —
   never `donor.exp = 0` directly, which would bypass the turnwheel and be
   unrewindable.
3. `levels_gained = min(total // 100, room)`, where `room` clamps the gain
   to the Merchant's class `max_level` (`Citizen`, `max_level: 10`) so the
   Merchant can never overshoot its class cap, matching the clamp pattern
   in `app/engine/level_up.py:73`. The leftover, `total % 100`, is always
   carried into the Merchant's exp bar via
   `action.do(action.SetExp(merchant, remainder))`, even in the (rare)
   case where the level gain itself was clamped.
4. If `levels_gained > 0`, `action.do(action.SetLevel(merchant, merchant.level + levels_gained))`
   runs once (not once per level), and `game.memory['current_unit']` is
   set to the Merchant, then `game.state.change('feat_choice')` is called
   once per level gained. This is the same mechanism
   `level_up.py:_give_skills` and `event_functions.promote`/`change_class`
   use for a class's `'Feat'` learned-skill entry — calling
   `game.state.change('feat_choice')` more than once genuinely stacks
   multiple independent `FeatChoiceState` instances on the state stack
   (`state_machine.py:176, 210-228`), so the player sees one feat-choice
   screen per level, back to back. `FeatChoiceState.start()` reads
   `game.memory['current_unit']` and never clears it, so setting it once
   before the loop is sufficient — every queued instance reads the same
   value when it becomes top-of-stack.
5. `donate_xp()` returns `(actions, levels_gained)`, where `actions` is
   every `action.Action` it performed, in order. Reversing a donation
   turnwheel-style is exactly `for act in reversed(actions): act.reverse()`
   — see `tools/test_merchant.py` §5 for a worked example that reverses a
   full donation and asserts every donor's exp comes back.

`FeatChoiceState` itself is unfiltered: `DB.skills.get_feats()` returns
every skill with a `feat` component, combat feats (`fStrength +2`, …) and
Merchant-pricing feats (`fMerchant's Eye`, …) alike. The Merchant can be
offered — and pick — an ordinary combat feat with no effect on its
(non-existent) combat role. This is intentional; there is no feat
filtering by unit and none is planned.

### 13.3 Feats driving prep-market pricing

Three feat skills exist for the Merchant in
`lion_throne.ltproj/game_data/skills.json`, each shaped like any other
feat (`["feat", null]` + a payload component + `["class_skill", null]` for
first-page visibility in the info menu), using the pre-existing
`ChangeBuyPrice` skill component (`app/engine/skill_components/base_components.py`,
`nid: 'change_buy_price'`, `expose: Float`, defines
`modify_buy_price(unit, item) -> self.value`):

| nid | multiplier |
|---|---|
| `fMerchant's Eye` | 0.9 (10% off) |
| `fMerchant's Instinct` | 0.8 (20% off) |
| `fMerchant's Fortune` | 0.65 (35% off) |

`ChangeBuyPrice` is exactly the precedent component this reuses — nothing
Merchant-specific was added to the skill-component system. Note feats do
**not** stack (`AddSkill.do()` dedupes via `add_skill(test=True)`), and if
a unit somehow held two *different* `modify_buy_price`-granting skills,
`skill_system.modify_buy_price` resolves multiple hook values via
`utils.unique()`, which — despite the name — just returns the **last**
value in iteration order, not a product of all of them. Feats don't
multiply together; only one wins.

**The prep-market wiring** lives entirely in `PrepMarketState.take_input`
(`app/engine/prep.py`), at the two existing price computations, and
nowhere else:

```python
# buy branch
value = item_funcs.buy_price(self.unit, item)
merchant = game.get_unit(merchant_engine.MERCHANT_NID)
if merchant:
    value = int(value * skill_system.modify_buy_price(merchant, item))

# sell branch
value = item_funcs.sell_price(self.unit, item)
merchant = game.get_unit(merchant_engine.MERCHANT_NID)
if merchant and value:
    value = int(value * skill_system.modify_sell_price(merchant, item))
```

Both branches guard on `game.get_unit(MERCHANT_NID)` — **not**
`get_merchant()`. This is deliberate: looking up the market price must
never *create* a Merchant as a side effect. A save that has never
donated XP or otherwise triggered `get_merchant()` sees baseline prices,
unchanged, exactly like before this feature existed. Only Donate XP (or
any other explicit `get_merchant()` call) brings the Merchant into
existence. `self.unit` in `PrepMarketState` remains the browsing roster
member (`game.memory['current_unit']`, set by `PrepManageSelectState`
before entering the market) — the roster unit's own `buy_price`/
`sell_price` (including *its own* skills, if any modify pricing) is
computed first, then the Merchant's modifier is applied on top,
multiplicatively.

No sell-price feat currently exists (only `change_buy_price` feats were
authored), but the sell-branch wiring calls
`skill_system.modify_sell_price(merchant, item)` regardless — it simply
resolves to the default `1.0` multiplier until a sell-price feat is
authored, at which point it activates with no further code changes.

### 13.4 Verifying a change

`tools/test_merchant.py` is the headless proof for all of the above —
same bootstrap and `check()`/`FAILURES`/`sys.exit(1)` harness as
`tools/test_capital_completion.py`. It asserts, in order: the Merchant is
created lazily and stays out of `get_units_in_party()`; the UniqueUnit-wrap
mechanism actually resolves items/skills (proven both generically, using
`Rowan`, and Merchant-specifically via `team` staying `'other'`); a save
from before the Merchant existed loads without crashing and
`get_merchant()` then creates one; the donate-math example from this doc
(`90 + 40 + 75 + 0` exp pooled → `+2` levels, `5` exp carried, all donors
zeroed); full turnwheel reversal of a donation; and that a discount feat
changes the prep-market buy price by exactly its multiplier, restored to
baseline the instant the feat is removed.

### 13.5 Extending to every shop

Today only the prep-menu market (`PrepMarketState`) checks for a
Merchant. The event-driven `shop` command — `event_functions.shop` →
`game.state.change('shop')` → `ShopState` (`app/engine/general_states.py`,
e.g. `CAPITAL Vendor`'s `shop;Vulnerary,Potion,Fire,Heal`) — computes its
own prices independently (`general_states.py` around the `take_input`
`state == 'buy'`/`'sell'` branches) and does not look at the Merchant at
all right now.

**The central hook point, for both paths, is
`item_funcs.buy_price`/`item_funcs.sell_price`** (`app/engine/item_funcs.py`).
Every price display and every price actually charged funnels through
those two functions or their direct callers:

- `game_menus/menu_options.py` (`ItemOption`/shop-row rendering) calls
  `item_funcs.buy_price(owner, item)` / `sell_price(owner, item)` to
  decide what number is *displayed* next to an item.
- `PrepMarketState` and `ShopState` both call the same two functions to
  decide what is actually *charged* when a purchase or sale executes.

Because both the displayed price and the charged price already share this
one hook, making the Merchant's discount apply to every shop is a matter
of *where* the Merchant's modifier gets folded in, not building a new
price pipeline. Two options, in increasing order of reach:

1. **Per-state, like the prep market today**: add the same
   `merchant = game.get_unit(MERCHANT_NID); if merchant: value = int(value * skill_system.modify_buy_price(merchant, item))`
   guard to `ShopState`'s own price computations and to
   `game_menus/menu_options.py`'s display calls. This is the smallest
   diff, but it means every future shop-shaped state has to remember to
   add the same three lines — easy to miss, and it's what today's
   prep-market-only scope deliberately avoids doing globally.
2. **Inside `item_funcs.buy_price`/`sell_price` themselves**: fold the
   Merchant lookup into the shared functions once, so every caller (prep
   market, `ShopState`, menu display, and anything authored later) picks
   it up automatically with no per-state code. This is what
   `BACKLOG_AUDIT.md` calls making pricing "globally merchant-aware," and
   it was explicitly deferred for this pass — `item_funcs.buy_price`/
   `sell_price` currently only special-case the passed-in `unit` (the
   shopper), not a second, always-relevant Merchant unit, and folding
   that in cleanly (including the "don't create a Merchant just to price
   an item" guard from §13.3) is real design surface, not a one-line
   change.

**The user's intended model for option 2**, to guide whoever picks this
up: an event-driven shop should **inherit the same prep-market discount**
(the Merchant's `modify_buy_price`/`modify_sell_price` roll) rather than
having its own, separately-tuned discount curve — one Merchant, one
pricing reputation, applied everywhere. On top of that shared discount,
individual shops keep their own **special stock** (the item list passed
to `shop;...`/`game.market_items`) — *what* is for sale stays
per-shop-authored, but *how much cheaper* the Merchant makes it stays
uniform. The two axes (special stock vs. discount depth) are meant to
default to growing together as the Merchant levels — a higher-level
Merchant with a deeper discount feat is also assumed to unlock pricier
special stock — rather than being tuned as two independent authored
knobs per shop. Concretely, that argues for option 2 over option 1: a
single hook inside `item_funcs.buy_price`/`sell_price` keeps the discount
half of that relationship automatically uniform across every shop,
leaving only the stock lists as the per-shop authored piece.

## 14. Skill checks: a non-combat d20 roll that branches the story

A **Skill Check** lets one unit attempt a non-combat contest against
another — persuading a bandit to stand down, talking a guard out of
sounding an alarm, intimidating a prisoner — resolved on a d20 instead of
combat's hit/damage math, with the result branching an event exactly like a
`Choice` does.

The chain mirrors recruitment (§12) closely:

`add_skill_check;A;B;DC` → `SkillCheckAbility`
(`app/engine/abilities.py`) makes `A` show a "Skill Check" option when
adjacent to `B` → selecting it rolls the die and fires
`game.events.trigger(triggers.OnSkillCheck(unit, u, unit.position, result))`,
trigger nid `on_skill_check`, with `result` already containing the outcome.

Author-facing recipe:

```
"add_skill_check;Iska;Warden;14",   # Iska may attempt a DC 14 check on Warden
...
```

then, in a separate `on_skill_check` event (condition `unit2.nid ==
'Warden'`):

```
"if;result['success']",
    "speak;Warden;...Fine. Go on, then.",
    "change_ai;Warden;None",
"else",
    "speak;Warden;Nice try.",
    "add_group;WardenAlarm",
"end",
"remove_skill_check;Iska;Warden"
```

`result` is the exact dict `query_engine.roll_d20` returns —
`{'natural', 'total', 'success', 'band'}` — available in the event's
condition/body scope like any other trigger field (see `unit1`/`unit2` used
the same way in the `on_talk` recipe in §12). `band` is `'crit_fail'` on a
natural 1 and `'crit_success'` on a natural 20 regardless of DC, so a
one-in-twenty botch or triumph can be given its own branch:

```
"if;result['band'] == 'crit_success'",
    ...
"elif;result['band'] == 'crit_fail'",
    ...
"elif;result['success']",
    ...
"else",
    ...
"end"
```

**The modifier is `PERSUASION = SKL + LCK`** (`game_data/equations.json`),
not a new stat — there is no Charisma stat in this project (`stats.json` is
the ten vanilla FE stats), and equations are the data-only way to derive a
new number from existing ones (§4.3 shows the same pattern for `HIT`/`AVOID`).
Want a different flavor of check (e.g. an intimidation check that should
scale off `STR` instead)? Add another `DB.equations` entry and point that
check's `SkillCheckAbility` modifier lookup at it — no new stat, no engine
change.

**Always `remove_skill_check` after the check resolves**, same reasoning as
`remove_talk` in §12: `SkillCheckAbility.do()` deliberately does *not* remove
the registration itself (it relies on the event to decide whether the check
was one-shot or retryable — e.g. keep it registered on a `crit_fail` to
allow a second attempt, but always remove it once the outcome is accepted).

**The roll draws from the turnwheel-safe `other_random` stream, never
`combat_random`** — `query_engine.roll_d20` uses `game.get_random`
specifically so a skill check never perturbs replay of surrounding combat
rolls (see the Trap in `BACKLOG_AUDIT.md` §2 about `static_random.get_randint`
desyncing the turnwheel; this is why `roll_d20` was built on `get_random`
instead). Do not add a second RNG call path for skill checks — always go
through `query_engine.roll_d20`.

`tools/test_skill_check.py` is the headless proof: the ability is absent
with no registered pair and present once one is registered; a pinned seed
reproduces a deterministic pass and a deterministic fail across the same DC;
the `on_skill_check` trigger actually fires and carries the roll result;
`AddSkillCheck`/`RemoveSkillCheck` are turnwheel-reversible; and 100 checks
leave `combat_random` state byte-for-byte unchanged.

## 15. Dungeon floors: multi-floor levels without the overworld

A "dungeon floor" is just an ordinary level chained directly to the next
one **without** routing through the overworld map — e.g. Floor 1 → Floor 2
→ Floor 3 of the same dungeon, back-to-back, with the party's HP/guard/mana
carried across instead of being reset to full at the floor transition (which
is the default behavior for every other level-to-level transition).

Three pieces, all data-only:

1. **`go_to_overworld: false`** on the floor's `levels.json` entry (or simply
   omit it — this is already the field's default). This suppresses the
   overworld hop that would otherwise happen at `win_game`.
2. **`set_next_chapter;<next-floor-nid>`** in the floor's win event, run
   *before* `win_game`. This sets the game_var `_goto_level`, which
   `EventState.level_end()` (`app/events/event_state.py`) reads to pick the
   next level to load, instead of falling through to the overworld or the
   next array entry in `levels.json`.
3. **`"preserve_state_on_transition": true`** on the *departing* floor's
   `levels.json` entry, if that floor's damage should carry into the next
   one. `EventState.level_end()` reads this flag off the level you are
   *leaving* (`DB.levels.get(game.level.nid).preserve_state_on_transition`)
   and passes it through to `game.clean_up(preserve_hp=...)`.

```json
// Floor 1's levels.json entry
{
  "nid": "DUNGEON1", "name": "Dungeon — Floor 1",
  "go_to_overworld": false,
  "preserve_state_on_transition": true,
  ...
}
```

```
# DUNGEON1's win event, before win_game
"set_next_chapter;DUNGEON2",
"win_game"
```

**Party composition, inventory, and exp were already preserved across every
level transition** — that machinery predates this feature and needed no
changes. The only things `clean_up()` was unconditionally resetting on
every transition (independent of the destination) were **HP, guard gauge,
and mana** (`GameState.clean_up`, `app/engine/game_state.py`) — that full
heal is what `preserve_state_on_transition` now makes optional, floor by
floor. Leave the flag `false` (or omit it, since that's the default) on any
level where the traditional full-heal-on-arrival is still wanted — e.g. the
first floor of a dungeon coming from the overworld, or the last floor before
returning to it.

⚠️ Chaining without the overworld already worked end-to-end before this —
`set_next_chapter` → `_goto_level` → `EventState.level_end()` picking it up
is pre-existing plumbing (see `BACKLOG_AUDIT.md` §1/§4: "no event anywhere
uses `set_next_chapter`" was true only in the sense that no *content*
exercised it yet, not that the engine path was missing). What this feature
adds is solely the `preserve_state_on_transition` opt-in on top of that
already-working chain.

`tools/test_dungeon_floor.py` is the headless proof: `clean_up(preserve_hp=True)`
leaves a damaged unit damaged while the default (`preserve_hp=False`)
full-heals it; a level with `preserve_state_on_transition: true` routes
`preserve_hp=True` through `EventState.level_end()` (and `false`/default
routes `preserve_hp=False`); and party composition, inventory, and exp
survive the transition either way.
