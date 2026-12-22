/**
 * Road bandits (D-345): the owner asked for bandits met while exploring (expansion plan, 2026-12-22). A band waits by
 * the road on three field maps; the party can pay its toll, fight it, or walk away. Every fight is on the road ambush
 * map below, drawn from the terrain the game already has (src/rules/terrain.ts LEGEND), so it needs no new tile art.
 *   . grass   = the road   T undergrowth (20% concealment, cost 2)   ^ a low rise (higher ground, cost 1)
 *   # a broken wall (blocks sight)   r rubble (cost 2)   x fallen stone (cost 2)
 * The party comes along the road from the west. Two bandits block the road ahead, archers wait on the rises north and
 * south of it, and the leader stands behind the blockers with the hedge witch.
 *
 * Stat blocks: SRD 3.5 human NPCs built with the Warrior and Adept NPC classes (npcClasses/warrior.htm, adept.htm) and
 * the SRD non-elite array (13, 12, 11, 10, 9, 8), the way the SRD builds its 1st-level orc and hobgoblin warriors.
 * CR: an NPC-class level counts as half a level (SRD "Improving Monsters"), so Warrior 1 is CR 1/2, Warrior 2 and Adept 2
 * are CR 1, and Warrior 3 is CR 2. Gear and attack numbers are SRD equipment values.
 */
import { parseCrit, parseDice } from '../rules/dice';
import { GridMap, type Pos } from '../rules/grid';
import type { Attack } from '../rules/units';
import type { MonsterBase } from './bestiary';

const atk = (name: string, bonus: number, dice: string, dmgMod: number, crit: string, dmgType: string, extra: Partial<Attack> = {}): Attack => ({
  name, bonus, dice: parseDice(dice), dmgMod, crit: parseCrit(crit), mode: 'melee', dmgType, ...extra,
});
const thrown = (name: string, bonus: number, dice: string, dmgMod: number, range: number): Attack =>
  atk(name, bonus, dice, dmgMod, 'x2', 'piercing', { mode: 'thrown', rangeIncrement: range });
const shot = (name: string, bonus: number, dice: string, crit: string, range: number): Attack =>
  atk(name, bonus, dice, 0, crit, 'piercing', { mode: 'projectile', rangeIncrement: range });

/**
 * Cutthroat: human Warrior 1 (Str 13, Dex 11, Con 12), CR 1/2. Studded leather and a light wooden shield (AC 14),
 * short sword and two javelins. 1d8+1 = 5 hit points (the SRD average, as the orc warrior's).
 */
export const BANDIT_CUTTHROAT: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Bandit', label: 'Bandit cutthroat (human warrior 1), CR 1/2', alignment: 'NE',
  hp: 5, ac: 14, touchAc: 10, flatFootedAc: 14, dexMod: 0, strMod: 1, init: 0, speedFt: 30,
  fort: 3, ref: 0, will: -1, feats: ['Alertness', 'Weapon Focus (short sword)'], bab: 1,
  attacks: [atk('Short sword', 3, '1d6', 1, '19-20/x2', 'piercing'), thrown('Javelin', 1, '1d6', 1, 30)],
};

/**
 * Archer: human Warrior 1 (Str 11, Dex 13, Con 12), CR 1/2. Studded leather (AC 14), shortbow, dagger. Point Blank Shot
 * and Precise Shot. It keeps its distance and shoots (prefersRanged).
 */
export const BANDIT_ARCHER: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Bandit', label: 'Bandit archer (human warrior 1), CR 1/2', alignment: 'NE',
  hp: 5, ac: 14, touchAc: 11, flatFootedAc: 13, dexMod: 1, strMod: 0, init: 1, speedFt: 30,
  fort: 3, ref: 1, will: -1, feats: ['Point Blank Shot', 'Precise Shot'], bab: 1, prefersRanged: true,
  attacks: [shot('Shortbow', 2, '1d6', 'x3', 60), atk('Dagger', 1, '1d4', 0, '19-20/x2', 'piercing')],
};

/** Thug: human Warrior 2 (Str 13, Con 12), CR 1. Scale mail (AC 14), greatclub. 2d8+2 = 11 hit points. */
export const BANDIT_THUG: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Bandit', label: 'Bandit thug (human warrior 2), CR 1', alignment: 'CE',
  hp: 11, ac: 14, touchAc: 10, flatFootedAc: 14, dexMod: 0, strMod: 1, init: 0, speedFt: 20,
  fort: 4, ref: 0, will: -1, feats: ['Power Attack', 'Weapon Focus (greatclub)'], bab: 2,
  attacks: [atk('Greatclub', 4, '1d10', 1, 'x2', 'bludgeoning', { twoHanded: true }), thrown('Javelin', 2, '1d6', 1, 30)],
};

/**
 * Leader: human Warrior 3 (Str 13, Con 12), CR 2. Breastplate and light steel shield (AC 16), longsword. 3d8+3 = 16 hit
 * points, +3 for Toughness. The band's leader keeps the purse.
 */
export const BANDIT_LEADER: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Bandit', label: 'Bandit leader (human warrior 3), CR 2', alignment: 'NE',
  hp: 19, ac: 16, touchAc: 10, flatFootedAc: 16, dexMod: 0, strMod: 1, init: 0, speedFt: 20,
  fort: 4, ref: 1, will: 0, feats: ['Alertness', 'Weapon Focus (longsword)', 'Toughness'], bab: 3,
  attacks: [atk('Longsword', 5, '1d8', 1, '19-20/x2', 'slashing'), thrown('Javelin', 3, '1d6', 1, 30)],
};

/**
 * Hedge witch: human Adept 2 (Wis 13, Con 12), CR 1. Club, no armor (AC 10). SRD adept spells that the battle has:
 * Bless and Cure Light Wounds (caster level 2, save DC 12): one 1st-level slot and one bonus slot for Wis 13. 2d6+2 = 9 hit
 * points, +3 for Toughness.
 */
export const BANDIT_WITCH: MonsterBase = {
  side: 'monsters', type: 'humanoid', race: 'Bandit', label: 'Bandit hedge witch (human adept 2), CR 1', alignment: 'NE',
  hp: 12, ac: 10, touchAc: 10, flatFootedAc: 10, dexMod: 0, strMod: 0, init: 0, speedFt: 30,
  fort: 1, ref: 0, will: 4, feats: ['Combat Casting', 'Toughness'], bab: 1,
  attacks: [atk('Club', 1, '1d6', 0, 'x2', 'bludgeoning')],
  spells: [
    { id: 'bless', uses: 1, dc: 12, level: 1, cl: 2 },
    { id: 'cureLightWounds', uses: 1, dc: 12, level: 1, cl: 2 },
  ],
};

export const ROAD_AMBUSH = new GridMap('Road Ambush', [
  'TTTT....TTT...TT',
  '.TT....T^^T...T.',
  '.......T^^...rr.',
  '..#..........#..',
  '..#....x......x.',
  '================',
  '================',
  '..x...........#.',
  '.....rr.........',
  '.T.....T^^T.....',
  'TT....TT^^TT..T.',
  'TTT....TT...TTTT',
]);

/** The party on the road at the west edge, best first. */
export const AMBUSH_HERO_SQUARES: Pos[] = [
  { x: 1, y: 5 }, { x: 1, y: 6 }, { x: 0, y: 5 }, { x: 0, y: 6 }, { x: 2, y: 5 }, { x: 2, y: 6 }, { x: 0, y: 4 },
  { x: 0, y: 7 }, { x: 1, y: 4 }, { x: 1, y: 7 },
];

/**
 * Where each kind of bandit stands, first squares first. The band is spread over the east half of the map so one
 * Fireball (a 20-ft. spread) catches two or three of them, not the whole band.
 */
export const AMBUSH_SQUARES: Record<'leader' | 'cutthroat' | 'archer' | 'thug' | 'witch', Pos[]> = {
  leader: [{ x: 13, y: 5 }, { x: 13, y: 6 }],
  cutthroat: [{ x: 10, y: 5 }, { x: 10, y: 6 }, { x: 12, y: 3 }, { x: 12, y: 8 }],
  archer: [{ x: 8, y: 1 }, { x: 9, y: 10 }, { x: 14, y: 2 }, { x: 14, y: 9 }],
  thug: [{ x: 11, y: 4 }, { x: 11, y: 7 }],
  witch: [{ x: 15, y: 6 }, { x: 15, y: 5 }],
};
