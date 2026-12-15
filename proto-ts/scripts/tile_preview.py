"""Preview sheet for the map tile atlas: every terrain's variants and edges, and two game maps drawn with them.

Usage: python3 scripts/tile_preview.py [out.png]      (default art-src/tiles/preview.png)

Reads public/tiles/tiles.png, tiles.json and terrain.json, and chooses frames the same way as
src/game/tilePick.ts (same square hash, same edge rule), so the maps look as they do in the game.
"""
import json
import os
import re
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..'))
TILES = os.path.join(ROOT, 'public', 'tiles')
S = 48
BG = (250, 247, 238)
INK = (40, 44, 60)

BATTLE_LEGEND = {'.': 'grass', '=': 'road', 'B': 'bridge', 'T': 'forest', 'r': 'rubble', '^': 'hill', 'g': 'grave',
                 '~': 'water', '#': 'wall', 'w': 'woodwall', '+': 'doorClosed', '/': 'doorOpen',
                 ',': 'flagstone', 'c': 'carpet', 'S': 'coffin', ':': 'straw', 'x': 'fallen', '_': 'dais', 's': 'shallows', 'a': 'sand'}
WORLD_LEGEND = {'.': 'grass', '=': 'road', ',': 'floor', '#': 'wall', '~': 'water', 'T': 'tree', 'H': 'building',
                'D': 'door', 'B': 'bridge', 's': 'shrub'}


def u32(v: int) -> int:
    return v & 0xFFFFFFFF


def imul(a: int, b: int) -> int:
    return u32(u32(a) * u32(b))


def to_i32(v: int) -> int:
    v = u32(v)
    return v - (1 << 32) if v & 0x80000000 else v


def square_hash(x: int, y: int, salt: int = 0) -> float:
    """Same as squareHash in src/game/tilePick.ts."""
    h = to_i32(x * 374761393 + y * 668265263 + salt * 2246822519)
    h = imul(h ^ (u32(h) >> 13), 1274126177)
    h = u32(h) ^ (u32(h) >> 16)
    return u32(h) / 4294967296


def pick(spec: dict, x: int, y: int) -> str:
    total = sum(w for _, w in spec['variants'])
    r = square_hash(x, y) * total
    for name, w in spec['variants']:
        r -= w
        if r < 0:
            return name
    return spec['variants'][-1][0]


def edge(tid: str, e: dict, x: int, y: int, at) -> str | None:
    def other(dx: int, dy: int) -> bool:
        t = at(x + dx, y + dy)
        return t is not None and t != tid and t not in e['same']
    n, ea, s, w = other(0, -1), other(1, 0), other(0, 1), other(-1, 0)
    sides = (1 if n else 0) | (2 if ea else 0) | (4 if s else 0) | (8 if w else 0)
    c = 0
    if not n and not ea and other(1, -1): c |= 1
    if not s and not ea and other(1, 1): c |= 2
    if not s and not w and other(-1, 1): c |= 4
    if not n and not w and other(-1, -1): c |= 8
    return f"{e['prefix']}{sides}-{c}" if sides or c else None


class Atlas:
    def __init__(self) -> None:
        self.img = Image.open(os.path.join(TILES, 'tiles.png')).convert('RGBA')
        self.frames = json.load(open(os.path.join(TILES, 'tiles.json')))['frames']
        self.set = json.load(open(os.path.join(TILES, 'terrain.json')))

    def frame(self, name: str) -> Image.Image:
        f = self.frames[name]['frame']
        return self.img.crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h']))

    def draw_map(self, rows: list[str], legend: dict) -> Image.Image:
        h, w = len(rows), len(rows[0])
        out = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 255))

        def at(x: int, y: int):
            return legend[rows[y][x]] if 0 <= x < w and 0 <= y < h else None

        for y in range(h):
            for x in range(w):
                tid = at(x, y)
                spec = self.set.get(tid)
                if not spec:
                    continue
                out.alpha_composite(self.frame(pick(spec, x, y)), (x * S, y * S))
                if spec.get('edge'):
                    e = edge(tid, spec['edge'], x, y, at)
                    if e:
                        out.alpha_composite(self.frame(e), (x * S, y * S))
        return out


def battle_map() -> list[str]:
    src = open(os.path.join(ROOT, 'src', 'data', 'maps.ts')).read()
    body = src[src.index('GRAVEWATCH_FORD'):]
    return [r for r in re.findall(r"'([^' ]{8,})'", body[:body.index(']);')]) if set(r) <= set(BATTLE_LEGEND)]


def world_map(name: str) -> list[str]:
    rows, on = [], False
    for line in open(os.path.join(ROOT, 'world', 'maps', name + '.yaml')):
        if line.startswith('tiles:'):
            on = True
            continue
        if on:
            m = re.match(r'\s*-\s*"(.*)"', line)
            if not m:
                break
            rows.append(m.group(1))
    return rows


def main() -> None:
    out_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'art-src', 'tiles', 'preview.png')
    a = Atlas()
    battle = a.draw_map(battle_map(), BATTLE_LEGEND)
    market = a.draw_map(world_map('eldoria_market'), WORLD_LEGEND)

    # Variant rows: one row per terrain id (aliases skipped).
    ids, seen = [], set()
    for tid, spec in a.set.items():
        key = json.dumps(spec['variants'])
        if key not in seen:
            seen.add(key)
            ids.append(tid)
    label_w, gap = 130, 6
    var_w = label_w + max(len(a.set[t]['variants']) for t in ids) * (S + gap)
    var_h = len(ids) * (S + gap)
    edge_ids = [t for t in ids if a.set[t].get('edge')]
    edge_names = {t: sorted((n for n in a.frames if n.startswith(a.set[t]['edge']['prefix'])),
                            key=lambda n: tuple(int(v) for v in n.rsplit('-', 2)[-2:])) for t in edge_ids}
    ecols = 16
    edge_h = sum(((len(v) + ecols - 1) // ecols) * (S + gap) + 24 for v in edge_names.values())

    pad = 20
    maps_w = battle.width + pad + market.width
    W = pad * 2 + max(maps_w, var_w + pad + ecols * (S + gap))
    H = pad * 3 + 30 + max(battle.height, market.height) + 30 + max(var_h, edge_h) + 30
    sheet = Image.new('RGBA', (W, H), (*BG, 255))
    d = ImageDraw.Draw(sheet)
    y = pad
    d.text((pad, y), 'Gravewatch Ford (battle)', fill=INK)
    d.text((pad + battle.width + pad, y), 'Eldoria Market (field)', fill=INK)
    y += 18
    sheet.alpha_composite(battle, (pad, y))
    sheet.alpha_composite(market, (pad + battle.width + pad, y))
    y += max(battle.height, market.height) + pad + 10
    d.text((pad, y), 'Terrain variants (weight)', fill=INK)
    ex = pad + var_w + pad
    d.text((ex, y), 'Edge overlays over their own ground', fill=INK)
    y += 18
    for i, tid in enumerate(ids):
        ry = y + i * (S + gap)
        d.text((pad, ry + S // 2 - 6), tid, fill=INK)
        for j, (name, wgt) in enumerate(a.set[tid]['variants']):
            x = pad + label_w + j * (S + gap)
            sheet.alpha_composite(a.frame(name), (x, ry))
            d.text((x + 2, ry + S - 11), str(wgt), fill=(255, 255, 255))
    ey = y
    for tid in edge_ids:
        d.text((ex, ey), f'{tid}: {len(edge_names[tid])} overlays', fill=INK)
        ey += 16
        base = a.frame(a.set[tid]['variants'][0][0])
        for k, name in enumerate(edge_names[tid]):
            x, yy = ex + (k % ecols) * (S + gap), ey + (k // ecols) * (S + gap)
            cell = base.copy()
            cell.alpha_composite(a.frame(name))
            sheet.alpha_composite(cell, (x, yy))
        ey += ((len(edge_names[tid]) + ecols - 1) // ecols) * (S + gap) + 8
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    sheet.convert('RGB').save(out_path, optimize=True)
    print('saved', out_path, sheet.size)


if __name__ == '__main__':
    main()
