# Field map

The field is the overworld that the party walks on between fights. It is a set of square maps written in YAML under
`proto-ts/world/`. Each map has tiles, spawns, exits to other maps, NPCs, objects and battle triggers. The leader
walks one square at a time, by keys, the pad or a tap. NPCs and objects block walking and are used from the next
square. Story conditions (`when`) show or hide NPCs, objects and triggers. Pure logic is in `src/world/` and has no
Phaser. `src/game/WorldScene.ts` draws the field and reads input (D-002).

All paths below are relative to `proto-ts/` unless they start with `../`.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/world/maps/*.yaml](../proto-ts/world/maps) | One field map each: `eldoria_market`, `north_road`, `gravewatch_approach`, `owl_roost`, `fortress_road` (Act 2, D-340). |
| [../proto-ts/world/npcs.yaml](../proto-ts/world/npcs.yaml) | The NPC registry: name, look, home map, bio, Encyclopedia id. Memory follows the id from map to map. |
| [../proto-ts/world/dialogue/*.yaml](../proto-ts/world/dialogue) | One dialogue tree each. See [cutscenes-and-dialogue.md](cutscenes-and-dialogue.md). |
| [../proto-ts/world/flags.yaml](../proto-ts/world/flags.yaml) | Story flags that only the field uses (`ford_cleared`, `north_road_chest`, `end_shown`, `owl_*`). |
| [../proto-ts/src/world/types.ts](../proto-ts/src/world/types.ts) | Field terrain, `WALKABLE`, `DEFAULT_LEGEND`, `WorldMap`, `Spawn`, `Exit`, `NpcPlacement`, `FieldObject`, `BattleTrigger`, `NpcDef`, `World`, `KNOWN`. |
| [../proto-ts/src/world/load.ts](../proto-ts/src/world/load.ts) | `buildWorld`, `loadWorld`, `withWorldFlags`, `ensureWorldFlags`. |
| [../proto-ts/src/world/field.ts](../proto-ts/src/world/field.ts) | `parseField`, `step`, `path`, `pathNextTo`, `activeNpcs`, `activeObjects`, `blockersFor`, `interactTarget`, `exitAt`, `exitTarget`, `triggerAt`, `spawnPos`, `afterBattle`, `openChest`. |
| [../proto-ts/src/world/validate.ts](../proto-ts/src/world/validate.ts) | `validateWorld`: the world checker. |
| [../proto-ts/src/world/gate.ts](../proto-ts/src/world/gate.ts) | `FieldGate`: when the field takes input (D-099). |
| [../proto-ts/src/world/camera.ts](../proto-ts/src/world/camera.ts) | `fieldGameSize`, `controlsLayout`, `fieldView`: canvas size, pad layout and camera. |
| [../proto-ts/src/world/labels.ts](../proto-ts/src/world/labels.ts) | `placeLabels`, `LABEL_GAP`: name labels that do not overlap (D-098). |
| [../proto-ts/src/world/npcs.ts](../proto-ts/src/world/npcs.ts) | NPC memory: `recordMeeting`, `changeStanding` (clamped to `STANDING_MIN` -3 and `STANDING_MAX` 3), `markSeen`. |
| [../proto-ts/src/world/dialogue.ts](../proto-ts/src/world/dialogue.ts) | `treeFor`, `startDialogue`, `hasNews` (the "!" badge). |
| [../proto-ts/src/world/reach.ts](../proto-ts/src/world/reach.ts) | `mapsFrom`, `reachableContent`, `battlesReachable`, `questDeadEnds`: what the party can reach from the start. |
| [../proto-ts/src/game/WorldScene.ts](../proto-ts/src/game/WorldScene.ts) | The Phaser scene: drawing, walking, input, the front info box, the `window.__world` test hook. |
| [../proto-ts/src/main.ts](../proto-ts/src/main.ts) | The field hooks (`talk`, `use`, `battle`, `menu`, `moved`) that open dialogues, windows and battles. |
| [../proto-ts/src/rpg/worldMap.ts](../proto-ts/src/rpg/worldMap.ts) | `worldMapView`, `travelTarget`: the region map screen and fast travel as data. |
| [../proto-ts/world/region.yaml](../proto-ts/world/region.yaml) | The region map: one point per field map, the roads, and the look of the land (D-351). |
| [../proto-ts/src/world/minimap.ts](../proto-ts/src/world/minimap.ts) | `minimapModel`: the minimap's squares and marks (D-352). |
| [../proto-ts/src/ui/minimapView.ts](../proto-ts/src/ui/minimapView.ts) | `mountMinimap`: the minimap on the field. |
| [../proto-ts/src/ui/mapView.ts](../proto-ts/src/ui/mapView.ts) | `mapSvg`, `openWorldMap`: the Map window (region map, place cards, Travel here). |
| [../proto-ts/src/rpg/codex.ts](../proto-ts/src/rpg/codex.ts) | `placeEntryId`, `npcEntryId`, `PLACE_ALIASES`, `NPC_PLACES`. |
| [../proto-ts/src/data/codex/world.ts](../proto-ts/src/data/codex/world.ts) | `PEOPLE_ENTRIES` and `PLACE_ENTRIES` for the Encyclopedia. |

## How it works

### The field maps

There are 12 field maps. The first five hold the story so far: `eldoria_market`, `north_road`, `gravewatch_approach`,
`owl_roost` and `fortress_road`. The other seven came with the bigger world (D-353) and are mostly empty for now:
open ground, a campfire, a sign or two and a few chests, with room for people, fights and quests later.

| Map | Size | Joins | What is there |
| --- | --- | --- | --- |
| `reedwater_crossing` | 30 x 20 | Gravewatch Approach (west), Sealed Ruin (north), Mirefen Marsh (east) | A river with two bridges, a campfire, a chest. |
| `mirefen_marsh` | 28 x 20 | Reedwater Crossing | Pools and reeds, a ruined hut with a chest. |
| `sealed_ruin` | 28 x 22 | Reedwater Crossing, Old Copper Mine | A walled courtyard, a sealed stone door (a sign), a chest. |
| `old_mine` | 30 x 22 | Sealed Ruin, Hill-Fort Approach | Tunnels with two chests at their ends. |
| `hillfort_approach` | 26 x 24 | Old Copper Mine, Old Fortress (west exit) | A road up to an old earthwork ring with a chest. |
| `bandit_woods` | 32 x 22 | Owl Roost (south exit), Empty Hamlet | Thick woods, narrow trails, an empty camp, three stashes. |
| `empty_hamlet` | 26 x 18 | Bandit Woods | Houses, a well, old fields, a chest. |

The seven add about 2,200 walkable squares to the 613 of the first five. None has a fight, an NPC or a painting yet.

### Tiles and terrain

Each map's `tiles` is a list of rows, one character per square. `DEFAULT_LEGEND` in `src/world/types.ts`:

| Char | Terrain | Walkable |
| --- | --- | --- |
| `.` | `grass` | yes |
| `=` | `road` | yes |
| `,` | `floor` | yes |
| `D` | `door` | yes |
| `B` | `bridge` | yes |
| `#` | `wall` | no |
| `~` | `water` | no |
| `T` | `tree` | no |
| `H` | `building` | no |
| `s` | `shrub` | no |

A map can add characters with its own `legend` map. No map on main uses one. Field terrain is a separate set from
battle terrain ([battle-maps.md](battle-maps.md)). The field has no movement cost: a square is walkable or not.

### Loading

1. `loadWorld()` reads every `world/**/*.yaml` with `import.meta.glob` and calls `buildWorld`.
2. `buildWorld` puts files under `/maps/` in `world.maps` by `id`, files under `/dialogue/` in `world.dialogues` by
   `id` (or the file name), `npcs.yaml` in `world.npcs`, and `flags.yaml` in `world.flags`. Missing lists on a map
   become `[]`.
3. `withWorldFlags(story, world)` adds the field flags to the story flags. `ensureWorldFlags` gives an older save
   the defaults (D-061).

### Walking

- `WorldScene` keeps `pos` (`map`, `x`, `y`, `facing`). The save stores it in `state.world`.
- Keys: arrows or W, A, S, D step. Space, Enter or E acts. Esc or M opens the menu. Shift or the B button runs.
- A step takes `STEP_MS` = 170 ms, `RUN_MS` = 95 ms when running, and 60 ms with reduced motion.
- A tap on a square walks there (`walkTo`). A tap on an NPC or object walks next to it (`pathNextTo`) and then uses
  it. Paths are breadth-first in 4 directions. The pad is the main input and a tap is an extra way (D-289).
- `blockersFor` gives the squares that NPCs and active objects stand on. They block walking (D-066).
- NPCs with `wander: N` take a step every 1400 ms, within N squares of their placed square.
- The party shows as the leader and up to 3 followers (`party.members.slice(0, 4)`).

### What a square does

After each step, `runSquare` checks, in this order:

1. An exit on the square: `changeMap(exitTarget(world, exit))`. The scene fades and restarts on the new map at the
   exit's `spawn`.
2. `hooks.moved()`. In `main.ts` this opens the place's Encyclopedia entry and autosaves on a new map, and
   autosaves every 25 steps.
3. A trigger on the square (`triggerAt`): the field pauses and calls `hooks.battle(trigger.battle)`. A trigger
   with `once: true` is skipped when `state.victories` has the battle. A trigger with `when` fires only while its
   condition holds (D-065).
4. A menu that was asked for during the step.
5. A tap target that waits: when the leader is now next to it, the leader turns and uses it.

After a field battle, `afterBattle(session, world, battleId, won)` runs the `on_win` effects of the first trigger
that names that battle. The fight itself is described in [battle-maps.md](battle-maps.md) and
[combat.md](combat.md).

### Acting and the front info box

- `interactTarget` gives the NPC or object on the square in front of the leader.
- `showFront` shows a box (`.f-info`, `data-testid="front-info"`) when the leader stops facing one (D-276). It
  holds the name, the first sentence of the NPC's `bio`, and the action: `A Talk` for an NPC; `A Read` for a sign;
  `A Open` for a chest; `A Enter` for an arena; `A Use` for every other object.
- Acting calls `hooks.talk(npcId)` for an NPC or `hooks.use(id, kind, ref)` for an object. The scene pauses before
  every hook, and the window that opens calls resume when it closes (D-064).

Object kinds and what `hooks.use` in `main.ts` opens:

| `kind` | Needs | Opens |
| --- | --- | --- |
| `sign` | `text` | `openNote` with the text |
| `chest` | `flag` (a bool flag), `loot` | `openChest` sets the flag and adds the loot, then a note. An open chest is empty. |
| `shrine` | `ref` in `KNOWN.respec` | `openRespec` |
| `shop` | `ref` in `KNOWN.shops` | `openStall` |
| `camp` | nothing | `openRest(..., 'camp')`: the free rest (D-263) |
| `inn` | nothing | `openRest(..., 'inn')`: the paid rest |
| `arena` | nothing | `openArena`: the Tutorial Arena (D-285) |

`redrawObject` in `WorldScene.ts` draws each object kind in code. `label: true` shows the object's name on the field.

### NPCs

- A placement in a map's `npcs` names a registry id (`npc`). The registry entry in `world/npcs.yaml` gives the name,
  `look`, `home`, `bio` and `codex`.
- The talk uses the dialogue tree with the placement's `dialogue` id, or else the tree with the NPC id (`treeFor`).
- The token is a pixel figure from `look.sprite` (`lookFigure` and `addFigure`, see
  [art-pipeline.md](art-pipeline.md)).
- `hasNews` puts a "!" on the name label when the NPC has something new to say.
- Three NPCs are places that you talk to: `crypt_door`, `forge_cellar` and `owl_nest`. `NPC_PLACES` in
  `src/rpg/codex.ts` maps them to place entries.
- Road bandits (D-345): `road_bandits` (North Road, once `ford_cleared`), `approach_bandits` (Gravewatch Approach, rank
  D) and `fortress_bandits` (the Old Fortress road, rank C) are ambushes (`ambush: true` on the placement, D-355): when
  the party comes onto the map by an exit or by fast travel while the band is there, its talk starts by itself. The
  dialogue offers the toll (50, 100 or 150 gp, only with that much gold) or a fight (`bandits_north_road`,
  `bandits_approach`, `bandits_fortress_road`); there is no way out. A paid or beaten band leaves for good (field flags
  of the same names). After a lost fight the party is back on the map, not arriving, so the band does not ask again
  until the next arrival. The three share one person entry (`NPC_ALIASES` in `src/rpg/codex.ts`).
- Roaming foe groups (D-355, `src/rpg/wild.ts`): a battle trigger with `near: 3`, `foe` (a figure from
  `src/rpg/castSprites.ts`), `name` and `once: true`. The field draws the figure and a red name on the trigger square,
  and the minimap marks it red (`foeGroups`). The fight starts when the leader steps from more than 3 squares away to
  within 3 (a diagonal counts as one, `squaresApart`); a step inside the range does not start it, so after a lost fight
  the party can walk away. Each of the seven new maps holds two groups; they come at guild rank E (Reedwater Crossing,
  Bandit Woods, the Empty Hamlet) or D (the others). The world checker requires the figure, `once`, and that no group
  stands within its range of a spawn or an exit.

### Exits and gates

- An exit is one square. When the leader steps on it, the party moves to map `to` at spawn `spawn`.
- A wide road uses two exits side by side with the same target (`north_road_w`, `north_road_e`).
- A gate that opens with the story is an exit with objects on it that have a `when`. In `eldoria_market` the
  `gate_bar_w` and `gate_bar_e` objects stand on the south gate while `gate_open` is false. The checker lets a
  blocker with a `when` close a way for a time.

### Camera and screen

- `fieldGameSize` sets the canvas size. `controlsLayout` picks the pad layout: `deck`, `wings`, `side` or `desk`
  (`DECK_CSS` 236, `WING_CSS` 164).
- `fieldView` sets the zoom (between 1 and 1.5), camera bounds and `followY`. On a touch screen (`center`), the
  leader stays in the middle of the band between the pads (D-269).
- `WorldScene.create` draws the tiles, then a painting if `public/maps/maps.json` has one for the map id
  (`addPaintedMap('field', map.id, ...)`). The camera can show a margin past the map edge. That margin repeats the edge
  squares, tinted `0x8f8f9a`. On main only
  `eldoria_market` is painted (D-265).

### The region map screen (D-351)

- `world/region.yaml` holds the region map: a 360 x 640 drawing, north up. Each field map has one point (`id` is the
  map id) with a `kind` (`town`, `site`, `fork`, `wild`), a spot `x, y` and the `spawn` that fast travel uses. A road
  joins two points whose maps share an exit; `via` bends it. `features` (rivers, streams, woods, hills, marsh, town
  walls) are only the look of the land, drawn in code until there is painted art.
- The world checker (`validateWorld`) requires a point for every field map, and a road for every pair of maps that
  share an exit, and the other way round.
- `worldMapView(world, story, state)` in `src/rpg/worldMap.ts` builds the data. A place is known when the party
  stands there or its place entry is open. A place one road from a known place shows as "?". Places further away are
  not drawn (D-223). A known place shows a red mark while a road bandit band (an NPC id ending in `_bandits`) waits
  there.
- `sitesAt` lists the fights and spots of each map. It is written by hand for each map id.
- `mapSvg` draws the map and `openWorldMap` opens the window from the menu's Map tile. The south gate road swings
  round the town walls to the ford (D-235). A tap on a place in the drawing brings its card into view.
- Fast travel: each known place other than the one the party stands on has a "Travel here" button on its card
  (`travelTarget`). It puts the party on that map's point spawn, saves and restarts the field. Not during the opening
  (`canFastTravel`), and not from a menu opened during a cutscene.

### Minimap (D-352)

- `minimapModel(world, story, state)` in `src/world/minimap.ts` gives the squares of the current map and its marks:
  exits, the party, people with news (the same test as the "!" on the field), chests (closed or open by their flag),
  the campfire, shop, inn and shrine. An object or NPC shows only while its `when` holds. Signs are not marked.
- `mountMinimap` in `src/ui/minimapView.ts` draws it on a canvas in the top-left corner, at 3 to 8 pixels a square
  (`minimapScale`), and only while the field is on (`minimap.css`). A button above it shows or hides it; the choice
  is kept on the device (`localStorage` key `eldoria.minimap`). `main.ts` mounts it at each field start and draws it
  again after each step and each change to the save.

### Test hook

`window.__world` holds `scene`, `pos`, `tileToClient(x, y)`, `isIdle()`, `walkTo(x, y)` and `layout()`. The browser
scripts use it to find squares and to wait. `scripts/browser-walk.mjs` uses it only to read; it walks by real input
(D-170).

## Data shape

```ts
// src/world/types.ts
interface WorldMap {
  id: string; title: string; legend?: Record<string, Terrain>;
  tiles: string[]; spawns: Spawn[]; exits: Exit[];
  npcs: NpcPlacement[]; objects: FieldObject[]; triggers: BattleTrigger[];
}
interface Spawn extends Pos { id: string; facing: Facing }
interface Exit extends Pos { id: string; to: string; spawn: string }
interface NpcPlacement extends Pos { id: string; npc: string; facing?: Facing; when?: Condition; wander?: number; dialogue?: string }
interface FieldObject extends Pos {
  id: string; kind: ObjectKind; name: string; when?: Condition;
  text?: string; flag?: string; loot?: Loot; ref?: string; label?: boolean;
}
interface BattleTrigger extends Pos { id: string; battle: string; when?: Condition; once?: boolean; on_win?: Effect[] }
interface NpcDef { id: string; name: string; look: Look; home: string; bio: string; codex: string }
```

Example, `world/maps/owl_roost.yaml` (comments removed):

```yaml
id: owl_roost
title: "Owl Roost"
tiles:
  - "TTTTTTTTTTTT"
  - "T####,####TT"
  - "T####,####TT"
  - "T.T..,..T..T"
  - "T....==....T"
  - "=======....T"
  - "T..s.....s.T"
  - "TTTTTTTTTTTT"
spawns:
  - { id: from_north_road, x: 1, y: 5, facing: right }
exits:
  - { id: north_road, x: 0, y: 5, to: north_road, spawn: from_owl_roost }
npcs:
  - { id: owl_nest, npc: owl_nest, x: 5, y: 1, facing: down }
  - { id: wren, npc: wren, x: 7, y: 6, facing: up }
  - id: tamsin
    npc: tamsin
    dialogue: owl_tamsin
    x: 5
    y: 3
    facing: down
    when:
      all:
        - { party_has: "mode:custom" }
        - { flag: haterades_attitude, is: rival }
        - { quest: giant_owl_egg, is: active }
        - { flag: owl_tamsin, is: none }
        - { flag: owl_egg, is: none }
        - { flag: owl_hen, is: asleep }
objects:
  - id: camp
    kind: camp
    name: "Campfire"
    label: true
    x: 9
    y: 5
  - id: roost_sign
    kind: sign
    name: "Hunter's marker"
    x: 3
    y: 3
    text: "OWL ROOST. A giant owl nests on the ledge above. She sleeps by day and hears everything. Keep your voice down."
triggers:
  - id: hen_strikes
    x: 5
    y: 2
    battle: owl_roost
    once: true
    when: { flag: owl_hen, is: alert }
    on_win: [ { set: { owl_hen: slain, owl_egg: carried } } ]
```

Registry entry, `world/npcs.yaml` (`veras`):

```yaml
  - id: veras
    name: Veras
    look: { color: "#d9a441", shape: circle, sprite: npc-veras }
    home: eldoria_market
    bio: "A market trader with a loud stall and a long memory. Sells rope, oil and potions."
    codex: person.veras
```

Field flag, `world/flags.yaml` (`north_road_chest`):

```yaml
  north_road_chest:  { type: bool, default: false, about: "The party opened the chest by the North Road." }
```

### What the checker requires

`validateWorld(world, story, KNOWN)` returns a list of errors. `tests/world.test.ts` expects it to be empty.

| Area | Rule |
| --- | --- |
| Rows | Every row has the width of row 0. Every character is in the legend. |
| Placement | Every spawn, exit, NPC, object and trigger is inside the map, on walkable terrain, with an id unique on that map. |
| Spawns | At least one. Not on an NPC or object with no `when`, not on an exit, not on a trigger. |
| Exits | `to` is a field map. `spawn` is a spawn on that map, on walkable terrain. Nothing stands on an exit or trigger. |
| Reach | Every NPC, object, exit, trigger and spawn can be reached on foot from the first spawn. Only blockers with no `when` count as standing. |
| NPC placements | `npc` is in `world/npcs.yaml`. A dialogue tree with `dialogue` or the NPC id exists. |
| Objects | Known `kind`. A `name`. A sign has `text`. A chest has a bool `flag` and `loot`. A shop `ref` is in `KNOWN.shops`, a shrine `ref` in `KNOWN.respec`. |
| Triggers | `battle` is in `KNOWN.battles` or is a story map id. `when` and `on_win` are valid. |
| Registry | Each NPC has `name`, `look.color`, a known `look.shape`, a `look.sprite` that exists (a code figure or a sprite sheet in `__SPRITE_FILES__`), a `home` that is a field map, a `codex` id and a dialogue tree. |
| Dialogue | Each tree has a root node with no `when` and no `once`. Every node that is not a root is reached by an option. |
| Flags | A field flag id is not also a story flag id. |
| Staged cutscenes | Their map exists and every square they name is walkable. |

## How to add a new field map

1. Write `world/maps/<id>.yaml` with `id`, `title`, `tiles`, at least one spawn, and the exits. Use only characters in
   `DEFAULT_LEGEND`, or add a `legend`.
2. For each exit, add the exit back on the target map, and a spawn on each map that the other map's exit names. Put
   the spawn one square in from the exit, not on it.
3. Add NPCs, objects and triggers. See the next two sections.
4. Add a place entry in `PLACE_ENTRIES` in `src/data/codex/world.ts` with id `place.<id with - for _>`, or add the map
   id to `PLACE_ALIASES` in `src/rpg/codex.ts` to share an entry. `tests/polish.test.ts` fails without one.
5. Add a point for the map to `world/region.yaml`, at least 40 units from the other points, and a road to each map it
   shares an exit with. The world checker fails without them. Add its fights and spots to `sitesAt` in
   `src/rpg/worldMap.ts`.
6. Add the id to the `MAPS` list in `tests/world.test.ts`.
7. Optional: paint it as kind `field` (see "How to repaint a map" in [art-pipeline.md](art-pipeline.md)).
8. Run `npx vitest run tests/world.test.ts tests/world-map.test.ts tests/polish.test.ts tests/look.test.ts`.

## How to add an NPC

1. Add an entry to `world/npcs.yaml`: `id`, `name`, `look` (`color`, `shape`, `sprite`), `home` (a field map id),
   `bio`, `codex`.
2. Give it a figure. Add a code figure to `CAST_FIGURES` in `src/rpg/castSprites.ts`, or add a sprite sheet
   `public/sprites/<sprite>.png` and `.json` (see "How to add a new character sprite" in
   [art-pipeline.md](art-pipeline.md)). `look.sprite` is that id.
3. Write `world/dialogue/<id>.yaml` with `id`, `npc` and `nodes`. One root node must have no `when` and no `once`.
4. Add a person entry in `PEOPLE_ENTRIES` in `src/data/codex/world.ts` with the `codex` id. `npcEntryId(id)` must
   also give an entry: `person.<id with - for _>`, or a row in `NPC_PLACES` for a place that you talk to.
5. Place it in a map's `npcs`: `{ id, npc, x, y, facing }`, with `when`, `wander` or `dialogue` as needed. The square
   must be walkable and reachable.
6. Run `npx vitest run tests/world.test.ts tests/polish.test.ts tests/look.test.ts tests/dialogue.test.ts`.

## How to add a field object

1. Pick a `kind` from `ObjectKind`.
2. Add it to a map's `objects` with `id`, `kind`, `name`, `x`, `y`, and the fields that kind needs (table above).
   Add `label: true` to show its name, and `when` to show it only in some story states.
3. For a chest, add a bool flag to `world/flags.yaml` and use it as `flag`.
4. For a shop or a shrine, `ref` must be in `KNOWN` in `src/world/types.ts`.
5. Run `npx vitest run tests/world.test.ts`.

To add a new object kind:

1. Add it to `ObjectKind` and `OBJECT_KINDS` in `src/world/types.ts`.
2. Draw it in `redrawObject` in `src/game/WorldScene.ts`. Pick its verb in `showFront`.
3. Add a `case` to the `use` hook in `src/main.ts`.
4. Add its field rules to the object checks in `src/world/validate.ts`, and a test in `tests/world.test.ts`.
5. Run `npx tsc --noEmit` and `npx vitest run tests/world.test.ts`.

## Tests

| Test file | What it checks |
| --- | --- |
| `tests/world.test.ts` | The world data passes `validateWorld`; walking, exits, NPC placement, the ford trigger, chests; the checker catches broken maps. |
| `tests/world-camera.test.ts` | Canvas size, pad layouts, zoom and camera bounds on many screens. |
| `tests/world-gate.test.ts` | `FieldGate`: menu during a step, arrival while paused, map change. |
| `tests/world-map.test.ts` | Every field map has a region point; roads match exits; known and "?" places; sites; fast travel; bandit marks. |
| `tests/polish.test.ts` | Encyclopedia entries for every field map and every NPC. |
| `tests/look.test.ts` | Every NPC has `look.sprite`; pixel figures; staged cutscenes. |
| `tests/dialogue.test.ts` | Dialogue trees, memory and standing. |
| `tests/owl-egg.test.ts` | The roost on foot: exits both ways, the battle and the quest end are reachable. |

Commands, from `proto-ts/`:

```sh
npx vitest run tests/world.test.ts tests/world-map.test.ts tests/world-camera.test.ts tests/world-gate.test.ts
npx vitest run
```

CI browser checks (`.github/workflows/proto-ts.yml`): `scripts/browser-walk.mjs` walks the main route by real input
on a phone (`WALK_ONLY=phone`) and a desktop (`WALK_ONLY=desktop`). `scripts/browser-owl-camp.mjs` plays the owl egg
job and the camp through the page's test hooks.

## Known gaps

- `sitesAt` in `src/rpg/worldMap.ts` is written by hand for each map. A new map has no sites until you add them.
- `KNOWN` in `src/world/types.ts` is a hand list. A new shop, respec view or field battle must be added there.
- The field has no movement cost and no terrain effects. Shrubs, trees and water only block.
- A trigger fires only when the leader steps on its square. There is no way to start a fight by facing a foe.
- Only `eldoria_market` has a painting. The other field maps draw from tiles.
- The seven maps of D-353 have no NPCs, fights or quests yet, and no story gate: the party can walk in from the start.
- `afterBattle` runs the `on_win` of the first trigger that names the battle. Two triggers for one battle with
  different `on_win` lists do not work.
- The `place.north-road` entry in `src/data/codex/world.ts` says the road runs from Eldoria's south gate. In the
  world data the north road leaves the market by its north exits.

## Related

- [battle-maps.md](battle-maps.md): the fights that triggers start.
- [cutscenes-and-dialogue.md](cutscenes-and-dialogue.md): dialogue trees, conditions and staged cutscenes.
- [story.md](story.md): story flags, quests and effects.
- [art-pipeline.md](art-pipeline.md): NPC figures, field tiles and the painted layer.
- [ui-and-controls.md](ui-and-controls.md): the pad, the menu and the windows.
- [encyclopedia.md](encyclopedia.md): place and person entries.
- [saves.md](saves.md): `state.world` and autosave.
- [testing.md](testing.md), [ci-and-deploy.md](ci-and-deploy.md).
- Decisions: D-002, D-061, D-064, D-065, D-066, D-098, D-099, D-170, D-191, D-220, D-223, D-235, D-263, D-265,
  D-269, D-276, D-285, D-289.
