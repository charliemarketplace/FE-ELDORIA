# Map tiles from Muse

The battle map and the field draw their squares from `public/tiles/` (an atlas of 48 px frames).
The frames are 16 x 16 pixel art shown at 3x, the same scale as the figures.

## Pipeline

| Step | Command | Result |
| --- | --- | --- |
| 1. Ask Muse for gridded sheets | `python3 scripts/muse_tiles.py /path/to/dnd-eldoria-story [sheet ...] [--takes N]` | `muse/<sheet>-<take>.png`: 4 x 4 tiles on magenta |
| 2. Cut, combine, build the atlas | `python3 scripts/slice_tiles.py [--cells]` | `public/tiles/tiles.png`, `tiles.json`, `terrain.json` |
| 3. Preview sheet | `python3 scripts/tile_preview.py` | `preview.png`: two game maps, every variant and edge |
| 4. In-game screenshots | `npm run build && node scripts/tile-shots.mjs art-src/tiles/shots` | `shots/` |

Step 1 needs the Muse key (`MUSE_IMG` or `OPENROUTER_API_KEY`) in the environment. A sheet that exists is kept; delete it to ask again.
`--cells` writes `cells/<sheet>.png` (not committed): each sheet with its cells boxed and numbered, and the 16 px results.

## Sheets

| Sheet | Holds |
| --- | --- |
| `grass`, `water`, `earth` | Ground textures: grass shades and flowers, water, sand, dirt, ash, rubble |
| `props` | Objects on grass: trees, bushes, rocks, graves, hill, fence, well. The slicer cuts them free of their grass. |
| `road`, `build` | Paving, paths, walls, roofs, floors at about 32 px a tile (too fine for 16 px) |
| `road16`, `build16` | The same materials drawn chunky on a true 16 px grid. Module tag `c`: `wall-brick.c1`. |

## recipe.json

- `layouts`: the 16 cell names of each sheet, row by row. A module is `<cell>.<tag><take>`, for example `grass-light.2`.
  `sample` is `median` (flat colours stay flat) or `box` (block average).
- `terrain`: each terrain id (battle ids from `src/rules/terrain.ts`, field ids from `src/world/types.ts`) and its weighted variants.
  A variant is a module name or `{"base": ...}` with any of:
  `match` (shift colours so the most common colour equals another module's), `over` (paste a module with clear holes),
  `prop` (a cut prop with a 1 px shadow), `strip` (paste columns of a module), `tint`, `holes` + `holes_from`.
- `edge`: a see-through overlay that blends the square into a different neighbour: `material`, `depth` (pixels), `rim` (a line colour)
  and `same` (ids that count as the same ground). The slicer makes 46 overlays: 16 side masks x free corners.
- `aliases`: field ids that use a battle id's tiles (`tree` uses `forest`).

`src/game/tilePick.ts` picks a variant by a fixed hash of the square and the edge from the four sides and four corners.
`scripts/tile_preview.py` uses the same hash, so the preview maps match the game. A terrain id with no entry keeps its code-drawn texture.
