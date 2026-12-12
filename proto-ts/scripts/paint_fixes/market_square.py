"""Market Square painting: move four crate piles, the forge cart and the two market crosses onto their squares.

Muse drew the scene well but put these objects up to one and a half squares from their squares in the map
(src/data/arenas.ts). This cuts each one out, pastes it on its square, and covers the old spot with clean
cobbles from the same painting.

Usage: python3 scripts/paint_fixes/market_square.py maps-src/market-square-muse.webp maps-src/market-square-paint.webp
"""
import sys
from PIL import Image, ImageFilter
import numpy as np
SQ = 128
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB').resize((10 * SQ, 8 * SQ), Image.LANCZOS)
base = im.copy()
R = lambda x0, y0, x1, y1: tuple(int(round(v * SQ)) for v in (x0, y0, x1, y1))

def objmask(img):
    a = np.asarray(img).astype(int)
    mx, mn = a.max(axis=2), a.min(axis=2)
    m = ((mx - mn) > 40) | (mx < 90)
    m = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(2))
    return m

def move(box, dx, dy, clean):
    x0, y0, x1, y1 = R(*box)
    piece = base.crop((x0, y0, x1, y1))
    mask = objmask(piece)
    # cover the old spot with clean cobbles of the same size
    cx, cy = R(clean[0], clean[1], 0, 0)[:2]
    im.paste(base.crop((cx, cy, cx + x1 - x0, cy + y1 - y0)), (x0, y0))
    return piece, mask, (x0 + int(dx * SQ), y0 + int(dy * SQ))

moves = [
    move((0.0, 1.75, 1.95, 3.15), +1.55, 0.05, (2.1, 3.3)),   # crates north-west -> (2,2)
    move((0.0, 4.75, 1.95, 6.15), +1.55, 0.05, (2.1, 3.3)),   # crates south-west -> (2,5)
    move((8.05, 1.75, 9.95, 3.15), -1.15, 0.05, (2.1, 3.3)),  # north-east -> (7,2)
    move((8.05, 4.75, 9.95, 6.15), -1.15, 0.05, (2.1, 3.3)),  # south-east -> (7,5)
    move((6.05, 3.55, 7.25, 4.75), +0.8, 0.0, (2.1, 3.3)),     # forge cart -> (7,4)
    move((4.15, 0.35, 5.85, 2.0), 0.0, -0.4, (2.1, 3.3)),      # north market cross -> onto the steps row
    move((4.15, 5.55, 5.85, 7.2), 0.0, +0.35, (2.1, 3.3)),     # south market cross
]
for piece, mask, at in moves:
    im.paste(piece, at, mask)
# a leftover sliver of the cart beside the fountain
x0, y0, x1, y1 = R(5.9, 3.8, 6.2, 4.6)
cx, cy = R(2.1, 3.3, 0, 0)[:2]
im.paste(base.crop((cx, cy, cx + x1 - x0, cy + y1 - y0)), (x0, y0))
im.save(out)
