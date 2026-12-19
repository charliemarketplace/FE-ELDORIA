/**
 * More SRD 3.5 creatures for the Tutorial Arena, CR 1/4 to 4 (decision D-290). Stat blocks from d20srd.org
 * monsters pages, cut to what the battle rules run:
 * - Size (D-332): each creature has its SRD size, space and reach. Small and Medium take one square; the Large dire
 *   wolf, ogre and owlbear take 2 x 2. The ogre is tall (reach 10 ft.); the dire wolf and owlbear are long (5 ft.).
 *   Size is already in AC and attack bonuses, as the SRD prints them.
 * - Trip (wolves, worg, dire wolf) and improved grab (owlbear) are left out: the battle has no trip or grapple.
 * - Light sensitivity, darkvision and scent are left out: the arena is lit and open.
 * The weapon a warrior carries has its SRD damage type, so DR x/type works (skeleton DR 5/bludgeoning).
 * Each creature has its SRD alignment, for smite evil, and undead have their Hit Dice, for turn undead (D-299).
 */
import { parseCrit, parseDice } from '../rules/dice';
import type { Attack, UnitDef } from '../rules/units';

export type MonsterBase = Omit<UnitDef, 'id' | 'name' | 'short'>;

const atk = (name: string, bonus: number, dice: string, dmgMod: number, crit: string, dmgType: string, extra: Partial<Attack> = {}): Attack => ({
  name, bonus, dice: parseDice(dice), dmgMod, crit: parseCrit(crit), mode: 'melee', dmgType, ...extra,
});
const thrown = (name: string, bonus: number, dice: string, dmgMod: number, range: number, dmgType = 'piercing'): Attack =>
  atk(name, bonus, dice, dmgMod, 'x2', dmgType, { mode: 'thrown', rangeIncrement: range });
const shot = (name: string, bonus: number, dice: string, dmgMod: number, crit: string, range: number, dmgType: string): Attack =>
  atk(name, bonus, dice, dmgMod, crit, dmgType, { mode: 'projectile', rangeIncrement: range });

/** SRD Kobold, 1st-level warrior (monsters/kobold.htm). Small humanoid, CR 1/4. */
export const KOBOLD: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Kobold', label: 'Kobold, CR 1/4', alignment: 'LE', size: 'small',
  hp: 4, ac: 15, touchAc: 12, flatFootedAc: 14, dexMod: 1, strMod: -1, init: 1, speedFt: 30,
  fort: 2, ref: 1, will: -1, feats: ['Alertness'], bab: 1,
  attacks: [atk('Spear', 1, '1d6', -1, 'x3', 'piercing', { twoHanded: true }), shot('Sling', 3, '1d3', -1, 'x2', 50, 'bludgeoning')],
};

/** SRD Goblin, 1st-level warrior (monsters/goblin.htm). Small humanoid, CR 1/3. */
export const GOBLIN: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Goblin', label: 'Goblin, CR 1/3', alignment: 'NE', size: 'small',
  hp: 5, ac: 15, touchAc: 12, flatFootedAc: 14, dexMod: 1, strMod: 0, init: 1, speedFt: 30,
  fort: 3, ref: 1, will: -1, feats: ['Alertness'], bab: 1,
  attacks: [atk('Morningstar', 2, '1d6', 0, 'x2', 'bludgeoning and piercing'), thrown('Javelin', 3, '1d4', 0, 30)],
};

/**
 * SRD Human Warrior Skeleton (monsters/skeleton.htm). Undead, CR 1/3. DR 5/bludgeoning: a mace, club, sling or
 * morningstar hits it in full.
 */
export const SKELETON: MonsterBase = {
  side: 'monsters', type: 'undead', race: 'Skeleton', label: 'Skeleton, CR 1/3', alignment: 'NE', hd: 1,
  hp: 6, ac: 15, touchAc: 11, flatFootedAc: 14, dexMod: 1, strMod: 1, init: 5, speedFt: 30,
  fort: 0, ref: 1, will: 2, feats: ['Improved Initiative'], bab: 0,
  damageReduction: 5, drBypass: 'bludgeoning',
  attacks: [atk('Scimitar', 1, '1d6', 1, '18-20/x2', 'slashing'), atk('Claw', 1, '1d4', 1, 'x2', 'slashing')],
  fullAttack: [atk('Scimitar', 1, '1d6', 1, '18-20/x2', 'slashing'), atk('Claw', -1, '1d4', 0, 'x2', 'slashing')],
};

/** SRD Hobgoblin, 1st-level warrior (monsters/hobgoblin.htm). Humanoid, CR 1/2. */
export const HOBGOBLIN: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Hobgoblin', label: 'Hobgoblin, CR 1/2', alignment: 'LE',
  hp: 6, ac: 15, touchAc: 11, flatFootedAc: 14, dexMod: 1, strMod: 1, init: 1, speedFt: 30,
  fort: 4, ref: 1, will: -1, feats: ['Alertness'], bab: 1,
  attacks: [atk('Longsword', 2, '1d8', 1, '19-20/x2', 'slashing'), thrown('Javelin', 2, '1d6', 1, 30)],
};

/** SRD Orc, 1st-level warrior (monsters/orc.htm). Humanoid, CR 1/2. Few hit points, a hard-hitting falchion. */
export const ORC: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Orc', label: 'Orc, CR 1/2', alignment: 'CE',
  hp: 5, ac: 13, touchAc: 10, flatFootedAc: 13, dexMod: 0, strMod: 3, init: 0, speedFt: 30,
  fort: 3, ref: 0, will: -2, feats: ['Alertness'], bab: 1,
  attacks: [atk('Falchion', 4, '2d4', 4, '18-20/x2', 'slashing', { twoHanded: true }), thrown('Javelin', 1, '1d6', 3, 30)],
};

/** SRD Wolf (monsters/wolf.htm). Animal, CR 1. Fast. */
export const WOLF: MonsterBase = {
  side: 'monsters', type: 'animal', race: 'Wolf', label: 'Wolf, CR 1', alignment: 'N',
  hp: 13, ac: 14, touchAc: 12, flatFootedAc: 12, dexMod: 2, strMod: 1, init: 2, speedFt: 50,
  fort: 5, ref: 5, will: 1, feats: ['Track', 'Weapon Focus (bite)'], bab: 1,
  attacks: [atk('Bite', 3, '1d6', 1, 'x2', 'piercing')],
};

/** SRD Gnoll (monsters/gnoll.htm). Humanoid, CR 1. Battleaxe and shortbow. */
export const GNOLL: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Gnoll', label: 'Gnoll, CR 1', alignment: 'CE',
  hp: 11, ac: 15, touchAc: 10, flatFootedAc: 15, dexMod: 0, strMod: 2, init: 0, speedFt: 30,
  fort: 4, ref: 0, will: 0, feats: ['Power Attack'], bab: 1,
  attacks: [atk('Battleaxe', 3, '1d8', 2, 'x3', 'slashing'), shot('Shortbow', 1, '1d6', 0, 'x3', 60, 'piercing')],
};

/** SRD Bugbear (monsters/bugbear.htm). Humanoid, CR 2. */
export const BUGBEAR: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Bugbear', label: 'Bugbear, CR 2', alignment: 'CE',
  hp: 16, ac: 17, touchAc: 11, flatFootedAc: 16, dexMod: 1, strMod: 2, init: 1, speedFt: 30,
  fort: 2, ref: 4, will: 1, feats: ['Alertness', 'Weapon Focus (morningstar)'], bab: 2,
  attacks: [atk('Morningstar', 5, '1d8', 2, 'x2', 'bludgeoning and piercing'), thrown('Javelin', 3, '1d6', 2, 30)],
};

/** SRD Worg (monsters/worg.htm). Magical beast, CR 2. A big clever wolf. */
export const WORG: MonsterBase = {
  side: 'monsters', type: 'magicalBeast', race: 'Worg', label: 'Worg, CR 2', alignment: 'NE',
  hp: 30, ac: 14, touchAc: 12, flatFootedAc: 12, dexMod: 2, strMod: 3, init: 2, speedFt: 50,
  fort: 6, ref: 6, will: 3, feats: ['Alertness', 'Track'], bab: 4,
  attacks: [atk('Bite', 7, '1d6', 4, 'x2', 'piercing')],
};

/** SRD Black Bear (monsters/bearBlack.htm). Animal, CR 2. Two claws and a bite when it stands still. */
export const BLACK_BEAR: MonsterBase = {
  side: 'monsters', type: 'animal', race: 'Black Bear', label: 'Black Bear, CR 2', alignment: 'N',
  hp: 19, ac: 13, touchAc: 11, flatFootedAc: 12, dexMod: 1, strMod: 4, init: 1, speedFt: 40,
  fort: 5, ref: 4, will: 2, feats: ['Endurance', 'Run'], bab: 2,
  attacks: [atk('Claw', 6, '1d4', 4, 'x2', 'slashing')],
  fullAttack: [atk('Claw', 6, '1d4', 4, 'x2', 'slashing'), atk('Claw', 6, '1d4', 4, 'x2', 'slashing'), atk('Bite', 1, '1d6', 2, 'x2', 'piercing')],
};

/** SRD Dire Wolf (monsters/direWolf.htm). Large animal, CR 3. One huge bite. Space 10 ft., reach 5 ft. */
export const DIRE_WOLF: MonsterBase = {
  side: 'monsters', type: 'animal', race: 'Dire Wolf', label: 'Dire Wolf, CR 3', alignment: 'N', size: 'large', reachFt: 5,
  hp: 45, ac: 14, touchAc: 11, flatFootedAc: 12, dexMod: 2, strMod: 7, init: 2, speedFt: 50,
  fort: 8, ref: 7, will: 6, feats: ['Alertness', 'Run', 'Track', 'Weapon Focus (bite)'], bab: 4,
  attacks: [atk('Bite', 11, '1d8', 10, 'x2', 'piercing')],
};

/** SRD Ogre (monsters/ogre.htm). Large giant, CR 3. Greatclub in two hands. Space 10 ft., reach 10 ft. */
export const OGRE: MonsterBase = {
  side: 'monsters', type: 'giant', race: 'Ogre', label: 'Ogre, CR 3', alignment: 'CE', size: 'large',
  hp: 29, ac: 16, touchAc: 8, flatFootedAc: 16, dexMod: -1, strMod: 5, init: -1, speedFt: 30,
  fort: 6, ref: 0, will: 1, feats: ['Toughness', 'Weapon Focus (greatclub)'], bab: 3,
  attacks: [atk('Greatclub', 8, '2d8', 7, 'x2', 'bludgeoning', { twoHanded: true }), thrown('Javelin', 1, '1d8', 5, 30)],
};

/** SRD Owlbear (monsters/owlbear.htm). Large magical beast, CR 4. Two claws and a bite when it stands still. Space 10 ft., reach 5 ft. */
export const OWLBEAR: MonsterBase = {
  side: 'monsters', type: 'magicalBeast', race: 'Owlbear', label: 'Owlbear, CR 4', alignment: 'N', size: 'large', reachFt: 5,
  hp: 52, ac: 15, touchAc: 10, flatFootedAc: 14, dexMod: 1, strMod: 5, init: 1, speedFt: 30,
  fort: 9, ref: 5, will: 2, feats: ['Alertness', 'Track'], bab: 5,
  attacks: [atk('Claw', 9, '1d6', 5, 'x2', 'slashing')],
  fullAttack: [atk('Claw', 9, '1d6', 5, 'x2', 'slashing'), atk('Claw', 9, '1d6', 5, 'x2', 'slashing'), atk('Bite', 4, '1d8', 2, 'x2', 'piercing')],
};
