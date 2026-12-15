# Art pipeline

The game draws every figure, tile and map in code first. Image files replace the code-drawn look when the build has
them. There are four kinds of image art: sprite sheets for figures (`public/sprites/`), a tile atlas for map squares
(`public/tiles/`), painted maps (`public/maps/`), and private campaign art (`public/art/`, not committed). Most image
art comes from Muse, an image tool in the private repo `dnd-eldoria-story`. Python scripts in `proto-ts/scripts/` cut
the Muse images into game files. `vite.config.ts` lists the files at build time, so the game loads only what exists.

All paths below are relative to `proto-ts/` unless they start with `../`.

## Files

| Path | What it holds |
| --- | --- |
| [../proto-ts/vite.config.ts](../proto-ts/vite.config.ts) | Reads the art folders at build time and defines `__ART_FILES__`, `__SPRITE_FILES__`, `__TILE_FILES__`, `__PAINTED_MAPS__`. |
| [../proto-ts/src/art-files.d.ts](../proto-ts/src/art-files.d.ts) | Type declarations for those four build-time constants. |
| [../proto-ts/src/rpg/sprites.ts](../proto-ts/src/rpg/sprites.ts) | Code-drawn 16 x 16 figures built from parts: `SpriteDef`, `SPRITES` (the 12 hero figures), `spriteRows`, `spritePalette`, `figureDef`, `spritePixels`, `canTurn`, `spriteSvg`, `PixelArt` (D-240). |
| [../proto-ts/src/rpg/castSprites.ts](../proto-ts/src/rpg/castSprites.ts) | `CAST_FIGURES` (townsfolk, rivals, Haterades, the Arena humanoids), `PIXEL_ARTS` (creatures and places, drawn row by row), `unitFigure`, `lookFigure`. |
| [../proto-ts/src/game/art.ts](../proto-ts/src/game/art.ts) | `makeTerrainTextures`, `makeUnitTexture`, `makeHeroTexture`, `SPRITE_SHEETS`, `preloadSpriteSheets`, `figureImage`, `addFigure`, `turnFigure`, `figurePortrait`. |
| [../proto-ts/src/game/tiles.ts](../proto-ts/src/game/tiles.ts) | `preloadTiles`, `TilePainter`. |
| [../proto-ts/src/game/tilePick.ts](../proto-ts/src/game/tilePick.ts) | `tileFrames`, `pickVariant`, `edgeFrame`, `squareHash`. |
| [../proto-ts/src/game/paintedMap.ts](../proto-ts/src/game/paintedMap.ts) | `paintedMapFor`, `paintingFile`, `preloadPaintedMap`, `addPaintedMap`. |
| [../proto-ts/src/ui/portrait.ts](../proto-ts/src/ui/portrait.ts) | `portraitUrl`, `face`: faces in HTML windows. |
| [../proto-ts/public/sprites/](../proto-ts/public/sprites) | 33 figures: `<id>.png`, `<id>.json` (Phaser atlas), `<id>-portrait.png`. Its README lists the figure ids and the file format. |
| [../proto-ts/sprites-src/](../proto-ts/sprites-src) | `figures.json`, the Muse source images `<id>-sheet.png` and `<id>-face.png`, and `preview.png`. |
| [../proto-ts/public/tiles/](../proto-ts/public/tiles) | `tiles.png`, `tiles.json` (atlas of 48 px frames), `terrain.json` (terrain id to frames). |
| [../proto-ts/art-src/tiles/](../proto-ts/art-src/tiles) | `recipe.json`, the Muse sheets in `muse/`, `preview.png`, screenshots in `shots/`, and a README. |
| [../proto-ts/maps-src/](../proto-ts/maps-src) | `maps.json` and, per painted map, `<id>-guide.png` and `<id>-paint.webp`. |
| [../proto-ts/public/maps/](../proto-ts/public/maps) | Built paintings `<id>.webp`, `<id>-sm.webp`, and `maps.json`. Has its own README. |
| `public/art/` | Private campaign art: `<slug>-sprite.png` and `<slug>-portrait.png`. Listed in `.gitignore`, never committed. |
| [../proto-ts/scripts/make_sprites.py](../proto-ts/scripts/make_sprites.py) | Muse sheets to sprite sheets and portraits. Its docstring holds the Muse prompts. |
| [../proto-ts/scripts/import_art.py](../proto-ts/scripts/import_art.py) | Campaign art from `dnd-eldoria-story` to `public/art/`. |
| [../proto-ts/scripts/muse_tiles.py](../proto-ts/scripts/muse_tiles.py) | Asks Muse for gridded tile sheets. |
| [../proto-ts/scripts/slice_tiles.py](../proto-ts/scripts/slice_tiles.py) | Cuts the tile sheets and builds the atlas, using `recipe.json`. |
| [../proto-ts/scripts/tile_preview.py](../proto-ts/scripts/tile_preview.py) | Draws `art-src/tiles/preview.png`: every variant and edge, and two game maps. |
| [../proto-ts/scripts/tile-shots.mjs](../proto-ts/scripts/tile-shots.mjs) | Screenshots of the tiles in the built game. |
| [../proto-ts/scripts/paint_maps.py](../proto-ts/scripts/paint_maps.py) | `guide` and `build` for painted maps. |
| [../proto-ts/scripts/paint_fixes/](../proto-ts/scripts/paint_fixes) | Per-map fixes to a Muse painting (`market_square.py`). |

## How it works

### Build-time file lists

`vite.config.ts` reads each folder with `readdirSync` when Vite starts:

| Constant | Read from | Used by |
| --- | --- | --- |
| `__ART_FILES__` | `public/art/*.png` | `artFiles()` in `BattleScene.ts` |
| `__SPRITE_FILES__` | `public/sprites/*.png`, `*.json` | `SPRITE_SHEETS`, `portraitUrl`, `validateWorld` |
| `__TILE_FILES__` | `public/tiles/*.png`, `*.json` | `preloadTiles` |
| `__PAINTED_MAPS__` | `public/maps/maps.json` | `paintedMapFor` |

A missing folder gives an empty list. The game then draws everything in code. Restart `npm run dev` after you add a
file, so the list is read again.

### Figures

A figure id names one character look, for example `human-1`, `npc-veras` or `ghoul`. The same id is used on the field,
in battle, in cutscenes and in windows.

1. Code figure. `spritePixels(id, facing)` gives the pixels. People are `SpriteDef` entries in `SPRITES` or
   `CAST_FIGURES`, built from parts (body, hair, features, outfit, hat). They turn to four facings (`canTurn`).
   Creatures and places are `PixelArt` entries in `PIXEL_ARTS`: rows of palette characters, facing down only.
2. Sprite sheet. `preloadSpriteSheets` loads every `public/sprites/<id>.png` with its `<id>.json` as the atlas
   `sheet-<id>`. Frame names are `down`, `up`, `left`, `right` and `portrait`. Only `down` is required.
3. `figureImage(scene, id, facing)` uses the sheet when it is loaded, scaled to fit one square wide and 1.5 squares
   tall. Else it draws the code figure at 3 screen pixels per art pixel. It returns `null` for an unknown id.
4. `addFigure` adds a shadow, an optional coloured ring and the figure. `turnFigure` changes the facing.
   `figurePortrait` gives the sheet's `portrait` frame, or a crop of the figure.

Which figure a unit or NPC uses:

| Who | Rule |
| --- | --- |
| Field NPC | `look.sprite` in `world/npcs.yaml` (`lookFigure`). |
| Story cast in a cutscene or dialogue | `look.sprite`, else `look.art` mapped through `BY_ART` (`lookFigure`). |
| Battle unit | `BattleScene.figureId`: the `sprite` of the unit's look from the party, else `unitFigure(u)`: `u.art` through `BY_ART`, else `u.id` through `BY_ID`, else `u.race` through `BY_RACE`, else `npc-foe`. |

Faces in HTML windows: `portraitUrl(id)` gives `sprites/<id>-portrait.png` when the build has it. Else it gives an SVG
of the figure's head (`spriteSvg(id, true)`). `face(look, name)` uses that, or a coloured shape with initials when
there is no figure.

### Battle tokens and private art

`BattleScene.addToken` picks, in this order:

1. A standee `spr-<art>` from `public/art/<art>-sprite.png`, when the unit has `art` and the build has the file.
2. A figure (`figureId`: the look's sprite, else `unitFigure`).
3. A shape texture from `makeUnitTexture` or `makeHeroTexture`.

`BattleScene.preload` loads `public/art/<slug>-sprite.png` and `<slug>-portrait.png` only when `artFiles()` lists
them. `artFiles()` is the inline set `window.__ART` (for a one-file build), or `__ART_FILES__`. The party window also
reads `look.art` portraits from `art/` (`src/ui/partyView.ts`). The art in `public/art/` belongs to the campaign and
stays out of the repo. `scripts/import_art.py` makes it from a local copy of `dnd-eldoria-story` for 9 units: 7
Haterades, the ghoul and the mummy.

### Code-drawn fallbacks

`src/game/art.ts` draws these with Phaser graphics, so the game runs with no image files:

| Function | Texture keys | Used for |
| --- | --- | --- |
| `makeTerrainTextures` | `t-<terrain id>` | Every battle terrain. The field uses them too for grass, road, wall, water, bridge and trees (`t-forest`). |
| `makeUnitTexture` | per unit | A foe or Haterade token with no figure. |
| `makeHeroTexture` | per hero | A hero token with no figure. |

`WorldScene` has its own private `makeFieldTextures` for the `f-floor`, `f-building`, `f-door` and `f-shrub` textures, and
`redrawObject` for field objects. A terrain id with no frame in `terrain.json` keeps its code texture.

### Tiles

The battle map and the field draw each square from one atlas of 48 px frames (16 x 16 art pixels shown at 3 times).

1. `scripts/muse_tiles.py <story repo> [sheet ...] [--takes N]` runs
   `uv run <story repo>/tools/muse_image.py <prompt> -o <out> --claude --aspect 1:1` for each sheet. Sheets: `grass`,
   `water`, `earth`, `road`, `build`, `props`, `road16`, `build16`. Each is 4 x 4 tiles on magenta. It writes
   `art-src/tiles/muse/<sheet>-<take>.png` and keeps a sheet that exists.
2. `art-src/tiles/recipe.json` names the 16 cells of each sheet (`layouts`), the variants of each terrain id
   (`terrain`), and field ids that reuse a battle id (`aliases`, `tree` uses `forest`).
3. `scripts/slice_tiles.py [--cells]` cuts the sheets, builds each variant and edge overlay, and writes
   `public/tiles/tiles.png`, `tiles.json` and `terrain.json`. `--cells` writes boxed debug sheets (not committed).
4. `scripts/tile_preview.py [out.png]` draws `art-src/tiles/preview.png`. It picks frames as `src/game/tilePick.ts`
   does, so the preview matches the game.
5. `npm run build && node scripts/tile-shots.mjs art-src/tiles/shots` takes screenshots of Gravewatch Ford and the
   Eldoria Market field in the built game.

In the game, `preloadTiles` loads the atlas only when `__TILE_FILES__` has `tiles.png` and `terrain.json`.
`TilePainter.paint` draws the frame that `tileFrames` picks, or the fallback texture. See
[battle-maps.md](battle-maps.md) for the variant hash and the edge rule.

A recipe variant is a module name (`<cell>.<take>`) with a weight, or an object with `base` and any of `match`,
`over`, `prop`, `strip`, `tint`, `holes`. An `edge` has `material`, `depth`, `rim` and `same`. The tile README
explains each key.

### Painted maps

A painted map is one Muse picture of a whole map, drawn over the tiles. The tiles stay the rule layer (D-265).

1. `maps-src/maps.json` holds `px` (128) and, per map id, `kind`, `name`, `rows` and `look`.
2. `python3 scripts/paint_maps.py guide <id>` draws `maps-src/<id>-guide.png` from the tile atlas.
3. Muse paints the map with the guide as `--ref`. The prompt is in the docstring of `scripts/paint_maps.py`. The result
   is saved as `maps-src/<id>-paint.webp`.
4. A fix script moves objects that Muse drew off their squares (`scripts/paint_fixes/market_square.py`, D-268).
5. `python3 scripts/paint_maps.py build` writes `public/maps/<id>.webp` (128 px a square), `<id>-sm.webp`
   (64 px a square) and `public/maps/maps.json` (D-267).
6. In the game, a square whose terrain differs from the painted `rows` draws its tile above the painting (D-266).

On main: `gravewatch-ford`, `market-square`, `owl-roost` and `eldoria-market` are painted. Open PR 91 (not merged)
adds `gravewatch-crypt` and `ford-shallows` to `maps-src/maps.json` with guide images, but no paintings.

### Muse

Muse is `tools/muse_image.py` in the private repo `dnd-eldoria-story`. That repo is not part of this one. Run it from
the story repo:

```sh
uv run tools/muse_image.py "prompt" -o out.png --claude
```

- It reads the key from the environment variable `MUSE_IMG` or `OPENROUTER_API_KEY`. The name is matched without
  case. Never write the key in a file, a commit or a doc.
- It calls the image models on openrouter.ai. The environment variable `MUSE_MODEL` sets the default model.
- `--aspect W:H` sets the image shape. `--ref <file>` gives a reference image (used for faces and painted maps).
- Use the fixed style text from the docstrings of `scripts/make_sprites.py` and `scripts/paint_maps.py`, so new art
  matches the old art.
- Only a session that has the key can run Muse. See [WORKFLOW.md](WORKFLOW.md) for the environment that holds it.
- Muse can be down for hours. On 2026-12-14 it returned HTTP 503 and timeouts for about 10 hours. Send one tiny prompt
  first to check that it answers before you start a batch.

## Data shape

`sprites-src/figures.json`:

```ts
{ _about: string; figures: Record<string, { kind: 'person' | 'creature'; look: string; short?: boolean; sides?: 'mirror-right' }> }
```

Example, entry `npc-veras`:

```json
"npc-veras": {"kind": "person", "look": "friendly market trader woman, peach skin, brown hair in a bun, rust red cap, mustard yellow dress"}
```

Sprite sizes from `scripts/make_sprites.py` (D-251):

| Output | Art pixels | Stored (2 times) |
| --- | --- | --- |
| Person frame | 24 x 32 (small folk stand 24 tall) | 48 x 64 |
| Creature frame | 24 x 24 | 48 x 48 |
| Portrait | 64 x 64 | 128 x 128 |

The right-facing frame is the left frame mirrored. `"sides": "mirror-right"` mirrors the right frame instead (D-252).

`art-src/tiles/recipe.json`, entry `terrain.road`:

```json
{"variants": [["dirt.1", 3], ["dirt.2", 3], [{"base": "dirt-pebbles.1", "match": "dirt.1"}, 1]],
 "edge": {"material": "grass-light.1", "same": ["bridge", "charredBridge", "doorOpen", "doorway", "floor", "door"], "depth": [1, 2]}}
```

The built `public/tiles/terrain.json`, entry `road`:

```json
{"edge": {"prefix": "road/edge-", "same": ["bridge", "charredBridge", "doorOpen", "doorway", "floor", "door"]},
 "variants": [["road/0", 3], ["road/1", 3], ["road/2", 1]]}
```

For `maps-src/maps.json`, see the Owl Roost example in [battle-maps.md](battle-maps.md).

## How to add a new character sprite

1. Add a code figure so the game always has one. For a person, add a `SpriteDef` to `CAST_FIGURES` in
   `src/rpg/castSprites.ts` (or to `SPRITES` in `src/rpg/sprites.ts` for a hero look). For a creature or a place, add a
   `PixelArt` to `PIXEL_ARTS`.
2. Point the user at the id: `look.sprite` in `world/npcs.yaml` or the story cast, or a row in `BY_ART`, `BY_ID` or
   `BY_RACE` in `src/rpg/castSprites.ts` for a battle unit.
3. Run `npx vitest run tests/look.test.ts tests/world.test.ts`. The look test checks every pixel has a palette colour.
4. For Muse art: add the id to `sprites-src/figures.json` with `kind` and `look`.
5. Ask Muse for `sprites-src/<id>-sheet.png` (`--aspect 16:9` for a person, `1:1` for a creature) and then
   `sprites-src/<id>-face.png` (`--aspect 1:1 --ref <id>-sheet.png`). Use the prompts in the docstring of
   `scripts/make_sprites.py`.
6. Run `python3 scripts/make_sprites.py --only <id>`. It writes `public/sprites/<id>.png`, `<id>.json` and
   `<id>-portrait.png`, and redraws `sprites-src/preview.png`. Check the preview.
7. Add the id to the list in `public/sprites/README.md`.
8. Run `npm run build` and look at the figure on the field and in battle.

## How to add a new tile

1. Add the terrain id in code first (see "How to add a new terrain" in [battle-maps.md](battle-maps.md), or the field
   terrain list in `src/world/types.ts`). Its code texture is the fallback.
2. If no Muse sheet has the right cell, add the cell name to the sheet's row in `layouts` in
   `art-src/tiles/recipe.json`, delete that sheet in `art-src/tiles/muse/`, and run
   `python3 scripts/muse_tiles.py <story repo> <sheet>`.
3. Add a `terrain` entry for the id in `recipe.json`: its weighted variants, and an `edge` if it should blend into its
   neighbours. Add the id to the `same` list of terrains that should not draw an edge toward it.
4. Run `python3 scripts/slice_tiles.py`, then `python3 scripts/tile_preview.py`. Look at `art-src/tiles/preview.png`.
5. Run `npx vitest run tests/tiles.test.ts`, then `npm run build && node scripts/tile-shots.mjs art-src/tiles/shots`.
6. Commit `art-src/tiles/recipe.json`, the new Muse sheets, `preview.png` and the rebuilt `public/tiles/` files.
7. If a painted map uses the terrain, run `python3 scripts/paint_maps.py guide <id>` again.

## How to repaint a map

1. Make sure `maps-src/maps.json` has the map with the current `rows`, the `kind`, the `name` (the `GridMap` name for a
   battle, the map id for a field map) and a `look` line.
2. Run `python3 scripts/paint_maps.py guide <id>`.
3. Run Muse from `dnd-eldoria-story` with the prompt from `scripts/paint_maps.py`, `--ref` set to
   `maps-src/<id>-guide.png`, and an `--aspect` near the map's width to height. Save the result as
   `maps-src/<id>-paint.webp`.
4. Lay the guide's grid over the painting. If an object is off its square, ask Muse again, write a fix script in
   `scripts/paint_fixes/`, or move the terrain in the game map to match the painting (PR 91, commit cee063c).
   The Gravewatch Crypt took 6 tries before the walls lined up with the grid. Commit 39a927c on
   `claude/new-battle-maps` is a worked example of steps 2 to 5.
5. Run `python3 scripts/paint_maps.py build <id>`.
6. For a new painting, add the map to the `want` list in `tests/painted-maps.test.ts`.
7. Run `npx vitest run tests/painted-maps.test.ts`.
8. Run `npm run build` and check the map on a phone-size and a desktop-size screen.

## Tests

| Test file | What it checks |
| --- | --- |
| `tests/look.test.ts` | Every code figure draws 16 x 16 in all its facings with a colour for each pixel; every field NPC has a figure. |
| `tests/world.test.ts` | `validateWorld`: every `look.sprite` is a code figure or a sprite sheet in `__SPRITE_FILES__`. |
| `tests/tiles.test.ts` | `pickVariant`, `edgeFrame` and `tileFrames` on a test fixture set. |
| `tests/painted-maps.test.ts` | Painted `rows` equal the game maps; both WebP sizes exist; file choice by pixel ratio. |

Command, from `proto-ts/`:

```sh
npx vitest run tests/look.test.ts tests/tiles.test.ts tests/painted-maps.test.ts tests/world.test.ts
```

There is no CI browser check for art only. `scripts/tile-shots.mjs` is run by hand. The CI browser scripts
(`scripts/browser-walk.mjs` and the others) take screenshots that show the art in play.

## Known gaps

- `scripts/muse_tiles.py`, `make_sprites.py` and `paint_maps.py` need the private repo `dnd-eldoria-story` for Muse.
  Without it, only the cutting and build steps run.
- No test checks the files in `public/sprites/`, for example that each `<id>.json` has a `down` frame.
- No test checks that `public/tiles/terrain.json` covers every terrain id. A missing id silently uses the code texture.
- `tests/tiles.test.ts` uses its own fixture set, not the real `terrain.json`.
- The 13 Arena creatures and humanoids (`kobold` to `owlbear`) and the places `crypt-door`, `forge-cellar` and `owl-nest`
  have no sprite sheets. They are code-drawn only.
- The terrain legends are copied by hand into `scripts/paint_maps.py` and `scripts/tile_preview.py`.
- `public/art/` is not committed, so CI and other machines draw those units with figures instead.
- A painting that is out of date with its map rows shows changed squares as tiles over the painting. Nothing warns
  except `tests/painted-maps.test.ts` for the maps in its list.

## Related

- [battle-maps.md](battle-maps.md): terrain, tile picking and the painted layer in battle.
- [field-map.md](field-map.md): field terrain, NPC looks and the painted field.
- [cutscenes-and-dialogue.md](cutscenes-and-dialogue.md): faces in dialogue and staged cutscenes.
- [classes-and-party.md](classes-and-party.md): hero looks in the party creator.
- [enemies.md](enemies.md): which figure each foe uses.
- [ui-and-controls.md](ui-and-controls.md), [testing.md](testing.md), [ci-and-deploy.md](ci-and-deploy.md).
- Decisions: D-090 (art loading), D-240 (code figures), D-250, D-251, D-252 (Muse sprite sheets), D-265 to D-268
  (painted maps).
