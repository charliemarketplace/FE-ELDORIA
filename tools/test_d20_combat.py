#!/usr/bin/env python3
"""d20 combat prototype: rules, the D20 test map, and a seeded replay.

Checks:
  1. Dice and critical-range parsing, and forecast percentages.
  2. 3.5e attack-roll rules with scripted dice: natural 1 misses, natural 20
     hits, threats confirm, critical damage rolls the dice again, minimum 1.
  3. The mode is per level: D20 has it, S1 keeps Fire Emblem math.
  4. The D20 map: every square has a known terrain, and every unit starts
     in bounds, on a square its class can stand on, with no two on one square.
  5. Real combat on D20 (interaction.start_combat): one d20 attack, no
     counterattack, no speed double, damage equals the rolled dice.
  6. Enemy phase: the ghouls' AI attacks with d20 rolls.
  7. A fixed seeded fight played twice ends in the same final state, and
     that state matches the recorded golden values.

Run with:
  uv run --no-project --python 3.12 --with pygame-ce --with typing-extensions python tools/test_d20_combat.py
"""
import hashlib
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from tools import play_harness as harness
harness.boot()

from app.data.database.database import DB
from app.data.resources.resources import RESOURCES
from app.engine import action, combat_calcs, d20_combat, game_state
from app.engine.combat import interaction
from app.engine.objects.tilemap import TileMapObject
from app.utilities import static_random

FAILURES = []


def check(label, condition, detail=''):
    print('[%s] %s: %s' % ('PASS' if condition else 'FAIL', label, detail))
    if not condition:
        FAILURES.append('%s -- %s' % (label, detail))
    return condition


class Unit:
    """Stand-in with the two attributes resolve_attack reads."""
    def __init__(self, nid):
        self.nid = nid


def scripted_rolls(values):
    """Make d20_combat.roll() return `values` in order."""
    seq = list(values)
    real = d20_combat.roll

    def fake(sides):
        v = seq.pop(0)
        assert 1 <= v <= sides, (v, sides)
        return v
    d20_combat.roll = fake
    return real


print('=' * 78)
print('D20 COMBAT PROTOTYPE')
print('=' * 78)

# ---------------------------------------------------------------------------
print('\n--- [1] Parsing and forecast numbers ---')
check('1. parse 1d8+2', d20_combat.parse_dice('1d8+2') == (1, 8, 2))
check('1. parse 2d4', d20_combat.parse_dice('2d4') == (2, 4, 0))
check('1. parse 1d4-1', d20_combat.parse_dice('1d4-1') == (1, 4, -1))
check('1. parse 19-20/x2', d20_combat.parse_crit('19-20/x2') == (19, 2))
check('1. parse 20/x3', d20_combat.parse_crit('20/x3') == (20, 3))
P = d20_combat.D20Profile
check('1. +7 vs AC 14 hits on 7+ = 70%', d20_combat.hit_chance(P(10, 7, '1d8'), P(14, 0, '1d4')) == 70)
check('1. natural 20 floor = 5%', d20_combat.hit_chance(P(10, 2, '1d8'), P(40, 0, '1d4')) == 5)
check('1. natural 1 ceiling = 95%', d20_combat.hit_chance(P(10, 30, '1d8'), P(5, 0, '1d4')) == 95)
check('1. average 1d12+4 = 10', d20_combat.average_damage(P(10, 8, '1d12+4')) == 10)

# ---------------------------------------------------------------------------
print('\n--- [2] Attack-roll rules with scripted dice ---')
A, D = Unit('A'), Unit('D')
real_roll = scripted_rolls([1])
r = d20_combat.resolve_attack(A, D, P(10, 30, '1d8'), P(5, 0, '1d4'))
check('2. natural 1 misses even at +30 vs AC 5', not r.hit and r.damage == 0, r.roll_line())

scripted_rolls([20, 5, 6])  # attack, confirm (5+0 < 99), damage
r = d20_combat.resolve_attack(A, D, P(10, 0, '1d8'), P(99, 0, '1d4'))
check('2. natural 20 hits AC 99', r.hit, r.roll_line())
check('2. natural 20 threat, confirm misses -> normal damage',
      r.threat and not r.crit and r.damage == 6, '%s | %s' % (r.roll_line(), r.damage_line()))

scripted_rolls([19, 12, 3, 4])  # 19+7=26 hit AC 16, threat 19-20, confirm 12+7=19 hits, 2 dice
r = d20_combat.resolve_attack(A, D, P(10, 7, '1d8+2', 19, 2), P(16, 0, '1d4'))
check('2. 19 in 19-20 range confirms -> crit x2',
      r.crit and r.mult == 2 and r.faces == [3, 4] and r.flat == 4 and r.damage == 11,
      '%s | %s' % (r.roll_line(), r.damage_line()))

scripted_rolls([19, 10])  # 19+0 = 19 vs AC 16: hit, but 20/x3 weapon -> no threat
r = d20_combat.resolve_attack(A, D, P(10, 0, '1d12+4', 20, 3), P(16, 0, '1d4'))
check('2. 19 outside a 20/x3 range is a plain hit', r.hit and not r.threat and r.damage == 14, r.damage_line())

scripted_rolls([15, 1])  # 15-1 = 14 vs AC 14 hits; 1d4-1 rolls 1 -> 0 -> minimum 1
r = d20_combat.resolve_attack(A, D, P(10, -1, '1d4-1'), P(14, 0, '1d4'))
check('2. total equal to AC hits; damage minimum 1', r.hit and r.damage == 1, r.damage_line())

scripted_rolls([10])  # 10+3 = 13 vs AC 14 misses
r = d20_combat.resolve_attack(A, D, P(10, 3, '1d8'), P(14, 0, '1d4'))
check('2. total under AC misses', not r.hit, r.roll_line())
d20_combat.roll = real_roll

# ---------------------------------------------------------------------------
print('\n--- [3] Mode is per level ---')
check('3. D20 carries the D20Combat tag', d20_combat.level_uses_d20('D20'))
others = [l.nid for l in DB.levels if l.nid != 'D20' and d20_combat.level_uses_d20(l.nid)]
check('3. no other level uses d20 combat', not others, others)

game = game_state.start_level('S1')
rowan = game.get_unit('Rowan')
soldier = game.get_unit('Iska')  # any second unit: S1 adds its enemies in an event
fe_hit = combat_calcs.compute_hit(rowan, soldier, rowan.get_weapon(), soldier.get_weapon(), 'attack', (0, 0))
check('3. S1 is not in d20 mode', not d20_combat.active())
check('3. S1 forecast is FE hit math (not a multiple of 5 from AC)',
      d20_combat.pair(rowan, soldier) is None and fe_hit is not None, 'hit=%s' % fe_hit)

# ---------------------------------------------------------------------------
print('\n--- [4] D20 map: terrain and start squares ---')
level = DB.levels.get('D20')
tilemap = TileMapObject.from_prefab(RESOURCES.tilemaps.get(level.tilemap))
W, H = tilemap.width, tilemap.height
missing = [(x, y) for x in range(W) for y in range(H)
           if tilemap.get_terrain((x, y)) is None or DB.terrain.get(tilemap.get_terrain((x, y))) is None]
check('4. every square has a known terrain', not missing, '%dx%d, missing %s' % (W, H, missing[:10]))

mcost_names = DB.mcost.terrain_types
seen = {}
bad = []
for lu in level.units:
    pos = tuple(lu.starting_position)
    prefab = DB.units.get(lu.nid)
    klass = DB.classes.get(prefab.klass)
    mtype = DB.terrain.get(tilemap.get_terrain(pos)).mtype
    cost = DB.mcost.get_mcost(klass.movement_group, mtype)
    if not (0 <= pos[0] < W and 0 <= pos[1] < H):
        bad.append('%s out of bounds %s' % (lu.nid, pos))
    elif cost >= 99:
        bad.append('%s on impassable %s at %s' % (lu.nid, mtype, pos))
    if pos in seen:
        bad.append('%s shares %s with %s' % (lu.nid, pos, seen[pos]))
    seen[pos] = lu.nid
check('4. %d units start in bounds, passable, one per square' % len(level.units), not bad, bad)

# ---------------------------------------------------------------------------
print('\n--- [5] Real combat on D20 ---')


def level_over(g):
    cur = g.state.current() or ''
    return cur.startswith('title') or cur == 'game_over'


def settle():
    """Pump frames until combat, death and any win/lose event finish."""
    harness.run_until(lambda g: g.state.current() == 'free' or level_over(g), max_frames=4000)


game = game_state.start_level('D20')
check('5. D20 is in d20 mode', d20_combat.active())
brannoc, ghoul = game.get_unit('H_Brannoc'), game.get_unit('D20_Ghoul1')
w = brannoc.get_weapon()
fc_hit = combat_calcs.compute_hit(brannoc, ghoul, w, ghoul.get_weapon(), 'attack', (0, 0))
fc_dmg = combat_calcs.compute_damage(brannoc, ghoul, w, ghoul.get_weapon(), 'attack', (0, 0))
check('5. forecast: Brannoc +7 vs ghoul AC 14 = 70%, 1d8+2 avg 6', (fc_hit, fc_dmg) == (70, 6),
      'hit=%s dmg=%s' % (fc_hit, fc_dmg))
check('5. no counterattack, no double',
      not combat_calcs.can_counterattack(brannoc, w, ghoul, ghoul.get_weapon()) and
      combat_calcs.compute_attack_phases(brannoc, ghoul, w, ghoul.get_weapon(), 'attack', (0, 0)) == 1)

static_random.set_seed(3)
action.do(action.Teleport(brannoc, (7, 9)))
hp_before, b_hp_before = ghoul.get_hp(), brannoc.get_hp()
interaction.start_combat(brannoc, ghoul.position, w, skip=True)
settle()
check('5. exactly one attack roll logged', len(d20_combat.LOG) == 1, [r.roll_line() for r in d20_combat.LOG])
r = d20_combat.LOG[-1]
lost = hp_before - ghoul.get_hp()
check('5. ghoul lost exactly the rolled damage', lost == min(r.damage, hp_before),
      '%s | %s | lost %d' % (r.roll_line(), r.damage_line(), lost))
check('5. Brannoc took no counter damage', brannoc.get_hp() == b_hp_before)
check('5. pending damage cleared', d20_combat.PENDING_DAMAGE is None)

# ---------------------------------------------------------------------------
print('\n--- [6] Enemy phase: ghoul AI attacks with d20 ---')
game = game_state.start_level('D20')
static_random.set_seed(11)
# Put the party in reach so the ghouls (AI 'Attack') have targets this turn.
for nid, pos in [('H_Brannoc', (8, 8)), ('H_Gorza', (13, 8)), ('H_Wren', (10, 8)), ('H_Pell', (11, 8))]:
    action.do(action.Teleport(game.get_unit(nid), pos))
harness.run_until(lambda g: g.state.current() == 'free', max_frames=4000)
game.state.change('turn_change')
harness.run_until(lambda g: g.phase.get_current() == 'player' and g.turncount == 2 and g.state.current() == 'free',
                  max_frames=40000)
ghoul_rolls = [r for r in d20_combat.LOG if r.attacker.startswith('D20_Ghoul')]
check('6. every ghoul attacked once with a d20 roll', len(ghoul_rolls) == 4,
      [r.roll_line() for r in ghoul_rolls])
check('6. no player counterattacks logged', all(r.attacker.startswith('D20_Ghoul') for r in d20_combat.LOG))

# ---------------------------------------------------------------------------
print('\n--- [7] Seeded replay ---')
# A fixed fight: each Haterade in turn steps next to the lowest-HP ghoul and
# attacks, then each living ghoul bites the Haterade with the lowest HP.
# Rounds repeat until one side is gone or 12 rounds pass.
ORDER = ['H_Brannoc', 'H_Gorza', 'H_Wren', 'H_Pell']
ADJ = [(0, -1), (-1, 0), (1, 0), (0, 1)]


def free_adjacent(g, pos):
    for dx, dy in ADJ:
        p = (pos[0] + dx, pos[1] + dy)
        if g.board.check_bounds(p) and not g.board.get_unit(p) and \
                DB.mcost.get_mcost('Regular', DB.terrain.get(g.tilemap.get_terrain(p)).mtype) < 99:
            return p
    return None


def alive(g, team):
    if level_over(g):
        return []
    return [u for u in g.units if u.team == team and u.position and not u.dead and u.get_hp() > 0]


SNAPSHOT = {}


def attack(g, attacker, target):
    spot = free_adjacent(g, target.position)
    if spot is None:
        return
    action.do(action.Teleport(attacker, spot))
    interaction.start_combat(attacker, target.position, attacker.get_weapon(), skip=True)
    # skip=True resolves damage at once. Record HP now: the level-end
    # clean-up after the last kill restores the party's HP.
    SNAPSHOT.clear()
    SNAPSHOT.update({u.nid: max(0, u.get_hp()) for u in g.units if u.nid.startswith(('H_', 'D20_'))})
    settle()


def fight(seed):
    g = game_state.start_level('D20')
    static_random.set_seed(seed)
    for _ in range(12):
        for nid in ORDER:
            u = g.get_unit(nid)
            foes = alive(g, 'enemy')
            if u in alive(g, 'player') and foes:
                attack(g, u, min(foes, key=lambda e: (e.get_hp(), e.nid)))
        for ghoul in sorted(alive(g, 'enemy'), key=lambda e: e.nid):
            heroes = alive(g, 'player')
            if heroes:
                attack(g, ghoul, min(heroes, key=lambda h: (h.get_hp(), h.nid)))
        if not alive(g, 'enemy') or not alive(g, 'player'):
            break
    hp = dict(sorted(SNAPSHOT.items()))
    return hp, [r.as_tuple() for r in d20_combat.LOG], g.state.current()


SEED = 2026
hp1, log1, end1 = fight(SEED)
hp2, log2, end2 = fight(SEED)
print('    final HP:', hp1)
print('    attacks:', len(log1), 'end state:', end1)
check('7. the fight ends with the level won', end1.startswith('title') and
      all(hp1[n] == 0 for n in hp1 if n.startswith('D20_')), end1)
check('7. same seed -> same attack log', log1 == log2, '%d vs %d attacks' % (len(log1), len(log2)))
check('7. same seed -> same final HP', hp1 == hp2)
hp3, log3, _ = fight(SEED + 1)
check('7. another seed -> a different fight', log3 != log1)

# Recorded from seed 2026. A change here means the dice, the rules or the
# map changed: check that the change was meant, then re-record.
GOLDEN_HP = {'D20_Ghoul1': 0, 'D20_Ghoul2': 0, 'D20_Ghoul3': 0, 'D20_Ghoul4': 0,
             'H_Brannoc': 25, 'H_Gorza': 22, 'H_Pell': 3, 'H_Wren': 19}
GOLDEN_ATTACKS = 25
GOLDEN_LOG_SHA = 'c74a049a3fe9f0c1'
log_sha = hashlib.sha256(repr(log1).encode()).hexdigest()[:16]
check('7. final HP matches the recorded golden state', hp1 == GOLDEN_HP, hp1)
check('7. attack count matches the recorded golden state', len(log1) == GOLDEN_ATTACKS, len(log1))
check('7. attack log matches the recorded golden state', log_sha == GOLDEN_LOG_SHA, log_sha)

print('\n' + '=' * 78)
if FAILURES:
    print('%d FAILED:' % len(FAILURES))
    for f in FAILURES:
        print('  -', f)
    sys.exit(1)
print('ALL PASSED')
