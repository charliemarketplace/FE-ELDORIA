/**
 * The Sanctioned Depths: the five guild trial floors under the Guild Hall (story maps storm_cavern, fungal_mire,
 * frozen_hall, ember_rift and sandstorm_crypt; field battles of the same ids in src/rpg/trials.ts). Decision D-325.
 *
 * Each floor is a GridMap built from the terrain the game already draws (src/rules/terrain.ts LEGEND), so it needs no
 * new tile art. The story maps describe more terrain than these maps have (lightning spires, ice, quicksand). Those
 * features are data only in this build: docs/story.md lists them. What each letter stands for here:
 *   , cave or crypt floor   s shallow water, rain pools or mud (cost 2)   ~ the flooded channel (no crossing)
 *   B the cavern bridge     r toppled pillars and rocks (cost 2)          T glowing mushrooms (20% concealment, burns)
 *   = rotted walkways       x snowdrifts and broken ice (cost 2)          h ash and cooled cinder (open ground)
 *   a sand                  S a sarcophagus (high ground, cost 2)         _ the commander's dais (high ground)
 *   # rock or wall          + a crypt gate (closed door)                  / the floor exit
 *
 * The party comes in on one side of each floor. A hero who stands on the floor exit ends the trial (TrialBattle in
 * src/rpg/trials.ts). Monster stat blocks are SRD 3.5 (d20srd.org), cut to what the battle rules run, like
 * src/data/bestiary.ts.
 */
import { parseCrit, parseDice } from '../rules/dice';
import { GridMap, type Pos } from '../rules/grid';
import type { Attack } from '../rules/units';
import type { MonsterBase } from './bestiary';

const atk = (name: string, bonus: number, dice: string, dmgMod: number, dmgType: string): Attack => ({
  name, bonus, dice: parseDice(dice), dmgMod, crit: parseCrit('x2'), mode: 'melee', dmgType,
});

// ---- Monsters ----

/**
 * The storm elemental: the SRD Medium air elemental (monsters/elemental.htm), CR 3. Medium elemental (air),
 * 4 Hit Dice (26 hit points). Str 12, Dex 21, Con 14. AC 17 (+5 Dex, +2 natural), touch 15, flat-footed 12. Init +9.
 * Fort +3, Ref +9, Will +1. Slam +8 (1d6+1). It flies 100 feet. Air mastery and the whirlwind are left out.
 * An elemental is immune to critical hits and sneak attacks (src/rules/units.ts immuneToCrits).
 * The d20srd page would not load when this was written, so these numbers are from the SRD as known: check them there.
 */
export const STORM_ELEMENTAL: MonsterBase = {
  side: 'monsters', type: 'elemental', race: 'Storm Elemental', label: 'Storm Elemental, CR 3', alignment: 'N',
  hp: 26, ac: 17, touchAc: 15, flatFootedAc: 12, dexMod: 5, strMod: 1, init: 9, speedFt: 100,
  fort: 3, ref: 9, will: 1, feats: ['Dodge', 'Flyby Attack', 'Improved Initiative', 'Weapon Finesse'], bab: 3,
  attacks: [atk('Slam', 8, '1d6', 1, 'bludgeoning')],
};

/**
 * SRD Dire Rat (monsters/direRat.htm), CR 1/3. Small animal, 1 Hit Die (5 hit points). AC 15 (+1 size, +3 Dex,
 * +1 natural), touch 14, flat-footed 12. Init +3. Fort +3, Ref +5, Will +3. Bite +4 (1d4). Filth fever is left out:
 * it takes a day to show. These stand in for the diary's storm rat swarm: the rules have no swarms.
 * The d20srd page would not load when this was written, so these numbers are from the SRD as known: check them there.
 */
export const DIRE_RAT: MonsterBase = {
  side: 'monsters', type: 'animal', race: 'Dire Rat', label: 'Dire Rat, CR 1/3', alignment: 'N', size: 'small',
  hp: 5, ac: 15, touchAc: 14, flatFootedAc: 12, dexMod: 3, strMod: 0, init: 3, speedFt: 40,
  fort: 3, ref: 5, will: 3, feats: ['Alertness', 'Weapon Finesse'], bab: 0,
  attacks: [atk('Bite', 4, '1d4', 0, 'piercing')],
};

/**
 * SRD Giant Crocodile (monsters/crocodileGiant.htm), CR 4. Huge animal, 7 Hit Dice (59 hit points). Str 27, Dex 12,
 * Con 19. AC 16 (-2 size, +1 Dex, +7 natural), touch 9, flat-footed 15. Init +1. Fort +9, Ref +6, Will +3.
 * Bite +11 (2d8+12). Improved grab and the tail slap are left out. Huge and long, as the SRD has it: a 15 ft. space
 * (3 x 3 squares) and 10 ft. reach (D-332, D-335: the owner chose Huge crocodiles on 2026-12-19).
 * The campaign's stinking cloud is left out too. Trial floor 2 softens it on Normal and Story (src/rpg/trials.ts).
 */
export const GIANT_CROCODILE: MonsterBase = {
  side: 'monsters', type: 'animal', race: 'Giant Crocodile', label: 'Giant Crocodile, CR 4', alignment: 'N', size: 'huge', reachFt: 10,
  hp: 59, ac: 16, touchAc: 9, flatFootedAc: 15, dexMod: 1, strMod: 8, init: 1, speedFt: 20,
  fort: 9, ref: 6, will: 3, feats: ['Alertness', 'Endurance', 'Skill Focus (Hide)'], bab: 5,
  attacks: [atk('Bite', 11, '2d8', 12, 'bludgeoning and piercing')],
};

/**
 * SRD Ice Mephit (monsters/mephit.htm), CR 3. Small outsider (air, cold), 3 Hit Dice (13 hit points). AC 18 (+1 size,
 * +3 Dex, +4 natural), touch 14, flat-footed 15. Init +7. Fort +3, Ref +6, Will +3. Two claws +4 (1d3 plus 1d4 cold).
 * The rules give an attack one damage roll, so the cold is folded in as +2, its average rounded down.
 * Damage reduction 5/magic: the party carries no magic weapons yet, so it counts as 5 against every weapon. Fire gets
 * through and does half again (vulnerable to fire). The breath of ice shards and fast healing 2 are left out.
 */
export const ICE_MEPHIT: MonsterBase = {
  side: 'monsters', type: 'outsider', race: 'Ice Mephit', label: 'Ice Mephit, CR 3', alignment: 'N', size: 'small',
  hp: 13, ac: 18, touchAc: 14, flatFootedAc: 15, dexMod: 3, strMod: 0, init: 7, speedFt: 50,
  fort: 3, ref: 6, will: 3, feats: ['Dodge', 'Improved Initiative'], bab: 3,
  damageReduction: 5, vulnerableToFire: true,
  attacks: [atk('Claw', 4, '1d3', 2, 'slashing')],
  fullAttack: [atk('Claw', 4, '1d3', 2, 'slashing'), atk('Claw', 4, '1d3', 2, 'slashing')],
};

/**
 * SRD Thoqqua (monsters/thoqqua.htm), CR 2. Medium elemental (earth, fire), 3 Hit Dice (16 hit points). Str 15,
 * Dex 13, Con 13. AC 18 (+1 Dex, +7 natural), touch 11, flat-footed 17. Init +1. Fort +4, Ref +2, Will +2.
 * Slam +4 (1d6+3 plus 2d6 fire). The fire is folded in as +7, its average. Burn (catch fire, Reflex DC 12), the
 * heat of its touch and its burrowing are left out. Immune to critical hits as an elemental.
 */
export const THOQQUA: MonsterBase = {
  side: 'monsters', type: 'elemental', race: 'Thoqqua', label: 'Thoqqua, CR 2', alignment: 'N',
  hp: 16, ac: 18, touchAc: 11, flatFootedAc: 17, dexMod: 1, strMod: 2, init: 1, speedFt: 30,
  fort: 4, ref: 2, will: 2, feats: ['Alertness', 'Track'], bab: 2,
  attacks: [atk('Slam', 4, '1d6', 10, 'bludgeoning')],
};

// ---- Floor 1: the Storm Cavern ----

/**
 * A flooded channel splits the cavern north to south. The bridge in the middle and the stepping stones in the south
 * cross it. Rain pools and toppled pillars slow the way. The party comes in on the west side; the exit is the door
 * in the east wall.
 */
export const STORM_CAVERN = new GridMap('Storm Cavern', [
  '####################',
  '#,,,,r,,,~~,,,,,,,,#',
  '#,,s,,,,,~~,,,r,,,,#',
  '#,ss,,r,,~~,,,,,s,,#',
  '#,,,,,,,,~~,,,,,ss,#',
  '#,,r,,,,,BB,,,r,,,,#',
  '#,,,,,,,,BB,,,,,,,,#',
  '#,,,,,s,,~~,,,,,,,,/',
  '#,,,r,ss,~~,,r,,,,,#',
  '#,,,,,,,,~~,,,,,s,,#',
  '#,,,,,,,,ss,,,,,,r,#',
  '#,r,,,,,,~~,,,r,,,,#',
  '#,,,,,,,,~~,,,,,,,,#',
  '####################',
]);
export const STORM_HERO_SQUARES: Pos[] = [
  { x: 2, y: 6 }, { x: 2, y: 7 }, { x: 1, y: 5 }, { x: 1, y: 8 }, { x: 3, y: 6 }, { x: 1, y: 6 }, { x: 1, y: 7 },
];
export const STORM_EXIT: Pos[] = [{ x: 19, y: 7 }];

// ---- Floor 2: the Fungal Mire ----

/**
 * Mud flats with two deep pits, glowing mushrooms and a rotted walkway. The first crocodile waits in the east pit.
 * The second lies still in the west pit, near the way in. The party comes in from the south; the exit is the door
 * in the north-east corner.
 */
export const FUNGAL_MIRE = new GridMap('Fungal Mire', [
  '######################',
  '#TT,,ssss,,,,TT,,,,,,/',
  '#T,,sssss,,,,T,,,ss,,#',
  '#,,,,sss,,=====,ssss,#',
  '#,,T,,,,,,=,,,,,ssss,#',
  '#,,,,,,TT,=,,T,,,ss,,#',
  '#,ss,,,,T,=,,,,,,,,,T#',
  '#ssss,,,,,=,,,sss,,TT#',
  '#ssss,,,,,====ssss,,,#',
  '#,ss,,T,,,,,,sssss,,,#',
  '#,,,,TT,,,,,,,sss,,T,#',
  '#,,,,,,,,ss,,,,,,,TT,#',
  '#,,T,,,,ssss,,T,,,,,,#',
  '#,,,,,,,,ss,,,TT,,,,,#',
  '#,,,,,T,,,,,,,,,,ss,,#',
  '######################',
]);
export const MIRE_HERO_SQUARES: Pos[] = [
  { x: 11, y: 14 }, { x: 12, y: 14 }, { x: 10, y: 14 }, { x: 13, y: 14 }, { x: 11, y: 13 }, { x: 9, y: 14 }, { x: 12, y: 13 },
];
export const MIRE_CROC_1: Pos = { x: 15, y: 8 };
export const MIRE_CROC_2: Pos = { x: 2, y: 7 };
export const MIRE_EXIT: Pos[] = [{ x: 21, y: 1 }];

// ---- Floor 3: the Frozen Hall ----

/**
 * An ice-covered hall with broken columns and drifts. The mephits hold the middle of the hall and wait for the party
 * to come close (the standoff of the diary). The party comes in from the south; the exit is the door in the north wall.
 */
export const FROZEN_HALL = new GridMap('Frozen Hall', [
  '#########/##########',
  '#,,,,x,,,,,,,x,,,,,#',
  '#,#,,,,,,,,,,,,,#,,#',
  '#,,,,,xx,,,,xx,,,,,#',
  '#,,x,,,,,,,,,,,,x,,#',
  '#,,,,,,#,,,,#,,,,,,#',
  '#,xx,,,,,,,,,,,,xx,#',
  '#,,,,,,,,,,,,,,,,,,#',
  '#,,,#,,,,xx,,,,#,,,#',
  '#,,,,,,,,,,,,,,,,,,#',
  '#,x,,,,r,,,,,r,,,x,#',
  '#,,,,,,,,,,,,,,,,,,#',
  '#,,#,,,,,,,,,,,,#,,#',
  '#,,,,,,xx,,,,xx,,,,#',
  '#,,,,,,,,,,,,,,,,,,#',
  '####################',
]);
export const FROZEN_HERO_SQUARES: Pos[] = [
  { x: 9, y: 14 }, { x: 10, y: 14 }, { x: 8, y: 14 }, { x: 11, y: 14 }, { x: 9, y: 13 }, { x: 10, y: 13 }, { x: 7, y: 14 },
];
/** Where the mephits hover, best first: a ring across the middle of the hall. */
export const FROZEN_MEPHIT_SQUARES: Pos[] = [
  { x: 9, y: 6 }, { x: 6, y: 7 }, { x: 13, y: 7 }, { x: 10, y: 4 }, { x: 4, y: 5 }, { x: 15, y: 5 }, { x: 8, y: 2 }, { x: 12, y: 2 },
];
export const FROZEN_EXIT: Pos[] = [{ x: 9, y: 0 }];

// ---- Floor 4: the Ember Rift ----

/**
 * A cavern of ash split by a rift of black rock. The rift opens in one place, in the middle. Thoqquas roll through
 * the cinders on the far side. The party comes in on the west side; the exit is the door in the east wall.
 * New in this build: the diary has no fourth floor (story/maps/ember-rift.yaml).
 */
export const EMBER_RIFT = new GridMap('Ember Rift', [
  '####################',
  '#hhhrhhh##hhhhhhhhh#',
  '#hhhhhhh##hhhrhhhhh#',
  '#hrhhhhhh#hhhhhhrhh#',
  '#hhhhhhhh##hhhhhhhh#',
  '#hhhhrhhhh#hhhhhhhh#',
  '#hhhhhhhhhhhhhrhhhh/',
  '#hhhhhhhhhhhhhhhhhh#',
  '#hhhrhhhh#hhhhrhhhh#',
  '#hhhhhhh##hhhhhhhhh#',
  '#hrhhhhh#hhhhhhhhrh#',
  '#hhhhhhh##hhhrhhhhh#',
  '#hhhhhhhh#hhhhhhhhh#',
  '####################',
]);
export const EMBER_HERO_SQUARES: Pos[] = [
  { x: 2, y: 6 }, { x: 2, y: 7 }, { x: 1, y: 5 }, { x: 1, y: 8 }, { x: 3, y: 6 }, { x: 1, y: 6 }, { x: 1, y: 7 },
];
export const EMBER_THOQQUA_SQUARES: Pos[] = [
  { x: 12, y: 6 }, { x: 13, y: 3 }, { x: 14, y: 9 }, { x: 16, y: 5 }, { x: 11, y: 11 }, { x: 16, y: 2 },
];
export const EMBER_EXIT: Pos[] = [{ x: 19, y: 6 }];

// ---- Floor 5: the Sandstorm Crypt ----

/**
 * Three levels of crypt under a broken ceiling. The party comes in to the sand hall in the south. Three gates in its
 * north wall: Gate A (west) and Gate C (east) lead to side rooms with doors to the north chamber. Gate B (middle)
 * opens on the ghoul battalion's hall, a dead end. In the north chamber the mummy commander stands on its dais, and
 * the True Exit is the door in the north wall, between two sarcophagi.
 */
export const SANDSTORM_CRYPT = new GridMap('Sandstorm Crypt', [
  '######/#################',
  '#aaaaS,S,,,,,,,,,,aaaaa#',
  '#aaaaa,,,,,,,,,,,,aaaaa#',
  '#aa,,,,,,,,_,,,,,,,,Saa#',
  '#aa,,,,,,,___,,,,,,,,aa#',
  '##/##################/##',
  '#,,,,#,,,,,,,,,,,,#,,,,#',
  '#,,,,#,aaaaaaaaaa,#,,,,#',
  '#,,,,#,aaaaaaaaaa,#,,,,#',
  '#,,,,#,aaaaaaaaaa,#,,,,#',
  '#,,,,#,,,,,,,,,,,,#,,,,#',
  '###/#######/########/###',
  '#aaaaaaaaaaaaaaaaaaaaaa#',
  '#aaraaaaaaaaaaaaaaaraaa#',
  '#aaaaaaaarraaaaaaaaaaaa#',
  '#aaraaaaaaaaaaaaaraaaaa#',
  '#aaaaaaaaaaaaaaaaaaaaaa#',
  '########################',
]);
export const SANDSTORM_HERO_SQUARES: Pos[] = [
  { x: 11, y: 15 }, { x: 12, y: 15 }, { x: 10, y: 15 }, { x: 13, y: 15 }, { x: 11, y: 16 }, { x: 9, y: 15 }, { x: 12, y: 16 },
];
export const SANDSTORM_COMMANDER: Pos = { x: 11, y: 3 };
/** The sleeping mummies, in their sarcophagi beside the True Exit. */
export const SANDSTORM_SARCOPHAGI: Pos[] = [{ x: 5, y: 1 }, { x: 7, y: 1 }];
/** The ghoul battalion, in the hall behind Gate B. */
export const SANDSTORM_GHOUL_SQUARES: Pos[] = [
  { x: 11, y: 8 }, { x: 9, y: 7 }, { x: 13, y: 7 }, { x: 8, y: 9 }, { x: 14, y: 9 }, { x: 10, y: 9 }, { x: 12, y: 9 }, { x: 16, y: 8 }, { x: 7, y: 8 },
];
export const SANDSTORM_EXIT: Pos[] = [{ x: 6, y: 0 }];
/** Squares just inside Gate B: a hero who steps here took the wrong gate. */
export const SANDSTORM_WRONG_GATE: Pos[] = [{ x: 10, y: 10 }, { x: 11, y: 10 }, { x: 12, y: 10 }];
/** Squares around the sarcophagi: a hero here wakes the mummies inside (they guard within 4 squares). */
export const SANDSTORM_SARCOPHAGUS_ZONE: Pos[] = [
  { x: 4, y: 2 }, { x: 5, y: 2 }, { x: 6, y: 2 }, { x: 7, y: 2 }, { x: 8, y: 2 }, { x: 6, y: 1 }, { x: 8, y: 1 },
];

/** The five floors, in order, for the map test (src/data/maps.ts MAPS). */
export const DEPTHS_MAPS: GridMap[] = [STORM_CAVERN, FUNGAL_MIRE, FROZEN_HALL, EMBER_RIFT, SANDSTORM_CRYPT];
