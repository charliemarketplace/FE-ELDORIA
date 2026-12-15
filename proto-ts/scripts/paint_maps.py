"""Painted map layers: one smooth Muse painting over each battle map and field map.

The tile map stays the game's functional layer (terrain, movement costs, line of sight). The painting is only
drawn on top of it. Squares whose terrain changes in play (a door opens, a bridge burns) show their tile again.

Usage:
  python3 scripts/paint_maps.py guide [id ...]   draw maps-src/<id>-guide.png from the tile atlas (Muse reference)
  python3 scripts/paint_maps.py build [id ...]   write public/maps/<id>.webp, <id>-sm.webp (half size) and maps.json

maps-src/maps.json lists each map: kind (battle or field), name (GridMap name or world map id), rows, and look
(the scene description for Muse). Paint with tools/muse_image.py in dnd-eldoria-story (--claude), with the guide
as --ref and an --aspect near the map's width:height:

  "Top-down view of a fantasy tactics RPG battle map, painted as one smooth, cohesive scene in a light, bright,
  crisp Game Boy Advance pixel art style. Keep exactly the layout of the reference image: every river, road,
  bridge, wall, building, tree and hill in the same place and the same size. No grid lines, no characters,
  no text, no labels, no border. Straight overhead view, edge to edge. <look>"

Save the result as maps-src/<id>-paint.webp (quality 95), then run build. Build stretches the painting to exactly px pixels per
square (maps.json "px"), so each map square lines up with one 48 px game square at 48/px scale.
"""
import json
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, 'maps-src')
OUT = os.path.join(ROOT, 'public', 'maps')
TILE = 48

BATTLE = {'.': 'grass', '=': 'road', 'B': 'bridge', 'T': 'forest', 'r': 'rubble', '^': 'hill', 'g': 'grave',
          '~': 'water', '#': 'wall', 'w': 'woodwall', '+': 'doorClosed', '/': 'doorOpen',
          ',': 'flagstone', 'c': 'carpet', 'S': 'coffin', ':': 'straw', 'x': 'fallen', '_': 'dais', 's': 'shallows', 'a': 'sand'}
FIELD = {'.': 'grass', '=': 'road', ',': 'floor', '#': 'wall', '~': 'water', 'T': 'tree', 'H': 'building',
         'D': 'door', 'B': 'bridge', 's': 'shrub'}


def spec():
    return json.load(open(os.path.join(SRC, 'maps.json')))


def guide(mid, m):
    atlas = Image.open(os.path.join(ROOT, 'public', 'tiles', 'tiles.png')).convert('RGBA')
    frames = json.load(open(os.path.join(ROOT, 'public', 'tiles', 'tiles.json')))['frames']
    terrain = json.load(open(os.path.join(ROOT, 'public', 'tiles', 'terrain.json')))
    legend = BATTLE if m['kind'] == 'battle' else FIELD
    rows = m['rows']
    img = Image.new('RGBA', (len(rows[0]) * TILE, len(rows) * TILE))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            name = terrain[legend[ch]]['variants'][0][0]
            f = frames[name]['frame']
            img.paste(atlas.crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h'])), (x * TILE, y * TILE))
    img.convert('RGB').save(os.path.join(SRC, f'{mid}-guide.png'))


def build(ids, s):
    os.makedirs(OUT, exist_ok=True)
    px = s['px']
    index = {}
    for mid, m in s['maps'].items():
        paint = os.path.join(SRC, f'{mid}-paint.webp')
        if not os.path.exists(paint):
            continue
        w, h = len(m['rows'][0]), len(m['rows'])
        if not ids or mid in ids:
            src = Image.open(paint).convert('RGB')
            # Full size for high-density screens, half size for the rest (less shimmer when drawn small).
            src.resize((w * px, h * px), Image.LANCZOS).save(os.path.join(OUT, f'{mid}.webp'), quality=88, method=6)
            src.resize((w * px // 2, h * px // 2), Image.LANCZOS).save(os.path.join(OUT, f'{mid}-sm.webp'), quality=88, method=6)
        index[mid] = {'kind': m['kind'], 'name': m['name'], 'file': f'{mid}.webp', 'small': f'{mid}-sm.webp',
                      'rows': m['rows']}
    json.dump(index, open(os.path.join(OUT, 'maps.json'), 'w'), indent=1)
    print(f'{len(index)} painted maps -> {OUT}')


def main():
    cmd, ids = sys.argv[1], sys.argv[2:]
    s = spec()
    if cmd == 'guide':
        for mid, m in s['maps'].items():
            if not ids or mid in ids:
                guide(mid, m)
    elif cmd == 'build':
        build(ids, s)
    else:
        raise SystemExit(__doc__)


if __name__ == '__main__':
    main()
