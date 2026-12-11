#!/usr/bin/env python3
"""Write the d20 prototype content into lion_throne.ltproj/game_data.

Adds (or replaces) one debug level, D20 "Cindervault Crypt (d20 test)",
four of the Haterades as player units, four ghouls, their weapons, the
Haterades party and the level's win/lose events. Re-running it gives the
same files: every entry is keyed by nid and replaced in place.

Sources for the numbers:
* The Haterades: dnd-eldoria-story, branch claude/keen-davinci-ty3lim,
  roll20/npcs/haterades-l3.md (level 3, built and rules-checked against
  tools/srd.db by roll20/npcs/build.py).
* Ghoul: dnd-eldoria-story npcs/enemies/ghoul.md (SRD ghoul, CR 1).

FE stat columns hold the D&D numbers so the stock unit window reads
sensibly: HP = hit points, STR = Str, MAG = Int, SKL = Dex, SPD = Dex,
LCK = Cha, DEF = Armor Class, RES = Wis, MOV = speed / 5 ft. The d20 rules
read only the d20_* fields (see app/engine/d20_combat.py).

Run:
  python3 tools/d20_prototype_data.py
"""
import json
import os

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                    'lion_throne.ltproj', 'game_data')

LEVEL_NID = 'D20'
PARTY_NID = 'Haterades'

WEAPON_TYPES = ['Sword', 'Lance', 'Axe', 'Bow', 'Light', 'Anima', 'Dark', 'Default']

# nid, name, class (for the map sprite), weapon item, desc,
# (Str, Dex, Con, Int, Wis, Cha), hp, ac, speed_ft, atk, dmg, crit, weapon name
HATERADES = [
    ('H_Brannoc', 'Brannoc', 'Mercenary', 'H_Longsword',
     'Human Fighter 3. Shield wall. Holds the line next to the casters.',
     (15, 13, 14, 10, 12, 8), 25, 18, 20, 7, '1d8+2', '19-20/x2', 'Longsword'),
    ('H_Gorza', 'Gorza', 'Fighter', 'H_Greataxe',
     'Half-Orc Fighter 3. Two-handed bruiser. Charges the weakest target.',
     (17, 13, 14, 6, 12, 8), 22, 16, 20, 8, '1d12+4', '20/x3', 'Greataxe'),
    ('H_Wren', 'Wren', 'Archer', 'H_Longbow',
     'Human Ranger 3. Archer. Fires from cover.',
     (13, 15, 14, 10, 12, 8), 19, 15, 30, 7, '1d8', '20/x3', 'Longbow'),
    ('H_Pell', 'Pell', 'Thief', 'H_ShortSword',
     'Halfling Rogue 3. Flanker. Tumbles past the line.',
     (8, 17, 14, 13, 12, 8), 16, 16, 20, 7, '1d4-1', '19-20/x2', 'Short Sword'),
]

GHOUL = ('Ghoul', 'Ghoul', 'D20_Bite',
         'Ghoul (SRD, CR 1). Undead. Bursts from the crypt floor.',
         (13, 15, 10, 13, 14, 12), 13, 14, 30, 2, '1d6+1', '20/x2', 'Bite')
GHOUL_COUNT = 4

# Map: the Cindervault tilemap (original Eldoria art). Haterades start in
# the north hall, ghouls in the south near the sealed doors.
PLAYER_START = {'H_Brannoc': (10, 2), 'H_Gorza': (11, 2), 'H_Wren': (9, 1), 'H_Pell': (12, 1)}
GHOUL_START = [(7, 10), (14, 10), (10, 11), (11, 11)]

ITEMS = [
    # nid, name, weapon type, icon, min range, max range
    ('H_Longsword', 'Longsword', 'Sword', 'Sword', 1, 1),
    ('H_Greataxe', 'Greataxe', 'Axe', 'Axe', 1, 1),
    ('H_Longbow', 'Longbow', 'Bow', 'Bow', 1, 6),
    ('H_ShortSword', 'Short Sword', 'Sword', 'Sword', 1, 1),
    ('D20_Bite', 'Bite', 'Axe', 'Axe', 1, 1),
]


def load(name):
    with open(os.path.join(ROOT, name)) as f:
        return json.load(f)


def save(name, data):
    with open(os.path.join(ROOT, name), 'w') as f:
        json.dump(data, f, indent=4)


def upsert(lst, entry, key='nid'):
    for i, old in enumerate(lst):
        if old.get(key) == entry[key]:
            lst[i] = entry
            return
    lst.append(entry)


def item_entry(nid, name, wtype, icon, rmin, rmax):
    return {
        'nid': nid, 'name': name,
        'desc': 'd20 prototype weapon. Damage comes from the wielder\'s d20 dice.',
        'icon_nid': icon, 'icon_index': [0, 0],
        'components': [
            ['weapon', None], ['target_enemy', None],
            ['damage', 0], ['hit', 0],
            ['weapon_type', wtype], ['weight', 0], ['value', 0],
            ['min_range', rmin], ['max_range', rmax],
        ],
    }


def unit_entry(nid, name, klass, item, desc, scores, hp, ac, speed, atk, dmg, crit, weapon):
    s, d, c, i, w, ch = scores
    wtype = next(it[2] for it in ITEMS if it[0] == item)
    return {
        'nid': nid, 'name': name, 'desc': desc, 'variant': '', 'level': 3,
        'klass': klass, 'tags': [],
        'bases': {'HP': hp, 'STR': s, 'MAG': i, 'SKL': d, 'SPD': d, 'LCK': ch,
                  'DEF': ac, 'RES': w, 'CON': 6, 'MOV': speed // 5},
        'growths': {k: 0 for k in ['HP', 'STR', 'MAG', 'SKL', 'SPD', 'LCK', 'DEF', 'RES', 'CON', 'MOV']},
        # Raise the class caps so the D&D numbers show uncapped.
        'stat_cap_modifiers': {k: 30 for k in ['HP', 'STR', 'MAG', 'SKL', 'SPD', 'LCK', 'DEF', 'RES', 'CON', 'MOV']},
        'starting_items': [[item, False]],
        'learned_skills': [],
        'unit_notes': [],
        'wexp_gain': {t: [t == wtype, 1 if t == wtype else 0, None] for t in WEAPON_TYPES},
        'alternate_classes': [],
        'portrait_nid': None,
        'affinity': None,
        'fields': [['d20_ac', str(ac)], ['d20_atk', str(atk)], ['d20_dmg', dmg],
                   ['d20_crit', crit], ['d20_weapon', weapon]],
    }


def level_unit(nid, team, pos, ai):
    return {'nid': nid, 'team': team, 'ai': ai, 'roam_ai': None, 'ai_group': None,
            'starting_position': list(pos), 'starting_traveler': None, 'generic': False}


def event(name, trigger, condition, source):
    return {'name': name, 'trigger': trigger, 'level_nid': LEVEL_NID, 'condition': condition,
            'commands': [], 'only_once': False, 'priority': 20, '_source': source,
            'nid': '%s %s' % (LEVEL_NID, name)}


def main():
    items = load('items.json')
    for it in ITEMS:
        upsert(items, item_entry(*it))
    save('items.json', items)

    units = load('units.json')
    ghoul_nids = []
    for h in HATERADES:
        upsert(units, unit_entry(*h))
    for n in range(1, GHOUL_COUNT + 1):
        nid = 'D20_Ghoul%d' % n
        ghoul_nids.append(nid)
        g = GHOUL
        upsert(units, unit_entry(nid, g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7], g[8], g[9], g[10], g[11]))
    save('units.json', units)

    parties = load('parties.json')
    upsert(parties, {'nid': PARTY_NID, 'name': 'The Haterades', 'leader': 'H_Brannoc'})
    save('parties.json', parties)

    levels = load('levels.json')
    template = next(l for l in levels if l['nid'] == 'S5')
    level = {
        'nid': LEVEL_NID, 'name': 'Cindervault Crypt (d20 test)',
        'tilemap': 'Cindervault', 'bg_tilemap': None, 'party': PARTY_NID,
        'music': {k: None for k in template['music']},
        'objective': {'simple': 'Defeat the ghouls',
                      'win': 'Defeat every ghoul',
                      'loss': 'All four Haterades fall'},
        'roam': False, 'roam_unit': None, 'go_to_overworld': False,
        'should_record': False, 'tags': ['D20Combat'],
        'units': [level_unit(nid, 'player', PLAYER_START[nid], 'None') for nid, *_ in HATERADES] +
                 [level_unit(nid, 'enemy', pos, 'Attack') for nid, pos in zip(ghoul_nids, GHOUL_START)],
        'regions': [], 'unit_groups': [], 'ai_groups': [],
    }
    upsert(levels, level)
    save('levels.json', levels)

    events = load('events.json')
    upsert(events, event('WinGame', 'combat_end', 'len(game.get_enemy_units()) == 0',
                         ['transition;Close', 'win_game']))
    upsert(events, event('LoseGame', 'unit_death',
                         "len([u for u in game.get_player_units() if u.get_hp() > 0]) == 0",
                         ['lose_game']))
    save('events.json', events)
    print('Wrote level %s: %d Haterades, %d ghouls, %d weapons.' %
          (LEVEL_NID, len(HATERADES), GHOUL_COUNT, len(ITEMS)))


if __name__ == '__main__':
    main()
