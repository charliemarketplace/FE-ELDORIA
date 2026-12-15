# Sprite sheets

Image files here replace the pixel figures that the code draws (`src/rpg/sprites.ts`, `src/rpg/castSprites.ts`).
Add the files and rebuild. No code change is needed. A figure with no files here keeps its code-drawn look.

## Files for one figure

| File | Needed | What it holds |
| --- | --- | --- |
| `<id>.png` | yes | The sprite sheet: one frame for each way the figure faces. |
| `<id>.json` | yes | The frame list, in the Phaser atlas format (below). |
| `<id>-portrait.png` | no | The face in the dialogue panel and the menus. Square, any size. |

`<id>` is the figure id from the list below. The game draws a frame with its feet at the bottom of the square,
scaled to fit one square wide and one and a half squares tall. Keep the background transparent.

## Frame names

| Frame | Needed | Used for |
| --- | --- | --- |
| `down` | yes | Facing the viewer. Used for any way that has no frame. |
| `up`, `left`, `right` | no | Walking on the field. |
| `portrait` | no | The face in the battle panel, when there is no `<id>-portrait.png`. |

Example `<id>.json` for a 64 by 96 sheet of four 32 by 48 frames in a row:

```json
{
  "frames": {
    "down":  { "frame": { "x": 0,  "y": 0, "w": 32, "h": 48 } },
    "up":    { "frame": { "x": 32, "y": 0, "w": 32, "h": 48 } },
    "left":  { "frame": { "x": 64, "y": 0, "w": 32, "h": 48 } },
    "right": { "frame": { "x": 96, "y": 0, "w": 32, "h": 48 } }
  },
  "meta": { "image": "<id>.png", "size": { "w": 128, "h": 48 }, "scale": "1" }
}
```

## Figure ids

- Heroes (the twelve figures of the party creator): `human-1`, `human-2`, `human-3`, `elf-1`, `elf-2`,
  `halfelf-1`, `dwarf-1`, `dwarf-2`, `halfling-1`, `gnome-1`, `halforc-1`, `halforc-2`.
- Townsfolk: `npc-veras`, `npc-theodogre`, `npc-saldana`, `npc-lost-boy`, `npc-oriel`, `npc-hesper`,
  `npc-oswin`, `npc-edda`, `npc-wren`.
- Rivals and the Haterades: `npc-tamsin`, `npc-gorza`, `hat-brannoc`, `hat-pell`, `hat-wren`, `hat-durgan`, `hat-ilsabet`.
- Foes: `npc-foe` (any soldier or bandit), `ghoul`, `mummy`, `fire-beetle`, `giant-owl`, and the Arena's
  `kobold`, `goblin`, `skeleton`, `hobgoblin`, `orc`, `wolf`, `gnoll`, `bugbear`, `worg`, `black-bear`, `dire-wolf`,
  `ogre`, `owlbear`.
- Places on the field: `crypt-door`, `forge-cellar`, `owl-nest`.

The world checker (`validateWorld`, run by `tests/world.test.ts` in `npm test`) accepts a sprite id in `world/npcs.yaml` when either the code draws it
or this folder has `<id>.json`.

## Muse sprites

These figures have Muse art: the heroes' races, the rivals and the Haterades, `npc-foe`, `ghoul`, `mummy`,
`fire-beetle` and `giant-owl`. The 13 Arena creatures and the three field places are drawn in code only. The files here are made by `scripts/make_sprites.py`:

```sh
python3 scripts/make_sprites.py               # every figure; needs numpy and Pillow
python3 scripts/make_sprites.py --only ghoul  # one figure
```

The script reads `sprites-src/figures.json` and two Muse images for each figure from `sprites-src/`:
`<id>-sheet.png` and `<id>-face.png`.

- A person's sheet shows four views in a row: front, back, left and right. A creature's sheet shows one view.
- The face image is a head-and-shoulders portrait, made with the sheet as the reference image.

| Output | Art pixels | On screen |
| --- | --- | --- |
| Person frames `down`, `up`, `left`, `right` | 24 x 32. Small folk stand 24 tall, others 30. | 48 x 64 |
| Creature frame `down` | 24 x 24 | 48 x 48 |
| `portrait` frame and `<id>-portrait.png` | 64 x 64 | 128 x 128 |

Frames are stored at screen size, so the game draws them at scale 1 with no blur. The `right` frame is the `left`
frame mirrored. Set `"sides": "mirror-right"` in `figures.json` to mirror the right view instead. The script also
writes `sprites-src/preview.png`, which shows every figure and its portrait.

### Make a new figure

1. Add the figure to `sprites-src/figures.json`, with its kind and a short description of its look.
2. Make the two images with `tools/muse_image.py` from the dnd-eldoria-story repo. The prompts are in the notes
   at the top of `scripts/make_sprites.py`.
3. Run the script.
