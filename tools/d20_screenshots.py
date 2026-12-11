"""Drive the real D20 level through the state machine and save screenshots.

Usage: python tools/d20_screenshots.py OUT_DIR   (seed 2026, same rolls every run)
"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT); os.chdir(ROOT)
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
from tools import play_harness as harness
harness.boot()
import pygame
import app.engine.config as cf
cf.SETTINGS['animation'] = 'Never'
from app.engine import game_state, engine, d20_combat, action
from app.engine.game_state import game as G
from app.utilities import static_random

def frame(event=None):
    engine.update_time()
    surf = harness.get_surf()
    surf, repeat = G.state.update(event, surf)
    guard = 0
    while repeat and guard < 200:
        surf, repeat = G.state.update([], surf); guard += 1
    return surf

def pump(n=1, event=None):
    s = None
    for i in range(n):
        s = frame(event if i == 0 else None)
    return s

def until(pred, maxf=4000, event=None):
    for i in range(maxf):
        s = frame(event if i == 0 else None)
        if pred():
            return s
    raise TimeoutError(G.state.state_names())

def save(surf, name):
    big = pygame.transform.scale(surf, (surf.get_width() * 4, surf.get_height() * 4))
    pygame.image.save(big, os.path.join(OUT, name))
    print('saved', name, G.state.state_names())

game_state.start_level('D20')
static_random.set_seed(2026)
until(lambda: G.state.current() == 'free')
cur = lambda: G.state.current()
print(G.state.state_names())
# 1. map overview: cursor on Brannoc, camera at top hall
G.cursor.set_pos((10, 2)); s = pump(30)
save(s, '1-map-north.png')
G.cursor.set_pos((10, 11)); s = pump(60)
save(s, '1-map-south.png')

# Full map: four real viewport frames with the camera in each corner, stitched.
from app.constants import TILEWIDTH, TILEHEIGHT, TILEX, TILEY
cf.SETTINGS['show_terrain'] = False; cf.SETTINGS['show_objective'] = False
W, H = G.tilemap.width, G.tilemap.height
full = pygame.Surface((W * TILEWIDTH, H * TILEHEIGHT))
for cx, cy in [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)]:
    G.cursor.set_pos((cx, cy)); pump(80)
    G.cursor.hide(); s = pump(1)
    camx, camy = G.camera.get_xy()
    full.blit(s, (int(camx * TILEWIDTH), int(camy * TILEHEIGHT)))
    G.cursor.show()
save(full, '0-full-map.png')
cf.SETTINGS['show_terrain'] = True; cf.SETTINGS['show_objective'] = True

def top():
    return G.state.current_state()

def choose_menu(label):
    st = top()
    st.menu.set_selection(label)
    return frame('SELECT')

def path_tile_next_to(unit, target):
    """Nearest tile next to target that unit can reach this turn."""
    from app.engine import target_system
    moves = G.path_system.get_valid_moves(unit)
    best = None
    for dx, dy in [(0, -1), (-1, 0), (1, 0), (0, 1)]:
        p = (target.position[0] + dx, target.position[1] + dy)
        if p in moves and (G.board.get_unit(p) in (None, unit)):
            return p
    return None

# 2. Move range: select Brannoc on turn 1.
G.cursor.set_pos((3, 4)); pump(60)
G.cursor.set_pos((10, 2)); pump(30)
s = until(lambda: G.state.current() == 'move', event='SELECT')
s = pump(30)
save(s, '2-move-range-brannoc.png')
pump(1, 'BACK'); until(lambda: G.state.current() == 'free')

# End turn 1; enemy phase moves the ghouls up.
G.state.change('turn_change')
until(lambda: G.phase.get_current() == 'player' and G.turncount == 2 and G.state.current() == 'free', maxf=40000)
print('turn', G.turncount, [(u.nid, u.position, u.get_hp()) for u in G.units if u.position])
for r in d20_combat.LOG: print('  ', r.attacker, r.roll_line(), r.damage_line())

# 3. Turn 2: each Haterade walks next to a ghoul (or into bow range) and attacks.
def walk_cursor(dest):
    # One tile at a time, like arrow-key presses, so the cursor builds the move path.
    while tuple(G.cursor.position) != tuple(dest):
        x, y = G.cursor.position
        if y != dest[1]:
            G.cursor.move(0, 1 if dest[1] > y else -1, sound=False)
        else:
            G.cursor.move(1 if dest[0] > x else -1, 0, sound=False)
        pump(3)

def attack_with(unit_nid, target_nid, shot_prefix, dest=None):
    unit = G.get_unit(unit_nid); target = G.get_unit(target_nid)
    if not target or not target.position or target.get_hp() <= 0:
        return None
    G.cursor.set_pos(unit.position); pump(20)
    until(lambda: G.state.current() == 'move', event='SELECT'); pump(5)
    dest = dest or path_tile_next_to(unit, target)
    walk_cursor(dest); pump(5)
    until(lambda: G.state.current() == 'menu', event='SELECT', maxf=2000); pump(5)
    choose_menu('Attack')
    until(lambda: G.state.current() in ('weapon_choice', 'combat_targeting'), maxf=200)
    if G.state.current() == 'weapon_choice':
        pump(5); frame('SELECT')
    until(lambda: G.state.current() == 'combat_targeting', maxf=200)
    G.cursor.set_pos(target.position); s = pump(40)
    if shot_prefix:
        save(s, shot_prefix + '-forecast.png')
    n = len(d20_combat.LOG)
    frame('SELECT')
    until(lambda: len(d20_combat.LOG) > n, maxf=3000)
    # Let the map combat finish (HP bar drain), then shoot.
    until(lambda: G.state.current() not in ('combat', 'dying'), maxf=3000)
    s = pump(8)
    r = d20_combat.LOG[n]
    print(unit_nid, '->', target_nid, r.roll_line(), '|', r.damage_line(), '| hp', target.get_hp())
    save(s, shot_prefix + '-result.png')
    return r

attack_with('H_Brannoc', 'D20_Ghoul3', '3-brannoc')
attack_with('H_Gorza', 'D20_Ghoul4', '4-gorza')
attack_with('H_Pell', 'D20_Ghoul2', '5-pell')
attack_with('H_Wren', 'D20_Ghoul1', '6-wren', dest=(8, 2))

# 7. Enemy phase (the turn ends by itself once all four have acted): capture each ghoul roll.
n = len(d20_combat.LOG); shot = 0
for i in range(40000):
    s = frame()
    if len(d20_combat.LOG) > n:
        r = d20_combat.LOG[n]
        until(lambda: G.state.current() not in ('combat', 'dying'), maxf=3000)
        s = pump(3)
        shot += 1
        print('enemy', r.attacker, '->', r.defender, r.roll_line(), '|', r.damage_line())
        save(s, '7-ghoul-attack-%d.png' % shot)
        n = len(d20_combat.LOG)
    if G.phase.get_current() == 'player' and G.turncount == 3 and G.state.current() == 'free':
        break
