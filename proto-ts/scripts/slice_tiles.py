"""Cut Muse tile sheets into 16 x 16 pixel modules and build the map tile atlas.

Usage:
    python3 scripts/slice_tiles.py            # build public/tiles/ and art-src/tiles/preview.png
    python3 scripts/slice_tiles.py --cells    # also write art-src/tiles/cells/<sheet>.png contact sheets

Inputs (art-src/tiles/):
    muse/<sheet>.png   4 x 4 gridded sheets from scripts/muse_tiles.py (magenta gaps)
    recipe.json        names the cells, and says how modules combine into terrain tiles

Steps:
    1. Find the 16 cells of a sheet: columns and rows that are mostly magenta are gaps.
    2. Shrink each cell to 16 x 16: the median colour of the middle of each block.
    3. Snap every pixel of a sheet to that sheet's palette (median cut), so the pixels are crisp.
    4. Make textures repeat: the edge pixels take part of the opposite edge's colours.
    5. Cut props (trees, rocks, graves) free of their grass: flood fill from the border.
    6. Build the recipe's tiles: textures, props over any texture, tints, strips, and edge
       overlays (16 sides x 4 corners) that blend one terrain into its neighbour.
    7. Write public/tiles/tiles.png (every frame at 3x, 48 px, with a 2 px edge border), tiles.json (Phaser atlas)
       and terrain.json (terrain id -> variant frames and edge overlays) for src/game/tiles.ts.
"""
import json
import os
import random
import sys
from collections import Counter, deque

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..'))
SRC = os.path.join(ROOT, 'art-src', 'tiles')
OUT = os.path.join(ROOT, 'public', 'tiles')
N = 16  # art pixels per tile side
SCALE = 3  # screen pixels per art pixel: 48 px squares, like the 16 x 16 figures

Px = np.ndarray  # (16, 16, 4) uint8 RGBA


# ------------------------------------------------------------------ 1. cells

def magenta_mask(a: np.ndarray) -> np.ndarray:
    r, g, b = (a[..., i].astype(int) for i in range(3))
    return (r > 150) & (b > 150) & (g < 110) & (abs(r - b) < 90)


def runs(content: np.ndarray, want: int) -> list[tuple[int, int]]:
    """The `want` longest runs of True, in order."""
    out, start = [], None
    for i, v in enumerate(list(content) + [False]):
        if v and start is None:
            start = i
        elif not v and start is not None:
            out.append((start, i))
            start = None
    out = sorted(sorted(out, key=lambda r: r[0] - r[1])[:want])
    return out


def find_cells(img: Image.Image, grid: int = 4) -> list[tuple[int, int, int, int]]:
    """Boxes (x0, y0, x1, y1) of the grid's cells, row by row."""
    a = np.asarray(img.convert('RGB'))
    bg = magenta_mask(a)
    cols = runs((~bg).mean(axis=0) > 0.35, grid)
    rows = runs((~bg).mean(axis=1) > 0.35, grid)
    if len(cols) != grid or len(rows) != grid:
        # No clear gaps: an even grid over the whole sheet.
        w, h = img.size
        cols = [(w * i // grid, w * (i + 1) // grid) for i in range(grid)]
        rows = [(h * i // grid, h * (i + 1) // grid) for i in range(grid)]
    boxes = []
    for y0, y1 in rows:
        for x0, x1 in cols:
            # Tighten to the cell's own content (gaps are rarely straight lines).
            sub = ~bg[y0:y1, x0:x1]
            ys, xs = np.where(sub)
            if len(xs):
                boxes.append((x0 + xs.min(), y0 + ys.min(), x0 + xs.max() + 1, y0 + ys.max() + 1))
            else:
                boxes.append((x0, y0, x1, y1))
    return boxes


# ------------------------------------------------------------------ 2-3. pixels

def shrink(cell: np.ndarray, inset: float, mode: str = 'box') -> np.ndarray:
    """16 x 16 RGBA from one cell, after trimming `inset` of the cell's edge.

    mode 'box' averages each block (keeps the shape of fine patterns: bricks, cobbles, planks);
    mode 'median' takes the median of the middle of each block (keeps flat colours: grass, water).
    Magenta pixels do not count; a block that is mostly magenta (a gap between stake tips) is a clear hole."""
    h, w = cell.shape[:2]
    ix, iy = int(w * inset), int(h * inset)
    cell = cell[iy:h - iy, ix:w - ix]
    bg = magenta_mask(cell)
    h, w = cell.shape[:2]
    out = np.zeros((N, N, 4), np.uint8)
    q = 0.0 if mode == 'box' else 0.25
    for j in range(N):
        for i in range(N):
            y0, y1 = h * j / N, h * (j + 1) / N
            x0, x1 = w * i / N, w * (i + 1) / N
            ya, yb = int(y0 + (y1 - y0) * q), max(int(y0 + (y1 - y0) * q) + 1, int(y1 - (y1 - y0) * q))
            xa, xb = int(x0 + (x1 - x0) * q), max(int(x0 + (x1 - x0) * q) + 1, int(x1 - (x1 - x0) * q))
            block = cell[ya:yb, xa:xb].reshape(-1, 3)
            keep = ~bg[ya:yb, xa:xb].reshape(-1)
            if keep.mean() < 0.5:
                continue  # a hole
            px = block[keep].astype(float)
            out[j, i, :3] = px.mean(axis=0) if mode == 'box' else np.median(px, axis=0)
            out[j, i, 3] = 255
    return out


def snap(tiles: list[np.ndarray], colors: int) -> list[np.ndarray]:
    """Snap all tiles of one sheet to one shared palette. Alpha is kept."""
    if not tiles:
        return tiles
    strip = np.concatenate(tiles, axis=1)
    q = Image.fromarray(np.ascontiguousarray(strip[..., :3])).quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    s = np.asarray(q.convert('RGB'))
    return [np.dstack([s[:, i * N:(i + 1) * N], tiles[i][..., 3]]) for i in range(len(tiles))]


def lift(t: np.ndarray, light: float, sat: float) -> np.ndarray:
    """Brighter, a little more saturated: the light GBA look."""
    f = t[..., :3].astype(float)
    grey = f.mean(axis=2, keepdims=True)
    f = grey + (f - grey) * sat
    f = 255 - (255 - f) * (1 - light)
    return np.dstack([np.clip(f, 0, 255).astype(np.uint8), t[..., 3]])


# ------------------------------------------------------------------ 4. repeat

def make_seamless(t: np.ndarray, seed: int) -> np.ndarray:
    """Pixels on each edge mostly take colours from the opposite edge, so copies side by side meet cleanly."""
    rnd = random.Random(seed)
    t = t.copy()
    for k in range(N):
        if rnd.random() < 0.6:
            t[k, N - 1] = t[k, 0]
        if rnd.random() < 0.6:
            t[N - 1, k] = t[0, k]
    return t


# ------------------------------------------------------------------ 5. props

def cut_prop(t: np.ndarray, tol: int = 40) -> np.ndarray:
    """RGBA: the object, with the ground around it clear. Ground = border colours, flood filled from the edge."""
    rgb = t[..., :3].astype(int)
    ring = [tuple(rgb[y, x]) for y in range(N) for x in range(N) if x in (0, N - 1) or y in (0, N - 1)]
    common = [c for c, n in Counter(ring).most_common() if n >= 3][:4]
    if not common:
        common = [Counter(ring).most_common(1)[0][0]]

    def ground(y: int, x: int) -> bool:
        return min(sum(abs(rgb[y, x, i] - c[i]) for i in range(3)) for c in common) <= tol

    seen = np.zeros((N, N), bool)
    q = deque((y, x) for y in range(N) for x in range(N) if x in (0, N - 1) or y in (0, N - 1))
    while q:
        y, x = q.popleft()
        if seen[y, x] or not ground(y, x):
            continue
        seen[y, x] = True
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if 0 <= y + dy < N and 0 <= x + dx < N:
                q.append((y + dy, x + dx))
    out = np.dstack([t[..., :3], np.where(seen | (t[..., 3] == 0), 0, 255).astype(np.uint8)])
    return out


def rgba(t: np.ndarray) -> np.ndarray:
    return t if t.shape[2] == 4 else np.dstack([t, np.full((N, N), 255, np.uint8)])


def dominant(t: np.ndarray) -> np.ndarray:
    px = [tuple(v[:3]) for v in rgba(t).reshape(-1, 4) if v[3] == 255]
    return np.array(Counter(px).most_common(1)[0][0], float)


def match(t: np.ndarray, target: np.ndarray) -> np.ndarray:
    """Shift a tile's colours so its most common colour becomes the target's: variants of one ground then agree."""
    d = dominant(target) - dominant(t)
    out = t.copy()
    out[..., :3] = np.clip(t[..., :3].astype(float) + d, 0, 255).astype(np.uint8)
    return out


def fill_holes(t: np.ndarray) -> np.ndarray:
    """A ground tile has no clear pixels: holes take the tile's most common colour."""
    t = rgba(t).copy()
    hole = t[..., 3] < 255
    if hole.any():
        t[hole] = (*dominant(t).astype(np.uint8), 255)
    return t


def over(base: np.ndarray, top: np.ndarray) -> np.ndarray:
    base, top = rgba(base).copy(), rgba(top)
    m = top[..., 3] > 0
    base[m] = top[m]
    return base


def shadow(prop: np.ndarray, color=(40, 60, 40), alpha=0.35) -> np.ndarray:
    """A one-pixel drop shadow under and right of a cut prop."""
    a = prop[..., 3] > 0
    sh = np.zeros_like(a)
    sh[1:, 1:] = a[:-1, :-1]
    sh &= ~a
    out = np.zeros((N, N, 4), np.uint8)
    out[sh] = (*color, int(255 * alpha))
    return out


def blend_over(base: np.ndarray, top: np.ndarray) -> np.ndarray:
    base = rgba(base).astype(float)
    top = rgba(top).astype(float)
    a = top[..., 3:4] / 255
    rgb = base[..., :3] * (1 - a) + top[..., :3] * a
    return np.dstack([rgb, base[..., 3:4]]).astype(np.uint8)


# ------------------------------------------------------------------ 6. edges

SIDES = {'N': 1, 'E': 2, 'S': 4, 'W': 8}
CORNERS = {'NE': 1, 'SE': 2, 'SW': 4, 'NW': 8}


def edge_keys() -> list[tuple[int, int]]:
    """Every (sides, corners) pair: a corner counts only where both of its sides are clear."""
    out = []
    for s in range(16):
        free = [c for c, (a, b) in zip((1, 2, 4, 8), ((1, 2), (2, 4), (4, 8), (8, 1))) if not s & a and not s & b]
        for k in range(1 << len(free)):
            c = sum(f for i, f in enumerate(free) if k >> i & 1)
            if s or c:
                out.append((s, c))
    return out


def edge_overlay(material: np.ndarray, sides: int, corners: int, depth: tuple[int, int], rim, seed: int) -> np.ndarray:
    """A clear 16 x 16 frame with a band of `material` along each marked side and a nub in each marked corner.
    The band's inner edge wobbles between depth[0] and depth[1] pixels; `rim` (RGB or None) lines it."""
    rnd = random.Random(seed)
    d = np.zeros((N, N), int)  # how far in from the edge the band reaches, per pixel: 1 = band
    band = np.zeros((N, N), bool)
    lo, hi = depth

    def wobble() -> list[int]:
        v, out = rnd.randint(lo, hi), []
        for _ in range(N):
            v = min(hi, max(lo, v + rnd.choice((-1, 0, 0, 1))))
            out.append(v)
        return out

    if sides & 1:
        for x, k in enumerate(wobble()):
            band[:k, x] = True
    if sides & 4:
        for x, k in enumerate(wobble()):
            band[N - k:, x] = True
    if sides & 8:
        for y, k in enumerate(wobble()):
            band[y, :k] = True
    if sides & 2:
        for y, k in enumerate(wobble()):
            band[y, N - k:] = True
    for bit, (cy, cx) in zip((1, 2, 4, 8), ((0, N - 1), (N - 1, N - 1), (N - 1, 0), (0, 0))):
        if corners & bit:
            r = hi - 1
            for y in range(N):
                for x in range(N):
                    if abs(y - cy) + abs(x - cx) <= r:
                        band[y, x] = True
    out = np.zeros((N, N, 4), np.uint8)
    out[band] = rgba(material)[band]
    if rim is not None:
        inner = np.zeros_like(band)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.zeros_like(band)
            ys = slice(max(dy, 0), N + min(dy, 0))
            yd = slice(max(-dy, 0), N + min(-dy, 0))
            xs = slice(max(dx, 0), N + min(dx, 0))
            xd = slice(max(-dx, 0), N + min(-dx, 0))
            sh[yd, xd] = band[ys, xs]
            inner |= sh & ~band
        out[inner] = (*rim, 255)
    return out


# ------------------------------------------------------------------ build

def load_sheets(recipe: dict, cells_dir: str | None) -> dict[str, np.ndarray]:
    """name -> 16 x 16 RGB or RGBA module, from every sheet in art-src/tiles/muse/.

    A sheet <layout>-<take>.png uses the recipe's layout <layout>: the names of its 16 cells, row by row.
    Module names are <cell name>.<tag><take>, e.g. grass-light.1, grass-light.2, wall-brick.c1 (tag c).
    """
    mods: dict[str, np.ndarray] = {}
    for file in sorted(os.listdir(os.path.join(SRC, 'muse'))):
        if not file.endswith('.png'):
            continue
        sheet = file[:-4]
        layout_name, take = sheet.rsplit('-', 1)
        spec = recipe['layouts'][layout_name]
        img = Image.open(os.path.join(SRC, 'muse', file)).convert('RGB')
        boxes = find_cells(img, spec.get('grid', 4))
        a = np.asarray(img)
        raw = [shrink(a[y0:y1, x0:x1], spec.get('inset', 0.05), spec.get('sample', 'box')) for x0, y0, x1, y1 in boxes]
        tiles = snap(raw, spec.get('colors', 32))
        tiles = [lift(t, spec.get('light', 0.0), spec.get('sat', 1.0)) for t in tiles]
        if cells_dir:
            write_cells(img, boxes, tiles, os.path.join(cells_dir, sheet + '.png'))
        for idx, cell in enumerate(spec['cells']):
            name = f"{cell}.{spec.get('tag', '')}{take}"
            t = tiles[idx]
            if spec.get('kind') == 'props':
                mods[name] = cut_prop(t, spec.get('tol', 40))
                mods[name + '@ground'] = t
            else:
                mods[name] = make_seamless(t, idx * 31 + int(take)) if spec.get('seamless', True) else t
    return mods


def write_cells(img: Image.Image, boxes, tiles, path: str) -> None:
    """A contact sheet: the sheet with its cells boxed and numbered, and the 16 px results beside it."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    w, h = img.size
    out = Image.new('RGB', (w + 4 * 72 + 20, max(h, 4 * 90)), (24, 24, 32))
    out.paste(img, (0, 0))
    d = ImageDraw.Draw(out)
    for i, (x0, y0, x1, y1) in enumerate(boxes):
        d.rectangle([x0, y0, x1 - 1, y1 - 1], outline=(0, 255, 0), width=2)
        d.text((x0 + 4, y0 + 2), str(i), fill=(255, 255, 0))
        tx, ty = w + 10 + (i % 4) * 72, 10 + (i // 4) * 90
        out.paste(Image.fromarray(tiles[i], 'RGBA').resize((64, 64), Image.NEAREST), (tx, ty))
        d.text((tx, ty + 66), str(i), fill=(255, 255, 255))
    out.save(path)


def build(recipe: dict, mods: dict[str, np.ndarray]) -> tuple[dict[str, np.ndarray], dict]:
    """Frames and terrain.json from the recipe's terrain entries."""
    frames: dict[str, np.ndarray] = {}
    terrain: dict[str, dict] = {}

    def make(spec) -> np.ndarray:
        """A spec is a module name, or {"base": spec} with any of: "match": name (shift colours to that module's),
        "strip": [name, x0, x1] (paste columns), "tint": [r, g, b, a], "holes": [[y, x], ...] + "holes_from": name,
        "over": name (paste a module with clear holes), "prop": name (a cut prop with a shadow)."""
        if isinstance(spec, str):
            return rgba(mods[spec])
        t = make(spec['base'])
        if 'match' in spec:
            t = match(t, rgba(mods[spec['match']]))
        if 'strip' in spec:
            name, x0, x1 = spec['strip']
            t = t.copy()
            t[:, x0:x1] = rgba(mods[name])[:, x0:x1]
        if 'tint' in spec:
            r, g, b, a = spec['tint']
            layer = np.zeros((N, N, 4), np.uint8)
            layer[...] = (r, g, b, a)
            t = blend_over(t, layer)
        if 'holes' in spec:
            t = t.copy()
            for y, x in spec['holes']:
                t[y, x] = rgba(mods[spec['holes_from']])[y, x]
        if 'over' in spec:
            t = over(t, rgba(mods[spec['over']]))
        if 'prop' in spec:
            p = mods[spec['prop']]
            t = blend_over(t, shadow(p))
            t = over(t, p)
        return t

    for tid, spec in recipe['terrain'].items():
        names = []
        for i, v in enumerate(spec['variants']):
            vs, weight = (v, 1) if not isinstance(v, list) else (v[0], v[1])
            fname = f'{tid}/{i}'
            frames[fname] = fill_holes(make(vs))
            names.append([fname, weight])
        entry: dict = {'variants': names}
        if 'edge' in spec:
            e = spec['edge']
            mat = make(e['material'])
            rim = tuple(e['rim']) if e.get('rim') else None
            prefix = f'{tid}/edge-'
            for s, c in edge_keys():
                frames[f'{prefix}{s}-{c}'] = edge_overlay(mat, s, c, tuple(e.get('depth', [2, 4])), rim, s * 16 + c)
            entry['edge'] = {'prefix': prefix, 'same': e['same']}
        terrain[tid] = entry
    for alias, target in recipe.get('aliases', {}).items():
        terrain[alias] = terrain[target]
    return frames, terrain


def write_atlas(frames: dict[str, np.ndarray]) -> dict:
    """Every frame at 3x, each with a 2 px border that repeats its edge pixels, so filtering at odd zooms
    never samples a neighbouring frame (no seams between squares)."""
    names = sorted(frames)
    cols = 16
    rows = (len(names) + cols - 1) // cols
    S, P = N * SCALE, 2
    C = S + 2 * P
    sheet = np.zeros((rows * C, cols * C, 4), np.uint8)
    atlas = {'frames': {}, 'meta': {'image': 'tiles.png', 'size': {'w': cols * C, 'h': rows * C}, 'scale': '1'}}
    for i, name in enumerate(names):
        x, y = (i % cols) * C, (i // cols) * C
        big = np.repeat(np.repeat(frames[name], SCALE, axis=0), SCALE, axis=1)
        sheet[y:y + C, x:x + C] = np.pad(big, ((P, P), (P, P), (0, 0)), mode='edge')
        atlas['frames'][name] = {'frame': {'x': x + P, 'y': y + P, 'w': S, 'h': S}}
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(sheet, 'RGBA').save(os.path.join(OUT, 'tiles.png'), optimize=True)
    return atlas


def main() -> None:
    recipe = json.load(open(os.path.join(SRC, 'recipe.json')))
    cells = os.path.join(SRC, 'cells') if '--cells' in sys.argv else None
    mods = load_sheets(recipe, cells)
    frames, terrain = build(recipe, mods)
    atlas = write_atlas(frames)
    with open(os.path.join(OUT, 'tiles.json'), 'w') as f:
        json.dump(atlas, f, indent=1, sort_keys=True)
    with open(os.path.join(OUT, 'terrain.json'), 'w') as f:
        json.dump(terrain, f, indent=1, sort_keys=True)
    print(f'{len(mods)} modules, {len(frames)} frames, {len(terrain)} terrain ids -> {OUT}')


if __name__ == '__main__':
    main()
