"""D&D 3.5e-style d20 combat for Eldoria (prototype).

A level opts in by carrying the level tag ``D20Combat`` (levels.json). Every
other level keeps the stock Fire Emblem hit/avoid math, so this mode is
switchable per level and changes nothing anywhere else.

Rules used (SRD 3.5, "Combat Basics" / "Attack Roll" / "Critical Hits"; the
same text is in dnd-eldoria-story's tools/srd.db):

* Attack roll: 1d20 + attack bonus. It hits when the total is equal to or
  greater than the target's Armor Class (AC).
* A natural 20 always hits and is a threat. A natural 1 always misses.
* A hit whose natural roll is inside the weapon's threat range (for example
  19-20) is a threat. Roll the attack again to confirm. If the confirmation
  roll would hit the same AC, the hit is a critical hit.
* Critical damage: roll the damage that many times (the multiplier, for
  example x3) and add the results together.
* Damage is at least 1 on a hit, even with a penalty.
* There is no counterattack and no speed-based second attack. Each creature
  attacks on its own turn.

A unit takes part in d20 combat when its unit prefab has these fields
(units.json ``fields``):

* ``d20_ac``      Armor Class, for example ``18``
* ``d20_atk``     attack bonus of the main weapon, for example ``7``
* ``d20_dmg``     damage dice, for example ``1d8+2``
* ``d20_crit``    threat range and multiplier, for example ``19-20/x2``
                  (optional; default ``20/x2``)
* ``d20_weapon``  weapon name shown in the roll log (optional)

All dice come from ``static_random``'s combat stream, which the game seeds
from ``_random_seed``. A fixed seed replays the same fight.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import List, Optional, Tuple

from app.utilities import static_random

LEVEL_TAG = 'D20Combat'

_DICE = re.compile(r'^\s*(\d*)d(\d+)\s*([+-]\s*\d+)?\s*$')
_CRIT = re.compile(r'^\s*(\d+)(?:-(\d+))?\s*/\s*x(\d+)\s*$')

# Damage set by the solver for the hit it is resolving. compute_damage()
# returns it while it is set, so the stock on_hit/on_crit item components
# apply the rolled d20 damage with their usual HP change and map animation.
PENDING_DAMAGE: Optional[int] = None

# Every attack resolved since the level started, oldest first.
LOG: List['AttackResult'] = []
# engine time (ms) of the last attack, for the on-map roll display.
LAST_TIME: int = 0


def parse_dice(text: str) -> Tuple[int, int, int]:
    """'1d8+2' -> (1, 8, 2). 'd6' -> (1, 6, 0)."""
    m = _DICE.match(str(text))
    if not m:
        raise ValueError('Bad dice expression: %r' % text)
    count = int(m.group(1)) if m.group(1) else 1
    sides = int(m.group(2))
    mod = int(m.group(3).replace(' ', '')) if m.group(3) else 0
    return count, sides, mod


def parse_crit(text: str) -> Tuple[int, int]:
    """'19-20/x2' -> (19, 2). '20/x3' -> (20, 3)."""
    m = _CRIT.match(str(text))
    if not m:
        raise ValueError('Bad critical expression: %r' % text)
    return int(m.group(1)), int(m.group(3))


@dataclass
class D20Profile:
    ac: int
    atk: int
    dmg: str
    threat: int = 20
    mult: int = 2
    weapon: str = 'Attack'

    @property
    def crit_text(self) -> str:
        rng = '20' if self.threat >= 20 else '%d-20' % self.threat
        return '%s/x%d' % (rng, self.mult)


def get_profile(unit) -> Optional[D20Profile]:
    if unit is None or not hasattr(unit, 'get_field'):
        return None
    ac = unit.get_field('d20_ac')
    atk = unit.get_field('d20_atk')
    dmg = unit.get_field('d20_dmg')
    if ac in (None, '') or atk in (None, '') or dmg in (None, ''):
        return None
    threat, mult = parse_crit(unit.get_field('d20_crit') or '20/x2')
    return D20Profile(int(ac), int(atk), str(dmg), threat, mult,
                      unit.get_field('d20_weapon') or 'Attack')


def level_uses_d20(level_nid: Optional[str]) -> bool:
    if not level_nid:
        return False
    from app.data.database.database import DB
    prefab = DB.levels.get(level_nid)
    return bool(prefab and LEVEL_TAG in (prefab.tags or []))


def active() -> bool:
    from app.engine.game_state import game
    level = getattr(game, 'level', None)
    return bool(level) and level_uses_d20(level.nid)


def pair(attacker, defender) -> Optional[Tuple[D20Profile, D20Profile]]:
    """Both profiles when this attack uses d20 rules, else None."""
    if not defender or not active():
        return None
    a, d = get_profile(attacker), get_profile(defender)
    if a and d:
        return a, d
    return None


def roll(sides: int) -> int:
    return static_random.get_randint(1, sides)


def roll_damage(dice: str, times: int = 1) -> Tuple[List[int], int, int]:
    """Roll `dice` `times` times. Returns (each die, flat bonus total, total)."""
    count, sides, mod = parse_dice(dice)
    faces = [roll(sides) for _ in range(count * times)]
    flat = mod * times
    return faces, flat, max(1, sum(faces) + flat)


@dataclass
class AttackResult:
    attacker: str
    defender: str
    weapon: str
    natural: int
    bonus: int
    ac: int
    hit: bool
    threat: bool = False
    confirm_natural: Optional[int] = None
    crit: bool = False
    mult: int = 1
    dice: str = ''
    faces: List[int] = field(default_factory=list)
    flat: int = 0
    damage: int = 0
    turn: int = 0

    @property
    def total(self) -> int:
        return self.natural + self.bonus

    @property
    def confirm_total(self) -> Optional[int]:
        if self.confirm_natural is None:
            return None
        return self.confirm_natural + self.bonus

    def outcome(self) -> str:
        if self.natural == 1:
            return 'MISS (nat 1)'
        if not self.hit:
            return 'MISS'
        if self.crit:
            return 'CRIT x%d' % self.mult
        if self.natural == 20:
            return 'HIT (nat 20)'
        return 'HIT'

    def roll_line(self) -> str:
        return 'd20 %d%+d = %d vs AC %d  %s' % (
            self.natural, self.bonus, self.total, self.ac, self.outcome())

    def damage_line(self) -> str:
        if not self.hit:
            return ''
        times = ' x%d' % self.mult if self.crit else ''
        return '%s%s: %s = %d dmg' % (self.dice, times,
                                     '+'.join(str(f) for f in self.faces) +
                                     ('%+d' % self.flat if self.flat else ''),
                                     self.damage)

    def as_tuple(self) -> tuple:
        return (self.attacker, self.defender, self.natural, self.total, self.ac,
                self.hit, self.crit, tuple(self.faces), self.damage)


def resolve_attack(attacker, defender, a: D20Profile, d: D20Profile) -> AttackResult:
    """One 3.5e attack roll, threat confirmation and damage roll."""
    natural = roll(20)
    total = natural + a.atk
    if natural == 1:
        hit = False
    elif natural == 20:
        hit = True
    else:
        hit = total >= d.ac
    result = AttackResult(attacker.nid, defender.nid, a.weapon, natural, a.atk, d.ac, hit,
                          dice=a.dmg)
    if hit and natural >= a.threat:
        result.threat = True
        confirm = roll(20)
        result.confirm_natural = confirm
        if confirm != 1 and (confirm == 20 or confirm + a.atk >= d.ac):
            result.crit = True
            result.mult = a.mult
    if hit:
        result.faces, result.flat, result.damage = roll_damage(a.dmg, result.mult)
    return result


def record(result: AttackResult):
    global LAST_TIME
    from app.engine import engine
    from app.engine.game_state import game
    result.turn = getattr(game, 'turncount', 0)
    LOG.append(result)
    LAST_TIME = engine.get_time()


def reset_log():
    global PENDING_DAMAGE, LAST_TIME
    LOG.clear()
    PENDING_DAMAGE = None
    LAST_TIME = 0


# --- Forecast numbers (combat preview and AI). Percent, like the FE window.

def hit_chance(a: D20Profile, d: D20Profile) -> int:
    hits = sum(1 for n in range(1, 21)
               if n == 20 or (n != 1 and n + a.atk >= d.ac))
    return hits * 5


def crit_chance(a: D20Profile, d: D20Profile) -> int:
    """Chance an attack becomes a confirmed critical hit, in percent."""
    threats = sum(1 for n in range(a.threat, 21)
                  if n == 20 or (n != 1 and n + a.atk >= d.ac))
    return int(round(threats * hit_chance(a, d) / 20.0))


def average_damage(a: D20Profile) -> int:
    count, sides, mod = parse_dice(a.dmg)
    return max(1, int(count * (sides + 1) / 2.0 + mod))
