"""Ask Muse for gridded sheets of terrain tiles. slice_tiles.py cuts them into modules.

Usage:
    python3 scripts/muse_tiles.py /path/to/dnd-eldoria-story [sheet ...] [--takes N]

Writes art-src/tiles/muse/<sheet>-<take>.png. Each sheet is a 4 x 4 grid of square tiles on a
magenta background. The key comes from the environment (MUSE_IMG or OPENROUTER_API_KEY): the
script runs tools/muse_image.py with --claude. Sheets that exist are kept; delete one to ask again.
"""
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'art-src', 'tiles', 'muse')

STYLE = (
    'Top-down 16x16 pixel art terrain tiles for a Game Boy Advance fantasy tactics game. '
    'Light, bright, sunny palette: fresh spring greens, clear sky blues, warm cream sand, soft warm greys. '
    'Crisp hard-edged pixels on a visible pixel grid, a small palette of flat colours, dark outlines only where '
    'needed, no anti-aliasing, no blur, no gradients, no text, no labels, no people. '
    'Each tile is seen from directly above and fills its square edge to edge. '
)
GRID = (
    ' Lay out exactly 16 square tiles as a 4 by 4 grid of equal squares on a solid flat magenta (#FF00FF) '
    'background, with an even magenta gap between all tiles and around the edge.'
)

SHEETS = {
    'grass': 'Sixteen grass tiles, all seamless repeating textures: short grass in four shades from pale spring '
             'green to deep meadow green, grass with tiny white flowers, grass with tiny yellow flowers, clover '
             'patches, tall grass tufts, grass with small pebbles, mossy grass, dry golden grass, lush dark grass, '
             'grass with fallen leaves, grass with pink flowers, trimmed lawn, wild meadow.',
    'water': 'Sixteen water tiles, all seamless repeating textures: calm deep blue water, clear shallow turquoise '
             'water, water with white ripple lines, water with small sparkles, water with lily pads, shallow water '
             'over sand, flowing river current lines, dark deep pool, pond water with reeds, water with small foam '
             'flecks, bright lagoon water, still water with a reflection glint, choppy water, murky green water, '
             'shallow water over pebbles, icy pale water.',
    'earth': 'Sixteen ground tiles, all seamless repeating textures: pale beach sand, sand with wind ripples, '
             'sand with tiny shells, warm brown dirt, packed dirt with pebbles, tilled farm soil in rows, dark wet '
             'mud, cracked dry earth, grey gravel, light grey ash, scorched black burnt ground with embers, broken '
             'stone rubble on dirt, red clay earth, dirt with grass tufts, rocky ground, cave floor.',
    'road': 'Sixteen road and path tiles, all seamless repeating textures: grey cobblestone road, warm sandstone '
            'paving, large square flagstones, herringbone red brick, dirt road with wheel ruts, gravel path, '
            'stepping stones in grass, wooden boardwalk planks running left to right, mossy old cobbles, '
            'pale marble tiles, hexagon stone paving, crushed shell path, worn dirt track, wooden bridge planks '
            'with rope rails, stone bridge deck, mosaic plaza tiles.',
    'build': 'Sixteen building material tiles, all seamless repeating textures: grey stone brick wall, sandstone '
             'block wall, red clay roof tiles, blue slate roof tiles, golden thatch straw roof, white plaster wall, '
             'timber frame wall, wooden plank floor, checkered stone floor, a log palisade of sharpened stakes, '
             'a closed wooden door with iron bands, mossy castle stone, rough fieldstone wall, red carpet, '
             'tiled kitchen floor, dark wooden shingles roof.',
    'props': 'Sixteen tiles, each a single object standing on a plain light green grass tile: a round leafy tree '
             'crown seen from above, a dark green pine tree, a bush with red berries, a flowering bush, a mossy '
             'boulder, a cluster of small rocks, a tree stump, a rounded gravestone, a stone cross grave marker, '
             'a grave mound of earth, a small grassy hill with a highlight, a short wooden fence, a hay bale, a '
             'stone well, a wooden signpost, a bed of flowers.',
}

# Second round: the same materials drawn chunky, on a true 16 x 16 grid, so they survive the cut to 16 pixels.
CHUNKY = (
    ' Draw every tile at exactly 16 by 16 pixels and show it enlarged, so each art pixel is a big clear square. '
    'Use few, large, simple shapes with a one-pixel dark outline: big bricks, big stones, wide planks.'
)
SHEETS['road16'] = (
    'Sixteen road and floor tiles, all seamless repeating textures: grey cobblestones (about six big stones), '
    'warm sandstone paving (four big slabs), light grey flagstones (four big squares), red brick paving in a simple '
    'running bond, packed brown dirt road, grey gravel, cream marble slabs, pale hexagon paving (three big hexagons), '
    'mossy grey cobbles, wooden floor planks running left to right, wooden bridge planks running top to bottom '
    'with a rope rail along the top and bottom edges, grey stone bridge deck, sandy shell path, golden straw floor, '
    'light wooden boardwalk, terracotta floor tiles.' + CHUNKY
)
SHEETS['build16'] = (
    'Sixteen wall and roof tiles, all seamless repeating textures: grey stone brick wall (four rows of big bricks), '
    'sandstone block wall, red clay roof tiles in rows of big scallops, blue slate roof, golden thatch roof, '
    'white plaster wall with a dark timber beam, wooden log palisade of six sharpened stakes, mossy grey castle '
    'wall, rough fieldstone wall, dark wooden shingle roof, green copper roof, a closed wooden door with two iron '
    'bands, an open doorway with a dark inside, a stone archway, a shuttered window in a plaster wall, '
    'a brick chimney top.' + CHUNKY
)


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    takes = 2
    if '--takes' in sys.argv:
        takes = int(sys.argv[sys.argv.index('--takes') + 1])
        args = [a for a in args if a != str(takes)]
    if not args:
        sys.exit(__doc__)
    story, names = args[0], args[1:] or list(SHEETS)
    muse = os.path.join(story, 'tools', 'muse_image.py')
    os.makedirs(OUT, exist_ok=True)
    for name in names:
        for take in range(1, takes + 1):
            out = os.path.join(OUT, f'{name}-{take}.png')
            if os.path.exists(out):
                print('keep', out)
                continue
            prompt = STYLE + SHEETS[name] + GRID
            cmd = ['uv', 'run', muse, prompt, '-o', out, '--claude', '--aspect', '1:1']
            print('ask', name, take, flush=True)
            r = subprocess.run(cmd)
            if r.returncode:
                print('FAILED', name, take, file=sys.stderr)


if __name__ == '__main__':
    main()
