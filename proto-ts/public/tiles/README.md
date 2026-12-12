# Map tiles

Tiles for the battle map and the field. The game draws each terrain square with a tile from here. A terrain id
with no tile keeps the shape that the code draws (`src/game/art.ts`).

## Files

| File | What it holds |
| --- | --- |
| `tiles.png`, `tiles.json` | Every tile at map size (48 by 48), as a Phaser atlas. Frame names are `<sheet>/<name>`. |
| `tiles-native.png` | The same tiles at art-pixel size (16 by 16), for editing by hand. |
| `modules.json` | The tile names by sheet, the overlay tiles, and the tiles for each terrain id. |
| `preview.png` | Every tile with its name, and a sample map. |

Do not edit these files by hand. They are made by `scripts/slice_tiles.py`.

## Make the tiles again

```sh
python3 scripts/slice_tiles.py        # needs numpy and Pillow
```

The script reads `tiles-src/sheets.json` and the eight Muse sheets in `tiles-src/`. Each sheet is a 4 by 4 grid.
For each cell, the script:

1. Finds the cell edges.
2. Maps the colors to a 16-color palette.
3. Reduces the cell to 16 by 16 art pixels.
4. Enlarges it 3 times with no smoothing.

## Change which tile a terrain uses

Edit `terrain` in `tiles-src/sheets.json`, then run the script. Each terrain id has a list of `[tile, weight]`
pairs. A square picks a tile from a hash of its position, so a map looks the same on every load. A larger weight
makes that tile more common. Battle terrain ids are in `src/rules/terrain.ts`. Field terrain ids are in
`src/world/types.ts`.

## Sheets

| Sheet | Tiles |
| --- | --- |
| `grass` | Plain grass, meadow, clover, flowers, mushrooms, dark and light grass |
| `water` | Deep water, lake, shallows, lily pads, reeds, shores, beach, rapids, sea |
| `ground` | Sand, dunes, dirt, tilled soil, mud, cracked earth, gravel, clay, loam |
| `roads` | Cobbles, flagstones, brick, dirt paths, plaza, mosaic, boardwalk, bridges |
| `stone` | Stone and brick walls, stone floors, marble, stairs, battlements, pillar, grate |
| `wood` | Plank floors, log wall, palisade, doors, crate, roofs, hay, barrel, fence, rug |
| `nature` | Forest, trees, bushes, hedge, reeds, hill, boulder, rubble, grave, ash, charred planks, stump |
| `seasons` | Autumn, snow, ice, marsh, bog, lava rock, blossoms, wheat, corn, garden |

Overlay tiles (`wood/hay`, `wood/barrel`) have a transparent background, so you can draw them on any ground tile.
The `harmonize` list shifts the grass color of trees, bushes, rocks, graves and shores to match the grass of
`nature/round-tree`, so all tiles on grass have the same grass color.

## Make new sheets

The sheets were made with `tools/muse_image.py` in the dnd-eldoria-story repo, with the prompt below. The `Tiles:`
part lists the 16 tiles row by row.

> Game Boy Advance style top-down RPG tile sheet. A 4 by 4 grid of 16 square terrain tiles, each tile filling its
> cell edge to edge, separated by thin 1-pixel black grid lines. Crisp pixel art, light bright cheerful palette,
> flat colors, no gradients, no text, no labels, no characters. Orthographic top-down view, each tile seamless and
> tileable. Tiles: row 1 ..., row 2 ..., row 3 ..., row 4 ...

To add a sheet:

1. Save the new sheet as `tiles-src/<sheet>.png`. 800 by 800 is enough.
2. Add the sheet's 16 tile names to `sheets` in `tiles-src/sheets.json`.
3. Run the script.
