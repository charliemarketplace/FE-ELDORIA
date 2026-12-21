# Battle maps

A battle map is the square grid that a fight is played on. Each square has one terrain. The terrain sets the
movement cost, cover, concealment, higher ground, and whether the square can burn or break. In the code, a map is a
`GridMap` (`src/rules/grid.ts`) built from text rows, one character per square. The rules read only the grid. A
tile atlas and an optional painted picture draw the grid on screen, but they change no rule.

All paths below are relative to `proto-ts/` unless they start with `../`.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/src/rules/grid.ts](../proto-ts/src/rules/grid.ts) | `GridMap`, `Pos`, `key`, `distanceSquares`, `reachable`, `walkPath`, `lineOfSight`, `hasCover`, `spreadSquares`. Pure rules, no Phaser. |
| [../proto-ts/src/rules/terrain.ts](../proto-ts/src/rules/terrain.ts) | `TerrainId`, the `Terrain` and `ObjectStats` types, the `TERRAIN` table and the `LEGEND` (character to terrain id). |
| [../proto-ts/src/data/maps.ts](../proto-ts/src/data/maps.ts) | `GRAVEWATCH_FORD` and `MAPS` (the maps that `tests/map.test.ts` checks). |
| [../proto-ts/src/data/arenas.ts](../proto-ts/src/data/arenas.ts) | Market Square: `marketSquare()`, `MARKET_SQUARE`, `ARENAS`, `FORGE_CART`, `BET_HERO_SQUARES`, `BET_FOE_SQUARES`. |
| [../proto-ts/src/rpg/arenas.ts](../proto-ts/src/rpg/arenas.ts) | Owl Roost: `OWL_ROOST`, `OWL_NEST_SQUARE`, `OWL_HERO_SQUARES`. Also `startDuel`, `startOwlRoost`, `withSupports`. |
| [../proto-ts/src/rpg/tutorialArena.ts](../proto-ts/src/rpg/tutorialArena.ts) | Tutorial Arena: `TUTORIAL_ARENA`, `ARENA_HERO_SQUARES`, `ARENA_FOE_SQUARES`. |
| [../proto-ts/src/rpg/battles.ts](../proto-ts/src/rpg/battles.ts) | `FIELD_BATTLES`, `battleSetup`, `foesFor`, `foeCount`, `startFieldBattle`, `openFieldBattle`. Which map and which squares each field battle uses, and its story map, zones and foe groups. |
| [../proto-ts/src/rpg/battleStory.ts](../proto-ts/src/rpg/battleStory.ts) | `watchBattle`, `battleStoryEvents`, `battleStoryStep`, `mapActionNotes`: story events during a fight (D-312). |
| [../proto-ts/src/scenario.ts](../proto-ts/src/scenario.ts) | `FIGHTS` and `newBattle` for the plain prototype (`?mode=battle`). |
| [../proto-ts/src/data/roster.ts](../proto-ts/src/data/roster.ts) | `SCENARIO_UNITS` and `MUMMY_UNITS`: the prototype's units and their start squares. |
| [../proto-ts/src/rules/battle.ts](../proto-ts/src/rules/battle.ts) | `Battle`: copies the map, applies terrain in movement, attacks, doors, smashing and fire. |
| [../proto-ts/src/rules/ai.ts](../proto-ts/src/rules/ai.ts) | `holdsGround`: a foe with `guardsWithin` stays on its square until a hero comes close or hurts it. |
| [../proto-ts/story/maps/*.yaml](../proto-ts/story/maps) | Story maps: title, size, features, foes, objectives and story triggers. They hold no grid. |
| [../proto-ts/src/game/BattleScene.ts](../proto-ts/src/game/BattleScene.ts) | Draws the map: `preload`, `create`, `paintTile`. |
| [../proto-ts/src/game/tiles.ts](../proto-ts/src/game/tiles.ts) | `preloadTiles`, `TilePainter`: draws a square from the tile atlas or the code-drawn texture. |
| [../proto-ts/src/game/tilePick.ts](../proto-ts/src/game/tilePick.ts) | `tileFrames`, `pickVariant`, `edgeFrame`, `squareHash`: which atlas frame draws a square. Pure, tested. |
| [../proto-ts/src/game/paintedMap.ts](../proto-ts/src/game/paintedMap.ts) | `paintedMapFor`, `paintingFile`, `preloadPaintedMap`, `addPaintedMap`, `PAINT_DEPTH`, `CHANGED_TILE_DEPTH`. |
| [../proto-ts/src/game/art.ts](../proto-ts/src/game/art.ts) | `makeTerrainTextures`: one code-drawn 48 px texture `t-<id>` for each battle terrain. |
| [../proto-ts/src/game/layout.ts](../proto-ts/src/game/layout.ts) | `TILE = 48`: screen pixels per square. |
| [../proto-ts/public/tiles/terrain.json](../proto-ts/public/tiles/terrain.json) | Terrain id to weighted atlas frames and edge overlays. Built by `scripts/slice_tiles.py`. |
| [../proto-ts/maps-src/maps.json](../proto-ts/maps-src/maps.json) | Painted maps: kind, name, rows, Muse `look` line, and `px` (128). |
| [../proto-ts/public/maps/](../proto-ts/public/maps) | Built paintings (`<id>.webp`, `<id>-sm.webp`) and `maps.json`. Has its own README. |
| [../proto-ts/scripts/paint_maps.py](../proto-ts/scripts/paint_maps.py) | `guide` and `build` commands for painted maps. |
| [../proto-ts/scripts/paint_fixes/market_square.py](../proto-ts/scripts/paint_fixes/market_square.py) | Moves objects in the Market Square painting onto their squares (D-268). |
| [../proto-ts/tests/map.test.ts](../proto-ts/tests/map.test.ts) | Checks each map in `MAPS` and the Gravewatch Ford layout. |
| [../proto-ts/tests/painted-maps.test.ts](../proto-ts/tests/painted-maps.test.ts) | Checks that each painting matches its game map and has both image sizes. |
| [../proto-ts/tests/tiles.test.ts](../proto-ts/tests/tiles.test.ts) | Checks `pickVariant`, `edgeFrame` and `tileFrames`. |

## How it works

### The grid

1. A map is `new GridMap(name, rows)`. Each row is a string. Each character is looked up in `LEGEND`.
   The constructor throws when a row has a different length or a character is not in `LEGEND`.
2. `x` counts columns from 0 at the left. `y` counts rows from 0 at the top. `key(p)` is the string `"x,y"`.
3. One square is 5 feet. `distanceSquares(a, b)` uses the SRD rule: every second diagonal counts as 2 squares.
   `distanceFeet` is that number times 5.
4. On screen, one square is `TILE` = 48 px (`src/game/layout.ts`). The battle camera uses the map's own width and
   height, so a small map is drawn larger and centred (D-238).
5. `new Battle(map, setup, seed)` calls `map.clone()`. A fire, an opened door or a broken palisade changes the
   copy only. `Battle.mapSource()` rebuilds the map from its original rows, for undo and replay.

### Terrain rules

The `TERRAIN` table in `src/rules/terrain.ts` holds one `Terrain` per `TerrainId`. The fields that matter:

| Field | Effect in `Battle` |
| --- | --- |
| `passable` | `false`: no unit can enter. `reachable` and `walkPath` skip the square. |
| `cost` | Squares of movement to enter orthogonally. Difficult terrain is 2. A diagonal into a square with cost over 1 costs `ceil(cost * 1.5)` (3 for cost 2). |
| `concealment` | Miss chance in percent against a unit on the square. Undergrowth (`forest`) is 20. |
| `blocksSight` | Blocks line of sight and line of effect, so it gives cover. Walls, palisades and closed doors. |
| `high` | Higher ground: +1 on melee attacks from this square against a target on a square that is not `high`. |
| `flammable`, `burnsTo` | The square can catch fire (house rule HR-FIRE). When the fire ends, the square becomes `burnsTo`. |
| `object` | A breakable square: `hp`, `hardness`, `ac`, `breaksTo` (house rule HR-WALL). |
| `door` | `'closed'` or `'open'`. A unit next to it opens or closes it as a move action. |

Terrain on main at commit 02b854f:

| Char | Id | Name | Pass | Cost | Other |
| --- | --- | --- | --- | --- | --- |
| `.` | `grass` | Grass | yes | 1 | |
| `=` | `road` | Road | yes | 1 | |
| `B` | `bridge` | Wooden bridge | yes | 1 | Burns to `charredBridge` |
| `T` | `forest` | Undergrowth | yes | 2 | 20 % concealment, burns to `ash` |
| `r` | `rubble` | Rubble | yes | 2 | |
| `^` | `hill` | Hill | yes | 2 | High ground |
| `g` | `grave` | Grave mound | yes | 2 | |
| `~` | `water` | Deep water | no | | Does not block sight |
| `#` | `wall` | Stone wall | no | | Blocks sight |
| `w` | `woodwall` | Wooden palisade | no | | Blocks sight. Object: 30 hp, hardness 5, AC 3, breaks to `rubble` |
| `+` | `doorClosed` | Closed door | no | | Blocks sight. Object: 15 hp, hardness 5, AC 3, breaks to `doorway` |
| `/` | `doorOpen` | Open door | yes | 1 | |
| none | `doorway` | Broken door | yes | 1 | Only from a broken door |
| none | `ash` | Burnt ground | yes | 1 | Only from fire |
| none | `charredBridge` | Charred bridge | yes | 2 | Only from fire |

### Movement

`reachable(map, start, budgetSquares, rules)` returns every square a unit can reach with one move, with the path.

- Diagonals cost 1, 2, 1, 2 (the parity is tracked per path).
- No diagonal step past the corner of an impassable square.
- Allies can be passed but not ended on. Enemies block.
- Of the legal paths to a square, the default (`prefer: 'safe'`) keeps the one with the fewest attacks of
  opportunity, then the fewest hazard squares (such as fire), then the lowest cost. `prefer: 'short'` keeps the cheapest.
- `Battle.enterCost(p)` adds spell effects to the terrain cost: grease doubles the cost (HR-GREASE), Entangle's
  plants make it at least 2 (HR-ENTANGLE).
- `Battle.hampered(p)` is true when the enter cost is over 1. A 5-foot step cannot go into such a square.
- `walkPath` checks one route that the player drew square by square (D-261), with the same rules.

### Sight, cover and area

- `lineOfSight(map, a, b)` draws a line between square centres. A square with `blocksSight` on the line blocks
  it. Units and undergrowth do not block it.
- `hasCover(map, a, b, blocks, melee)` uses the SRD corner rule for ranged attacks. For adjacent melee, cover
  exists only across the corner of a blocking square. Cover is +4 AC (`Battle.acBonuses`). Against ranged
  attacks, other creatures also give +4 soft cover (`softBlock`).
- `spreadSquares(map, origin, radiusFeet)` gives the squares of a radius spread from the top-left corner of
  `origin`.

### Doors, palisades and fire

- Door: the command `{ t: 'door', at }`. `Battle.doorAt(u, at)` is true when the door is next to the unit, and
  for an open door, when no unit stands in it. The command uses a move action and swaps `doorClosed` and
  `doorOpen`.
- Smash: the command `{ t: 'smash', at, weapon }` on a square with `object`. It uses a standard action and a melee
  weapon. The roll must beat the object's AC 3. Damage minus hardness comes off the object's hit points, which
  `Battle.objectHp` keeps per square. At 0 hp the square becomes `breaksTo`. A closed door breaks to `doorway`.
  A palisade breaks to `rubble`.
- Fire: `Battle.ignite(p)` lights a `flammable` square for `FIRE_ROUNDS` = 3 rounds. At the start of each round a
  fire tries to spread to each orthogonal flammable square: a d20 roll of `FIRE_SPREAD_DC` = 15 or more lights
  it. When a fire ends, the square becomes its `burnsTo` terrain and the scene redraws the square. Alchemist's fire,
  Fireball and Lightning Bolt call `ignite` on the squares they hit (D-338).
- Each terrain change emits the event `{ kind: 'terrain', at }`. `BattleScene` redraws that square.

### Deploy squares and foe placement

There is no deploy step. Each map has fixed start squares, listed best first. Heroes who still have hit points
take the squares in party order. Heroes past the end of the list are left out of the fight.

| Battle id | Map | Hero squares | Foe squares |
| --- | --- | --- | --- |
| `gravewatch_ford` | `GRAVEWATCH_FORD` | `HERO_SQUARES` in `battles.ts` (the 7 Haterade squares of `SCENARIO_UNITS`, west bank) | `FORD_FOES`, first `foeCount(partySize, difficulty)` of 8 (D-012) |
| `gravewatch_crypt` | `GRAVEWATCH_FORD` | `HERO_SQUARES` | One crypt mummy at 14,2 (`foesFor`) |
| `training` | `GRAVEWATCH_FORD` | `HERO_SQUARES` | The 3 fire beetles of `FORD_FOES` |
| `market_duel` | `marketSquare({ forgeCart })` | `BET_HERO_SQUARES`, the duel lead first (`duelSetup`) | `BET_FOE_SQUARES`: Theodogre, then the rival Haterades |
| `owl_roost` | `OWL_ROOST` | `OWL_HERO_SQUARES` | The hen at `OWL_NEST_SQUARE` |
| Tutorial Arena waves | `TUTORIAL_ARENA` | `ARENA_HERO_SQUARES` | `ARENA_FOE_SQUARES` |
| Trial floors 1 to 5 (D-325) | `STORM_CAVERN`, `FUNGAL_MIRE`, `FROZEN_HALL`, `EMBER_RIFT`, `SANDSTORM_CRYPT` in `src/data/depths.ts` | 7 squares each (`*_HERO_SQUARES`) | `trialFoes` in `battles.ts`; counts scale with `trialCount` |
| `?mode=battle` ghouls, mummy | `GRAVEWATCH_FORD` | `SCENARIO_UNITS`, `MUMMY_UNITS` | same lists |

A foe with `guardsWithin` on its `UnitDef` holds its square until a hero is within that many squares or the foe
is hurt (`holdsGround` in `src/rules/ai.ts`). The mummy has 4. The owl hen has 3.

### How a field battle picks its map

1. The field or a dialogue asks for a battle id. `main.ts` calls `openFieldBattle(session, battleId)`.
2. `openFieldBattle` fires the story map's `battle_start` triggers (`storyEventsFor`), then calls
   `startFieldBattle` with the map actions that those triggers queued.
3. `startFieldBattle` sends `market_duel` to `startDuel` and `owl_roost` to `startOwlRoost`. Every other id is
   built on `GRAVEWATCH_FORD` with `battleSetup`.
4. `FIELD_BATTLES[battleId].storyMap` names the story map in `story/maps/` whose triggers run at the start, during
   the fight, at the win and at the loss. Cutscenes and choices that `battle_start` queued play before the fight
   starts (D-311).

### Story events during a fight

`main.ts` makes a watch for the battle (`watchBattle(FIELD_BATTLES[id])`, null with no story map). The battle scene
calls `BattleHooks.story` with each HUD refresh, and `endBattle` makes one last call. Each call fires the events
since the last one through `battleStoryStep` (D-312):

| Event | When | `target` |
| --- | --- | --- |
| `round_start` | Once for each new round, round 1 too, in order. | (none; `round` is the round number) |
| `foe_defeated` | A foe goes down. A foe group goes down: its last member is down. | The foe's unit id (for example `mummy`, `theodogre`, `rival_tamsin`), or the group id in `foeGroups`. |
| `unit_enters_zone` | A hero steps onto a square of the zone from outside it. Foes do not count. | The zone id in `zones`. |

`zones` (zone id to squares) and `foeGroups` (group id to unit ids) are optional fields of the `FieldBattle` entry.
`frozen_hall` has the foe group `all_mephits`. `sandstorm_crypt` has the zones `true_exit`, `wrong_gate` and
`sarcophagus`.

| Battle | Story map | Events its triggers use |
| --- | --- | --- |
| `market_duel` | `market_duel` | `battle_start` (`remove_forge_cart`), `round_start` round 8 (`saldana_ends_duel`: a toast that this is the last round), `battle_won`, `battle_lost` (the bet). |
| `gravewatch_crypt` | `gravewatch_crypt` | `battle_won` (`crypt_cleared`). |
| `storm_cavern`, `fungal_mire`, `frozen_hall`, `ember_rift`, `sandstorm_crypt` | same id | `battle_start` (choices, pamphlet, broadcast), `round_start`, `foe_defeated`, `unit_enters_zone`, `battle_won` (`trials_done`, `xp`). |
| `gravewatch_ford`, `owl_roost`, `training` | none | None. The ford and the owl roost set their flags in the field trigger's `on_win` (`world/maps`). |

Story maps in `story/maps/` describe the fight in words: `size`, `features`, `foes`, `objectives`. Each is tied to a
field battle. Of the map actions, only `remove_forge_cart` changes a map: `duelTerms` reads it and
`marketSquare({ forgeCart: false })` puts cobbles on the cart square (D-118). `enemy_full_info` changes the floor 5
foes (they do not hold back), and `reveal_exit` adds a log line. `saldana_ends_duel`, `bounty_closed`, `wake_mummy`
and `spawn_ghoul_battalion` show a line (`mapActionNotes`); the battle's own units and rules do the rest.

### Drawing a battle map

`BattleScene.preload` queues the sprite sheets, the tile atlas (`preloadTiles`) and the painting for the map
name (`preloadPaintedMap(this, 'battle', map.name)`). `BattleScene.create` then:

1. Calls `makeTerrainTextures`, which draws one texture `t-<id>` per terrain in code.
2. Makes a `TilePainter`. Its `set` is the parsed `terrain.json`, or `null` when the atlas is missing.
3. Calls `addPaintedMap`. It returns a lookup of the painted layout, or `null` when there is no painting for the
   map name or the size differs.
4. Calls `paintTile(p)` for every square. `TilePainter.paint` asks `tileFrames` for a base frame and an edge
   frame. With no atlas entry for the id, it uses the texture `t-<id>`.
5. Over a painting, a square whose terrain id still equals the painted layout stays at depth 0, under the
   painting. A square that differs (an opened door, a burned bridge, a broken palisade, no forge cart) draws at
   `CHANGED_TILE_DEPTH` (0.6), above the painting (D-266).
6. Draws the grid lines at depth 1, with 16 % black over a painting and 7 % without (D-267).

Depths: tiles 0, painting `PAINT_DEPTH` 0.5, changed tiles 0.6, grid 1, fields (grease, plants, fire) 2, move and
range overlays 3, unit tokens 10 plus the row, route plan 40, cursor 41.

### Tile picking

`tileFrames(set, id, x, y, at)` in `src/game/tilePick.ts`:

- `pickVariant` picks one of the id's weighted variants with `squareHash(x, y)`. The same square always gets the
  same frame.
- `edgeFrame` adds a see-through overlay where a neighbour is other ground. Sides: N 1, E 2, S 4, W 8. Corners:
  NE 1, SE 2, SW 4, NW 8, set only when both sides of the corner are the same ground. The frame name is
  `${prefix}${sides}-${corners}`. Ids in the edge's `same` list count as the same ground. The map border never
  gets an edge.

`scripts/tile_preview.py` uses the same hash, so its preview matches the game.

### The painted layer

A painting is one Muse picture of a whole map, drawn over the tiles (D-265). It changes no rule.

- `maps-src/maps.json` lists each painting: `kind` (`battle` or `field`), `name` (the `GridMap` name, or the field
  map id), `rows` (the layout it shows) and `look` (the scene for the Muse prompt).
- `python3 scripts/paint_maps.py guide <id>` draws `maps-src/<id>-guide.png` from the tile atlas. Muse paints
  with the guide as the reference image.
- `python3 scripts/paint_maps.py build` resizes `maps-src/<id>-paint.webp` to 128 px a square (`<id>.webp`) and
  64 px a square (`<id>-sm.webp`) in `public/maps/`, and writes `public/maps/maps.json`.
- `vite.config.ts` reads `public/maps/maps.json` into `__PAINTED_MAPS__` at build time.
- `paintingFile` gives the 128 px file to screens with a device pixel ratio of 1.5 or more, and the 64 px file
  to others (D-267).
- When Muse puts an object off its square, a fix script moves it before `build`
  (`scripts/paint_fixes/market_square.py`, D-268).

Painted on main: `gravewatch-ford`, `market-square`, `owl-roost` (battle) and `eldoria-market` (field).

## Data shape

A battle map is a `GridMap` built from rows. Start squares are `Pos[]`:

```ts
// src/rules/grid.ts
export interface Pos { x: number; y: number }
export class GridMap { constructor(readonly name: string, readonly rows: string[]) }

// src/rules/terrain.ts
export interface Terrain {
  id: TerrainId; name: string; passable: boolean; cost: number; concealment: number;
  blocksSight: boolean; high: boolean; flammable: boolean; burnsTo?: TerrainId;
  object?: ObjectStats; door?: 'closed' | 'open';
}
```

Example, `src/rpg/arenas.ts`, the Owl Roost:

```ts
const OWL_ROWS = [
  '####^^^###',
  '##.^^^^^##',
  '#T....^^.#',
  '#..r.....#',
  'TT...r..T#',
  'T.......TT',
  '==....T..T',
  '===..TTTTT',
];

export const OWL_ROOST = new GridMap('Owl Roost', OWL_ROWS);
export const OWL_NEST_SQUARE: Pos = { x: 5, y: 1 };
```

A painted map entry, from `maps-src/maps.json` (`owl-roost`, `look` shortened here):

```json
"owl-roost": {
  "kind": "battle",
  "name": "Owl Roost",
  "rows": ["####^^^###", "##.^^^^^##", "#T....^^.#", "#..r.....#", "TT...r..T#", "T.......TT", "==....T..T", "===..TTTTT"],
  "look": "Owl Roost, a cliff ledge on a mountainside: ..."
}
```

A terrain entry in `public/tiles/terrain.json` (`grass`): `{ "variants": [["grass/0", 6], ["grass/1", 6], ...] }`.

## Open PR 91: Gravewatch Crypt and Ford Shallows (not merged)

Branch `claude/new-battle-maps`. On 2026-12-15 it holds cee063c, "Match the crypt and shallows grids to
their Muse paintings", a38e1b7 (CI job split) and a merge of main. It is **not merged into main**. Nothing in this section is on main at 02b854f. Read it with
`git fetch --depth=1 origin claude/new-battle-maps` and `git diff 02b854f FETCH_HEAD`. Decision D-291 on that
branch explains it.

What the PR changes:

| Area | Change |
| --- | --- |
| `src/data/maps.ts` | Adds `GRAVEWATCH_CRYPT` (15 x 12), `CRYPT_HERO_SQUARES`, `CRYPT_MUMMY_SQUARE` (7,2), `FORD_SHALLOWS` (12 x 8), `SHALLOWS_HERO_SQUARES`, `SHALLOWS_FOE_SQUARES`. `MAPS` becomes all three maps. |
| `src/rules/terrain.ts` | Adds 8 terrains (table below) to `TerrainId`, `TERRAIN` and `LEGEND`. |
| `src/rpg/battles.ts` | Adds `mapFor(battleId)` and `heroSquaresFor(battleId)`. `gravewatch_crypt` uses the crypt, `training` uses the shallows. `startFieldBattle` builds on `mapFor(battleId)`. |
| `src/scenario.ts`, `src/data/roster.ts` | `FIGHTS` entries get a `map` field. The prototype mummy fight moves to the crypt. `MUMMY_UNITS` uses the crypt squares. |
| `src/game/art.ts` | Code-drawn fallback textures for the 8 new terrains. |
| `src/rpg/codex.ts`, `src/data/codex/terrain.ts` | `TERRAIN_ENTRY` rows for the new ids. New entries `terrain.crypt-fuel`, `terrain.coffin-and-dais`, `terrain.shallow-water`. |
| `art-src/tiles/recipe.json`, `public/tiles/*` | Tile recipes for the new ids, rebuilt atlas. |
| `scripts/paint_maps.py`, `scripts/tile_preview.py` | Their `BATTLE` and `BATTLE_LEGEND` copies of the legend get the new characters. |
| `maps-src/maps.json`, `public/maps/` | `gravewatch-crypt` and `ford-shallows` entries with a `look` line, guide images, and Muse paintings (commit 39a927c). Commit cee063c moved small features (coffins, straw, fallen stone, the river crossing) so the grid matches the paintings. |
| `story/maps/gravewatch-crypt.yaml` | New size, weather and features for the crypt. |
| `tests/painted-maps.test.ts` | Checks all five painted battle maps against the game's rows. |
| `tests/map.test.ts` | Crypt and shallows checks: size, mummy on the dais, line of sight through the arch, fuel squares, river crossings. |
| `scripts/browser-maps.mjs` | New browser check (below). Added to the CI matrix as `maps`. |

New terrains in the PR:

| Char | Id | Name | Cost | Other |
| --- | --- | --- | --- | --- |
| `,` | `flagstone` | Stone floor | 1 | |
| `c` | `carpet` | Rotted carpet | 1 | Burns to `flagstone` |
| `S` | `coffin` | Stone coffin | 2 | High ground |
| `:` | `straw` | Dry straw | 2 | Burns to `ash` |
| `x` | `fallen` | Fallen stone | 2 | |
| `_` | `dais` | Raised dais | 2 | High ground |
| `s` | `shallows` | Shallow water | 2 | |
| `a` | `sand` | Sandbar | 1 | |

Gravewatch Crypt: the party starts at the foot of a stair in the south. The mummy waits on a dais in the north.
A stone screen with a two-square arch crosses the nave. A hero in the arch lane is in the mummy's line of sight,
and a hero behind the screen is not. Coffins and the dais give higher ground. Straw and carpet burn. A door at
12,4 closes the east aisle.

Ford Shallows: the road crosses the river on one row of firm ground (row 4). Shallow water (cost 2) lies one row
above and one row below it, between two sandbars. Deep water above and below makes these three rows the only
crossing. The training party starts west, the three beetles east.

`scripts/browser-maps.mjs <url> <outdir>` runs on five screens (two phone portrait, two phone landscape, one
desktop). On each it opens `?mode=battle&fight=mummy` and checks the map name is `Gravewatch Crypt`. Then it
starts a new game with the suggested party and starts `training` and `gravewatch_crypt` through
`window.__eldoria.battle`. It checks each fight opens on its own map, that `training` is won through
`window.__eldoria.finishBattle()`, and that the page logs no errors. It saves a screenshot of each map.

## The old fortress (Act 2, D-340)

`src/data/fortress.ts` holds two maps, built only from terrain that is already in `LEGEND`. `src/rpg/fortress.ts`
picks the foes, the start squares and the guest. `battles.ts` reads them through `isFortress`.

| Battle id | Map | Hero squares | Foes |
| --- | --- | --- | --- |
| `fortress_yard` | `FORTRESS_YARD` (20 x 16) | `YARD_GATE_HERO_SQUARES` on the road south of the gate, or `YARD_SUPPLY_HERO_SQUARES` in the north-west storeroom with the map action `enter_by_supply_door` | Up to 2 bugbears, 3 hobgoblins, 2 worgs and 10 goblins (3 on the watch platform). By the supply door each one holds its place (`guardsWithin` 4, worgs 6). |
| `fortress_keep` | `FORTRESS_KEEP` (16 x 12) | `KEEP_HERO_SQUARES` at the double doors | The chief (an SRD bugbear with 27 hit points, scaled to the party by `chiefHp`), an ogre (Large, 2 x 2, reach 10 ft.), a bugbear and hobgoblin guards, up to 5 goblins. The ogre sleeps (`guardsWithin` 3) and the chief waits (5) unless `keep_alerted`, which also adds 2 hobgoblins. |

Yard layout: a palisade (`w`) round the yard with a closed double gate in the south; the storeroom (supply door on
the west edge, inner door to the yard) in the north-west; the outer cells behind a door in the north-east; a watch
platform (`^`) by the east wall; and the cracked monster gate, a 2 x 2 ring of `_` (higher ground) inside fallen
stone, west of the middle. The ring is the zone `monster_gate`.

Keep layout: two rows of pillars down the hall, a rotted carpet down the middle, three 2-square gaps into the
north room (wide enough for the ogre), the chief's dais in the north room, cells to the west and a store room to the
east.

With the map action `whereza_joins`, Whereza Mamama (`wherezaDef`, a 6th-level sorcerer) takes the first start square
after the heroes. He is not a party member: `applyBattleResult` keeps nothing of his (D-341).

`scripts/browser-fortress.mjs` plays Act 2 on five screens (CI jobs `fortress-portrait`, `fortress-landscape` and `fortress-desktop`; screenshots printed to the log).

## How to add a new battle map

1. Write the rows. Use only characters in `LEGEND` (`src/rules/terrain.ts`). Make every row the same length.
   Keep every open square reachable from every other open square, with doors counted as open.
2. Add the map as an exported `GridMap` in `src/data/maps.ts`, with a doc comment that gives the legend and the
   layout. Give it a unique name: the name is the key for the painted layer.
3. Add it to `MAPS` in `src/data/maps.ts`, so `tests/map.test.ts` checks it.
4. Add the start squares next to the map: an exported `Pos[]` for the heroes, best first, with at least 7
   squares, and the foe squares. Every square must be passable and different.
5. Add the battle to `FIELD_BATTLES` in `src/rpg/battles.ts`: `id`, `title`, `xpEach`, `gold`, and `storyMap`,
   `zones`, `foeGroups`, `foundWhere`, `lostLines` or `winHeadline` as needed. A flag to set on a win goes in a
   `battle_won` trigger or the field trigger's `on_win`.
6. Make `battleSetup`, `foesFor` and `startFieldBattle` in `src/rpg/battles.ts` use the new map and squares for
   that id. On main every id that is not `market_duel` or `owl_roost` is built on `GRAVEWATCH_FORD`. Open PR 91
   adds `mapFor` and `heroSquaresFor` for this.
7. To start the fight from the field, add a trigger in a `world/maps/*.yaml` file, or a `battle:` effect in a
   dialogue or story choice. Add the id to `KNOWN.battles` in `src/world/types.ts` when no story map has the
   same id, so the world checker accepts it.
8. Optional: add a story map in `story/maps/<id>.yaml` with triggers, and set `storyMap` in `FIELD_BATTLES`. For
   `unit_enters_zone` and `foe_defeated` triggers with a group target, add `zones` and `foeGroups` to the entry.
   `tests/story-queue-data.test.ts` checks that every target names a real zone, group or foe.
9. Add tests in `tests/map.test.ts` for what makes the map work (a choke point, the only crossing, a door).
10. Run `npx vitest run tests/map.test.ts tests/battles.test.ts` and `npx tsc --noEmit`. Run
    `npm run test:balance` when the fight is new or its foes change.
11. Optional: paint it. See "How to repaint a map" in [art-pipeline.md](art-pipeline.md). Until then the map draws
    from the tiles.

## How to add a new terrain

1. `src/rules/terrain.ts`: add the id to `TerrainId`, a `T({...})` entry to `TERRAIN`, and a free character to
   `LEGEND`. Set `passable`, `cost`, and any of `concealment`, `blocksSight`, `high`, `flammable` with `burnsTo`,
   `object`, `door`. A `burnsTo` or `object.breaksTo` target must be passable (`tests/map.test.ts` checks this).
2. `src/rpg/codex.ts`: add the id to `TERRAIN_ENTRY`. It is a `Record<TerrainId, string>`, so the type check fails
   until you do.
3. `src/data/codex/terrain.ts`: add or extend the Encyclopedia entry that `TERRAIN_ENTRY` points to.
4. `src/game/art.ts`: add a `draw('<id>', ...)` call in `makeTerrainTextures`. This texture shows when the atlas has
   no frame for the id.
5. `art-src/tiles/recipe.json`: add a `terrain` entry with its variants (and an `edge` if it should blend). Add the
   id to the `same` list of neighbours that should not draw an edge toward it. Run
   `python3 scripts/slice_tiles.py`, then `python3 scripts/tile_preview.py`. Commit the rebuilt `public/tiles/`.
6. `scripts/paint_maps.py` (`BATTLE`) and `scripts/tile_preview.py` (`BATTLE_LEGEND`): add the character. Both keep
   their own copy of `LEGEND`.
7. Optional: `src/ui/codexClip.ts` `tile()` draws Encyclopedia clip squares. An id with no case there draws as
   grass.
8. Run `npx tsc --noEmit` and `npx vitest run tests/map.test.ts tests/codex.test.ts tests/tiles.test.ts`.

## Tests

| Test file | What it checks |
| --- | --- |
| `tests/map.test.ts` | Each map in `MAPS`: every square has a known terrain with a sane cost; broken and burned squares become open ground; every open square is reachable. Gravewatch Ford: bad rows throw, every prototype unit starts on its own passable square, the bridge is the only crossing, the palisade and door are in place, a door uses a move action. |
| `tests/duel.test.ts` | Market Square (`ARENAS` and the no-cart map) and the forge cart square. |
| `tests/owl-egg.test.ts` | Owl Roost terrain, reachability, the nest is high ground, hero squares are passable. |
| `tests/tutorial-arena.test.ts` | The Tutorial Arena is an open 12 x 10 ring with no cover or high ground, and distinct start squares. |
| `tests/painted-maps.test.ts` | Each painting's `rows` equal the game map; both image sizes exist at 128 and 64 px a square; the file choice by pixel ratio. |
| `tests/tiles.test.ts` | Variant choice is stable and weighted; edge sides and corners; no edge toward the border or a `same` id. |
| `tests/battles.test.ts`, `tests/*.balance.test.ts` | Field battle setup and win rates. |

Commands, from `proto-ts/`:

```sh
npx vitest run tests/map.test.ts tests/painted-maps.test.ts tests/tiles.test.ts
npm run test:balance
```

Browser checks in CI (`.github/workflows/proto-ts.yml`): `scripts/browser-walk.mjs` plays the duel and the ford by
real input. `scripts/browser-owl-camp.mjs` plays the owl roost. `scripts/browser-arena.mjs` plays the Tutorial
Arena. `scripts/tile-shots.mjs` takes screenshots of the ford and the market (not in CI). Open PR 91 adds
`scripts/browser-maps.mjs`.

## Known gaps

- On main, `gravewatch_crypt` and `training` are fought on the Gravewatch Ford map. Open PR 91 moves them to their
  own maps.
- `MAPS` holds only `GRAVEWATCH_FORD`. Market Square, Owl Roost and the Tutorial Arena are not run through the
  generic checks in `tests/map.test.ts`. Each has its own checks in another test file.
- Battle maps live in three places: `src/data/maps.ts`, `src/data/arenas.ts`, `src/rpg/arenas.ts`, and
  `src/rpg/tutorialArena.ts`. There is no single list of battle maps.
- `LEGEND` is copied by hand into `scripts/paint_maps.py` and `scripts/tile_preview.py`. Nothing checks that the
  copies match.
- No test checks that `public/tiles/terrain.json` or `makeTerrainTextures` has an entry for every `TerrainId`.
- There is no deploy step. Heroes past the length of a map's hero square list do not fight, with no message.
- Story maps describe features the rules do not have. `market-duel.yaml` lists stalls with +4 AC cover, awnings to
  climb, hot coals and a crowd ring. The game map uses `woodwall`, `rubble`, `hill` and `water` (D-118).
- Some `MAP_ACTIONS` change nothing in a fight: `show_next_arc`, `cure_paralysis_party`, `show_enemy_intent`,
  `mephits_hold_position`, `end_trial_early` (docs/story.md, Content that is data only).
- The five trial floors have no painted layer yet.
- No flying, no Large creatures: every unit fills one square (see the giant owl comment in `src/rpg/arenas.ts`).
- Deep water does not block sight and has no swim rule. It is only impassable.
- `src/ui/codexClip.ts` draws any terrain it does not know as grass.

## Related

- [combat.md](combat.md): attacks, cover, concealment and higher ground in the attack roll.
- [spells.md](spells.md): grease, Entangle, Fireball, Lightning Bolt and other area spells on the grid.
- [enemies.md](enemies.md): foe stat blocks and `guardsWithin`.
- [field-map.md](field-map.md): the walkable field, its triggers that start battles.
- [art-pipeline.md](art-pipeline.md): tiles, the painted layer, Muse.
- [story.md](story.md): story maps and their triggers.
- [encyclopedia.md](encyclopedia.md): terrain entries.
- [testing.md](testing.md), [ci-and-deploy.md](ci-and-deploy.md).
- Decisions: D-012 (foe count), D-118 (forge cart), D-238 (small arenas drawn bigger), D-261 (drawn routes),
  D-265 to D-268 (painted layer), D-281 and D-285 (Tutorial Arena), D-291 (PR 91, not merged).
