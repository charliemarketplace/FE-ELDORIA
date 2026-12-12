"""Cut Muse tile sheets into crisp pixel-art map tiles.

Usage: python3 scripts/slice_tiles.py [--src tiles-src] [--out public/tiles]

Reads tiles-src/sheets.json and one tiles-src/<sheet>.png for each sheet in it. Each sheet is a
4 by 4 grid of tiles, with or without grid lines. For each cell the script:

1. finds the cell edges (the dark grid line when the sheet has one, else equal quarters),
2. trims a thin border so no grid line or halo is left,
3. maps the cell to a palette of `colors` colors (no dithering),
4. reduces it to `native` x `native` art pixels, each one the most common palette color in its block,
5. enlarges it `scale` times with no smoothing (16 x 3 = one 48 px map square).

Writes to the out folder:
- tiles.png and tiles.json: every tile at map size, as a Phaser atlas. Frame names are <sheet>/<name>.
- tiles-native.png: the same tiles at art-pixel size, for editing by hand.
- modules.json: the tile list by sheet, and the tiles for each game terrain id (from sheets.json).
- preview.png: every tile with its name, and a sample map built from the terrain list.
"""
import argparse
import json
import os
from collections import deque

import numpy as np
from PIL import Image, ImageDraw

GRID = 4
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def cell_edges(gray, n=GRID):
    """Start and end of each cell along one axis. `gray` is the mean brightness of each row (or column)."""
    size = len(gray)
    step = size / n
    cuts = [(0, 0)]  # (line start, line end) for each boundary, the outer edges included
    for k in range(1, n):
        mid = int(round(k * step))
        win = int(step * 0.06)
        lo, hi = max(0, mid - win), min(size, mid + win)
        seg = gray[lo:hi]
        dark = np.where(seg < 70)[0]
        if len(dark):
            # the dark band nearest the expected cut
            c = dark[np.argmin(np.abs(dark + lo - mid))] + lo
            a = c
            while a > lo and gray[a - 1] < 70:
                a -= 1
            b = c
            while b < hi - 1 and gray[b + 1] < 70:
                b += 1
            cuts.append((a, b + 1))
        else:
            cuts.append((mid, mid))
    cuts.append((size, size))
    return [(cuts[i][1], cuts[i + 1][0]) for i in range(n)]


def pixelize(cell, native, colors):
    """Palette-snap a cell, then take the most common color in each of native x native blocks."""
    q = cell.convert('RGB').quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = np.array(q.getpalette()[: colors * 3], dtype=np.uint8).reshape(-1, 3)
    idx = np.array(q)
    h, w = idx.shape
    ys = np.linspace(0, h, native + 1).astype(int)
    xs = np.linspace(0, w, native + 1).astype(int)
    out = np.zeros((native, native, 3), dtype=np.uint8)
    for j in range(native):
        for i in range(native):
            block = idx[ys[j]:ys[j + 1], xs[i]:xs[i + 1]].ravel()
            # weight the middle of the block, so a thin edge of the next color does not win
            bh, bw = ys[j + 1] - ys[j], xs[i + 1] - xs[i]
            core = idx[ys[j] + bh // 4: ys[j + 1] - bh // 4, xs[i] + bw // 4: xs[i + 1] - bw // 4].ravel()
            counts = np.bincount(block, minlength=len(pal)) + 2 * np.bincount(core, minlength=len(pal))
            out[j, i] = pal[np.argmax(counts)]
    return Image.fromarray(out, 'RGB')


def cut_white(im, tol=40):
    """Make the near-white background, reached from the tile edge, transparent."""
    im = im.convert('RGBA')
    w, h = im.size
    px = im.load()
    seen = set()
    q = deque([(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)])
    while q:
        x, y = q.popleft()
        if (x, y) in seen:
            continue
        r, g, b, _ = px[x, y]
        if min(r, g, b) < 255 - tol:
            continue
        seen.add((x, y))
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                q.append((nx, ny))
    return im


def slice_sheet(path, names, native, colors, overlay):
    img = Image.open(path).convert('RGB')
    arr = np.asarray(img.convert('L'), dtype=float)
    rows = cell_edges(arr.mean(axis=1))
    cols = cell_edges(arr.mean(axis=0))
    tiles = {}
    for r, (y0, y1) in enumerate(rows):
        for c, (x0, x1) in enumerate(cols):
            trim_y, trim_x = int((y1 - y0) * 0.02), int((x1 - x0) * 0.02)
            cell = img.crop((x0 + trim_x, y0 + trim_y, x1 - trim_x, y1 - trim_y))
            tile = pixelize(cell, native, colors)
            name = names[r * GRID + c]
            tiles[name] = cut_white(tile) if name in overlay else tile.convert('RGBA')
    return tiles


def base_color(tile):
    """The most common opaque colour of a tile."""
    a = np.asarray(tile.convert('RGBA')).reshape(-1, 4)
    a = a[a[:, 3] > 0][:, :3]
    cols, counts = np.unique(a, axis=0, return_counts=True)
    return cols[np.argmax(counts)].astype(int)


def harmonize(tiles, target, names, near=80):
    """Shift each tile's ground colour (its most common colour, and colours near it) onto the target's."""
    to = base_color(tiles[target])
    for name in names:
        tile = tiles[name]
        a = np.asarray(tile).astype(int)
        base = base_color(tile)
        delta = to - base
        dist = np.sqrt(((a[:, :, :3] - base) ** 2).sum(axis=2))
        # full shift on the ground colour, fading to none at `near`
        w = np.clip(1 - dist / near, 0, 1)[:, :, None]
        a[:, :, :3] = np.clip(a[:, :, :3] + np.rint(w * delta), 0, 255)
        tiles[name] = Image.fromarray(a.astype(np.uint8), 'RGBA')


def font():
    from PIL import ImageFont
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/dejavu/DejaVuSans.ttf'):
        if os.path.exists(f):
            return ImageFont.truetype(f, 11)
    return ImageFont.load_default()


def pick(options, x, y):
    """The same choice as pickTile in src/game/tiles.ts: a weighted pick from a hash of the square."""
    total = sum(w for _, w in options)
    hsh = ((x * 73856093) ^ (y * 19349663)) & 0xFFFFFFFF
    hsh = (hsh ^ (hsh >> 13)) * 1274126177 & 0xFFFFFFFF
    roll = (hsh ^ (hsh >> 16)) % total
    for name, w in options:
        if roll < w:
            return name
        roll -= w
    return options[-1][0]


SAMPLE = [
    "TTTTT.....^^......",
    "TTTT...r......~~~~",
    "TT.....=======B~~~",
    "T......=......~~~~",
    "...WWWWDWW....~~~~",
    "...WFFFFFW...g.~~~",
    "...WFFFFFW..g.g...",
    "...WWWWWWW........",
    "....PPPPoPP..aa...",
]
SAMPLE_KEY = {'T': 'forest', '.': 'grass', '^': 'hill', 'r': 'rubble', '=': 'road', 'B': 'bridge', '~': 'water',
              'W': 'wall', 'D': 'doorOpen', 'F': 'floor', 'g': 'grave', 'P': 'woodwall', 'o': 'doorClosed', 'a': 'ash'}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=os.path.join(ROOT, 'tiles-src'))
    ap.add_argument('--out', default=os.path.join(ROOT, 'public', 'tiles'))
    args = ap.parse_args()
    spec = json.load(open(os.path.join(args.src, 'sheets.json')))
    native, scale, colors = spec['native'], spec['scale'], spec['colors']
    size = native * scale
    os.makedirs(args.out, exist_ok=True)

    sheets = {}
    for sheet, s in spec['sheets'].items():
        assert len(s['names']) == GRID * GRID, f'{sheet}: need {GRID * GRID} names'
        sheets[sheet] = slice_sheet(os.path.join(args.src, f'{sheet}.png'), s['names'], native, colors, set(s.get('overlay', [])))

    flat = {f'{sheet}/{n}': t for sheet, tiles in sheets.items() for n, t in tiles.items()}
    for group, h in spec.get('harmonize', {}).items():
        if group.startswith('_'):
            continue
        harmonize(flat, h['to'], h['tiles'])
    for key, t in flat.items():
        sheet, n = key.split('/')
        sheets[sheet][n] = t

    # Atlas: one row for each sheet.
    width = GRID * GRID
    atlas = Image.new('RGBA', (width * size, len(sheets) * size), (0, 0, 0, 0))
    atlas_native = Image.new('RGBA', (width * native, len(sheets) * native), (0, 0, 0, 0))
    frames = {}
    for row, (sheet, tiles) in enumerate(sheets.items()):
        for col, (name, tile) in enumerate(tiles.items()):
            atlas_native.paste(tile, (col * native, row * native))
            atlas.paste(tile.resize((size, size), Image.NEAREST), (col * size, row * size))
            frames[f'{sheet}/{name}'] = {'frame': {'x': col * size, 'y': row * size, 'w': size, 'h': size}}
    atlas.save(os.path.join(args.out, 'tiles.png'), optimize=True)
    atlas_native.save(os.path.join(args.out, 'tiles-native.png'), optimize=True)
    json.dump({'frames': frames, 'meta': {'image': 'tiles.png', 'size': {'w': atlas.width, 'h': atlas.height}, 'scale': '1'}},
              open(os.path.join(args.out, 'tiles.json'), 'w'), indent=1)

    terrain = {k: v for k, v in spec['terrain'].items() if not k.startswith('_')}
    for tid, opts in terrain.items():
        for name, _ in opts:
            assert name in frames, f'terrain {tid}: no tile {name}'
    modules = {
        'tileSize': size,
        'native': native,
        'sheets': {sheet: list(tiles) for sheet, tiles in sheets.items()},
        'overlay': [f'{sheet}/{n}' for sheet, s in spec['sheets'].items() for n in s.get('overlay', [])],
        'terrain': terrain,
    }
    json.dump(modules, open(os.path.join(args.out, 'modules.json'), 'w'), indent=1)

    # Preview: every tile with its name, then a sample map.
    f = font()
    label = 16
    pad = 8
    cols = GRID * GRID // 2
    sheet_h = 2 * (size + label)
    map_w, map_h = len(SAMPLE[0]) * size, len(SAMPLE) * size
    pw = max(cols * (size + pad) + pad, map_w + 2 * pad)
    ph = len(sheets) * (sheet_h + label + pad) + map_h + 3 * pad + label
    prev = Image.new('RGBA', (pw, ph), (250, 248, 240, 255))
    d = ImageDraw.Draw(prev)
    y = pad
    for sheet, tiles in sheets.items():
        d.text((pad, y), sheet, fill=(30, 30, 30), font=f)
        y += label
        for i, (name, tile) in enumerate(tiles.items()):
            x = pad + (i % cols) * (size + pad)
            ty = y + (i // cols) * (size + label)
            big = tile.resize((size, size), Image.NEAREST)
            if name in spec['sheets'][sheet].get('overlay', []):
                prev.paste(sheets['grass']['plain'].resize((size, size), Image.NEAREST), (x, ty))
            prev.alpha_composite(big, (x, ty))
            d.text((x, ty + size + 1), name[:9], fill=(60, 60, 60), font=f)
        y += sheet_h + pad
    d.text((pad, y), 'sample map (terrain list in modules.json)', fill=(30, 30, 30), font=f)
    y += label
    for j, line in enumerate(SAMPLE):
        for i, ch in enumerate(line):
            sheet, name = pick(terrain[SAMPLE_KEY[ch]], i, j).split('/')
            prev.alpha_composite(sheets[sheet][name].resize((size, size), Image.NEAREST), (pad + i * size, y + j * size))
    prev.convert('RGB').save(os.path.join(args.out, 'preview.png'), optimize=True)
    print(f'{len(frames)} tiles from {len(sheets)} sheets -> {args.out}')


if __name__ == '__main__':
    main()
