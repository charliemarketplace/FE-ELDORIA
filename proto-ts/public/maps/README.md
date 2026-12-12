# Painted map layers

Each file here is one Muse painting of a whole map. The game draws it over the map's tiles. The tiles stay the
functional layer: terrain, movement costs, cover and line of sight come from the map rows as before. The painting
changes no rule.

| Painting | Map | Kind |
| --- | --- | --- |
| `gravewatch-ford` | Gravewatch Ford (`src/data/maps.ts`) | battle |
| `market-square` | Market Square (`src/data/arenas.ts`) | battle |
| `owl-roost` | Owl Roost (`src/rpg/arenas.ts`) | battle |
| `eldoria-market` | `eldoria_market` (`world/maps/eldoria_market.yaml`) | field |

## How the game draws it

- Depth order: tiles, the painting, the tiles of changed squares, then the grid, highlights and figures.
- `maps.json` holds the layout each painting shows (`rows`). A square whose terrain is different now shows its own
  tile over the painting. Examples: a door that opens, a bridge that burns, a palisade that breaks, the market with
  no forge cart.
- A map with no painting, or with a different size, keeps its tiles. Battle grid lines are a little stronger over
  a painting.
- `<id>.webp` has 128 px per square, for screens with 1.5 or more device pixels per CSS pixel. `<id>-sm.webp` has
  64 px per square, for the others.

## Make or change a painting

1. Add the map to `maps-src/maps.json`: kind, name, rows and a description of the scene (`look`).
2. Run `python3 scripts/paint_maps.py guide <id>`. This draws `maps-src/<id>-guide.png` from the tile atlas.
3. Paint with Muse (`tools/muse_image.py` in dnd-eldoria-story). Use the guide as `--ref`, and the prompt from the
   notes at the top of `scripts/paint_maps.py`. Save the painting as `maps-src/<id>-paint.webp`.
4. Lay the guide's grid over the painting and check that every object is on its square. If an object is off its
   square, move it with a fix script, as `scripts/paint_fixes/market_square.py` does for Market Square.
5. Run `python3 scripts/paint_maps.py build`, then `npx vitest run tests/painted-maps.test.ts`. The test checks
   that each painting's rows equal the game map.

If the map rows change, paint the map again. Until then, the changed squares show their tiles over the painting.
