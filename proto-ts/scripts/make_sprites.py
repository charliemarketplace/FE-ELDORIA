"""Make sprite sheets and portraits for public/sprites from Muse art.

Usage: python3 scripts/make_sprites.py [--src sprites-src] [--out public/sprites] [--only id,id]

Reads sprites-src/figures.json and, for each figure, two Muse images:
- sprites-src/<id>-sheet.png: a person in four views in one row (front, back, left, right),
  or a creature in one view.
- sprites-src/<id>-face.png: a head-and-shoulders portrait.

For each figure the script:
1. makes the white background, reached from the image edge, transparent;
2. finds each view: the four widest runs of columns with figure pixels, or, when views touch, cuts at the
   emptiest column near each quarter of the figure span;
3. reduces each view to art pixels with one palette for the whole sheet: a pixel is clear when less than half
   its block is figure, else the most common palette colour in the block;
4. darkens the outer edge pixels to make a clean outline;
   the right view is the left view mirrored (or the left the right, with "sides": "mirror-right");
5. enlarges 2 times with no smoothing.

People: frames 24 x 32 art pixels (48 x 64 on screen, scale 1 in the game). Small folk stand 24 art pixels
tall, the others 30. Creatures: 24 x 24 (48 x 48). Portrait: 64 x 64 art pixels (128 x 128).

Muse prompts (tools/muse_image.py in dnd-eldoria-story, run with --claude). STYLE is: "Crisp pixel art in Game
Boy Advance tactics RPG style, light bright cheerful palette, flat colors, clean dark outline, cute chibi
proportions with a big head. Plain pure white background, no shadow, no ground, no text, no labels, no grid."
- Person sheet (--aspect 16:9): "Character sprite sheet. The same character drawn four times in one row, evenly
  spaced, full body standing, same size: facing the viewer, facing away (back view), facing left (side view),
  facing right (side view). STYLE Character: <look>."
- Creature sheet (--aspect 1:1): "Single creature sprite, full body, facing the viewer, centered. STYLE
  Creature: <look>."
- Face (--aspect 1:1 --ref <id>-sheet.png): "Character portrait bust of the same character as the reference
  image, head and shoulders, facing the viewer, looking slightly to the side. STYLE Character: <look>."

Writes to the out folder, as public/sprites/README.md asks: <id>.png (frames down, up, left, right, portrait),
<id>.json (Phaser atlas), <id>-portrait.png. Also writes sprites-src/preview.png: every figure, all frames.
"""
import argparse
import json
import os

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SCALE = 2
PERSON = (24, 32)
CREATURE = (24, 24)
PORTRAIT = 64
VIEWS = ['down', 'up', 'left', 'right']


def background(img, tol=34):
    """True where the pixel is near-white background connected to the image edge.
    Muse sometimes draws a faint line along the image edge, so a 2 % border counts as background."""
    a = np.asarray(img.convert('RGB')).astype(int)
    white = a.min(axis=2) >= 255 - tol
    h, w = white.shape
    by, bx = max(1, h // 50), max(1, w // 50)
    white[:by] = white[-by:] = True
    white[:, :bx] = white[:, -bx:] = True
    mark = Image.fromarray(np.where(white, 255, 0).astype(np.uint8), 'L').copy()  # floodfill needs its own buffer
    ImageDraw.floodfill(mark, (0, 0), 128)
    return np.asarray(mark) == 128


def runs(cols, min_gap):
    """Runs of True in a 1-D array, joining runs split by gaps narrower than min_gap."""
    out = []
    start = None
    for i, v in enumerate(list(cols) + [False]):
        if v and start is None:
            start = i
        elif not v and start is not None:
            out.append([start, i])
            start = None
    merged = []
    for r in out:
        if merged and r[0] - merged[-1][1] < min_gap:
            merged[-1][1] = r[1]
        else:
            merged.append(r)
    return merged


def valley_split(occ, n):
    """Cut the occupied span into n parts at the emptiest column near each expected boundary."""
    xs = np.where(occ > 0)[0]
    left, right = xs.min(), xs.max() + 1
    step = (right - left) / n
    cuts = [left]
    for k in range(1, n):
        mid = int(left + k * step)
        win = int(step * 0.2)
        seg = occ[mid - win: mid + win]
        cuts.append(mid - win + int(np.argmin(seg)))
    cuts.append(right)
    return [[cuts[i], cuts[i + 1]] for i in range(n)]


def bbox(mask):
    ys, xs = np.where(mask)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def palette_index(img, mask, colors):
    """Palette and per-pixel palette index, from the figure pixels only."""
    a = np.asarray(img.convert('RGB'))
    fg = a[mask]
    q = Image.fromarray(fg.reshape(1, -1, 3), 'RGB').quantize(colors=colors, method=Image.Quantize.MEDIANCUT,
                                                               dither=Image.Dither.NONE)
    pal = np.array(q.getpalette()[: colors * 3], dtype=np.uint8).reshape(-1, 3)
    idx = np.full(mask.shape, -1, dtype=int)
    idx[mask] = np.asarray(q).ravel()
    return pal, idx


def reduce(idx, pal, box, size):
    """One view: the region `box` of the index map, as an RGBA image of `size` art pixels."""
    x0, y0, x1, y1 = box
    sub = idx[y0:y1, x0:x1]
    w, h = size
    ys = np.linspace(0, sub.shape[0], h + 1).astype(int)
    xs = np.linspace(0, sub.shape[1], w + 1).astype(int)
    out = np.zeros((h, w, 4), dtype=np.uint8)
    n = len(pal)
    for j in range(h):
        for i in range(w):
            block = sub[ys[j]:ys[j + 1], xs[i]:xs[i + 1]]
            if block.size == 0 or (block >= 0).mean() < 0.5:
                continue
            bh, bw = block.shape
            core = block[bh // 4: bh - bh // 4 or None, bw // 4: bw - bw // 4 or None]
            counts = np.bincount(block[block >= 0], minlength=n) + 2 * np.bincount(core[core >= 0], minlength=n)
            out[j, i, :3] = pal[np.argmax(counts)]
            out[j, i, 3] = 255
    return out


def outline(a):
    """Darken opaque pixels that touch a clear pixel (or the frame edge), unless already dark."""
    op = a[:, :, 3] > 0
    pad = np.pad(op, 1, constant_values=False)
    edge = op & ~(pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:])
    rgb = a[:, :, :3].astype(float)
    dark = rgb.max(axis=2) < 80
    m = edge & ~dark
    rgb[m] = rgb[m] * 0.35 + np.array([20, 16, 28]) * 0.65
    a[:, :, :3] = rgb.astype(np.uint8)
    return a


def fit(box, max_w, max_h, scale):
    """Art-pixel size of a view at `scale` art pixels per source pixel, shrunk to fit max_w x max_h."""
    w, h = box[2] - box[0], box[3] - box[1]
    s = min(scale, max_w / w, max_h / h)
    return max(1, round(w * s)), max(1, round(h * s))


def place(view, frame_w, frame_h):
    """Put a view on a clear frame: centred, feet on the bottom row."""
    f = np.zeros((frame_h, frame_w, 4), dtype=np.uint8)
    h, w = view.shape[:2]
    x = (frame_w - w) // 2
    f[frame_h - h:, x:x + w] = view
    return f


def big(a):
    return Image.fromarray(a, 'RGBA').resize((a.shape[1] * SCALE, a.shape[0] * SCALE), Image.NEAREST)


def figure_frames(sheet, spec):
    img = Image.open(sheet).convert('RGB')
    mask = ~background(img)
    pal, idx = palette_index(img, mask, 24)
    if spec['kind'] == 'person':
        occ = mask.sum(axis=0)
        found = runs(occ > img.height // 100, int(img.width * 0.005))
        found = sorted(sorted(found, key=lambda r: r[1] - r[0], reverse=True)[:4])
        if len(found) != 4 or min(r[1] - r[0] for r in found) < img.width * 0.06:
            found = valley_split(occ, 4)
        boxes = []
        for x0, x1 in found:
            bx0, by0, bx1, by1 = bbox(mask[:, x0:x1])
            boxes.append((x0 + bx0, by0, x0 + bx1, by1))
        fw, fh = PERSON
        stand = 24 if spec.get('short') else 30
        tallest = max(b[3] - b[1] for b in boxes)
        scale = stand / tallest
        frames = {}
        for name, b in zip(VIEWS, boxes):
            size = fit(b, fw, fh, scale)
            frames[name] = outline(place(reduce(idx, pal, b, size), fw, fh))
        # Side views: one is the other mirrored, so the two always match (sides: "mirror-right" keeps the right view).
        if spec.get('sides') == 'mirror-right':
            frames['left'] = frames['right'][:, ::-1].copy()
        else:
            frames['right'] = frames['left'][:, ::-1].copy()
        return frames
    b = bbox(mask)
    fw, fh = CREATURE
    size = fit(b, fw, fh - 1, 1e9)
    return {'down': outline(place(reduce(idx, pal, b, size), fw, fh))}


def portrait(face):
    img = Image.open(face).convert('RGB')
    mask = ~background(img)
    pal, idx = palette_index(img, mask, 32)
    b = bbox(mask)
    size = fit(b, PORTRAIT, PORTRAIT, 1e9)
    return outline(place(reduce(idx, pal, b, size), PORTRAIT, PORTRAIT))


def write_sheet(out, fid, frames, face):
    tiles = [(n, big(frames[n])) for n in VIEWS if n in frames]
    por = big(face)
    w = sum(t.width for _, t in tiles) + por.width
    h = max(max(t.height for _, t in tiles), por.height)
    sheet = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    meta = {}
    x = 0
    for name, t in tiles + [('portrait', por)]:
        sheet.paste(t, (x, 0))
        meta[name] = {'frame': {'x': x, 'y': 0, 'w': t.width, 'h': t.height}}
        x += t.width
    sheet.save(os.path.join(out, f'{fid}.png'), optimize=True)
    json.dump({'frames': meta, 'meta': {'image': f'{fid}.png', 'size': {'w': w, 'h': h}, 'scale': '1'}},
              open(os.path.join(out, f'{fid}.json'), 'w'), indent=1)
    por.save(os.path.join(out, f'{fid}-portrait.png'), optimize=True)
    return tiles, por


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=os.path.join(ROOT, 'sprites-src'))
    ap.add_argument('--out', default=os.path.join(ROOT, 'public', 'sprites'))
    ap.add_argument('--only', default='')
    args = ap.parse_args()
    figs = json.load(open(os.path.join(args.src, 'figures.json')))['figures']
    only = set(filter(None, args.only.split(',')))
    os.makedirs(args.out, exist_ok=True)
    rows = []
    failed = []
    for fid, spec in figs.items():
        if only and fid not in only:
            continue
        sheet = os.path.join(args.src, f'{fid}-sheet.png')
        face = os.path.join(args.src, f'{fid}-face.png')
        if not (os.path.exists(sheet) and os.path.exists(face)):
            print(f'skip {fid}: no Muse art')
            continue
        try:
            tiles, por = write_sheet(args.out, fid, figure_frames(sheet, spec), portrait(face))
        except ValueError as e:
            failed.append(f'{fid}: {e}')
            continue
        rows.append((fid, tiles, por))
    # Preview: one row for each figure, on light grass so the outline shows as it does in the game.
    if rows and not only:
        rh = 136
        prev = Image.new('RGBA', (8 + 4 * 56 + 136 + 160, 8 + rh * len(rows)), (250, 248, 240, 255))
        d = ImageDraw.Draw(prev)
        for r, (fid, tiles, por) in enumerate(rows):
            y = 8 + r * rh
            d.text((8, y + 4), fid, fill=(30, 30, 30))
            x = 8
            for _, t in tiles:
                prev.paste((146, 214, 82, 255), (x, y + 20, x + 48, y + 20 + t.height))
                prev.alpha_composite(t, (x, y + 20))
                x += 56
            x = 8 + 4 * 56
            prev.paste((42, 46, 66, 255), (x, y, x + 128, y + 128))
            prev.alpha_composite(por, (x, y))
        # Three columns, so the sheet is wide rather than very tall.
        prev = prev.convert('RGB')
        q = (prev.height + 2) // 3
        wide = Image.new('RGB', (prev.width * 3, q), (250, 248, 240))
        for i in range(3):
            wide.paste(prev.crop((0, i * q, prev.width, min(prev.height, (i + 1) * q))), (i * prev.width, 0))
        wide.save(os.path.join(args.src, 'preview.png'), optimize=True)
    print(f'{len(rows)} figures -> {args.out}')
    for f in failed:
        print('FAILED', f)
    if failed:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
