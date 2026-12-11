"""Make game sprites and portraits from the campaign art in dnd-eldoria-story.

Usage: python3 scripts/import_art.py /path/to/dnd-eldoria-story [out_dir]

Writes PNGs to public/art/ (not committed): <slug>-sprite.png, a full-body
standee with the white background removed, and <slug>-portrait.png, a
square headshot. Units without art keep the code-drawn placeholder.
"""
import os
import sys
from collections import deque

from PIL import Image

UNITS = {
    'brannoc-hale': 'npcs/major',
    'gorza-redtusk': 'npcs/major',
    'pell-underbough': 'npcs/major',
    'wren-calloway': 'npcs/major',
    'durgan-ashfall': 'npcs/major',
    'tamsin-reyl': 'npcs/major',
    'ilsabet-marrow': 'npcs/major',
    'ghoul': 'npcs/enemies',
    'mummy': 'npcs/enemies',
}
SPRITE_H = 168  # 3x a 56-px standee on a 48-px tile
PORTRAIT = 192


def cut_background(im, tol=28):
    """Flood-fill the near-white background from the border and make it clear."""
    im = im.convert('RGBA')
    w, h = im.size
    px = im.load()
    def bg(x, y):
        r, g, b, _ = px[x, y]
        return r > 255 - tol and g > 255 - tol and b > 255 - tol
    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.extend([(x, 0), (x, h - 1)])
    for y in range(h):
        q.extend([(0, y), (w - 1, y)])
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i] or not bg(x, y):
            continue
        seen[i] = 1
        px[x, y] = (255, 255, 255, 0)
        if x > 0: q.append((x - 1, y))
        if x < w - 1: q.append((x + 1, y))
        if y > 0: q.append((x, y - 1))
        if y < h - 1: q.append((x, y + 1))
    # soften the halo: pixels next to the cut-out become half transparent
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if seen[y * w + x]:
                continue
            if seen[y * w + x - 1] or seen[y * w + x + 1] or seen[(y - 1) * w + x] or seen[(y + 1) * w + x]:
                r, g, b, a = px[x, y]
                px[x, y] = (r, g, b, a // 2)
    return im


def main():
    repo = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', 'public', 'art')
    os.makedirs(out, exist_ok=True)
    for slug, folder in UNITS.items():
        full = os.path.join(repo, folder, f'{slug}_fullbody.png')
        head = os.path.join(repo, folder, f'{slug}_headshot.png')
        if os.path.exists(full):
            im = Image.open(full).convert('RGB')
            im.thumbnail((SPRITE_H * 2, SPRITE_H * 2 * im.height // im.width))
            im = cut_background(im)
            im = im.crop(im.getbbox())
            im.thumbnail((SPRITE_H, SPRITE_H), Image.LANCZOS)
            im.save(os.path.join(out, f'{slug}-sprite.png'), optimize=True)
        src = head if os.path.exists(head) else full
        if os.path.exists(src):
            im = Image.open(src).convert('RGB')
            s = min(im.size)
            if src == full:  # no headshot: take the top of the body art
                im = im.crop((0, 0, s, s))
            else:
                im = im.crop(((im.width - s) // 2, 0, (im.width - s) // 2 + s, s))
            im = im.resize((PORTRAIT, PORTRAIT), Image.LANCZOS)
            im.save(os.path.join(out, f'{slug}-portrait.png'), optimize=True)
        print(slug, 'ok' if os.path.exists(full) else 'no art')


if __name__ == '__main__':
    main()
