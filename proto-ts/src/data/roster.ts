import exported from './haterades-l3.json';
import casters from './haterades-l3-casters.json';
import { parseCrit, parseDice } from '../rules/dice';
import { ExportedNpc, fromExport, UnitDef } from '../rules/units';
import { CRYPT_HERO_SQUARES, CRYPT_MUMMY_SQUARE } from './maps';

const byName = (name: string): ExportedNpc => {
  const n = ([...exported.units, ...casters.units] as ExportedNpc[]).find((u) => u.name === name);
  if (!n) throw new Error(`no exported NPC named ${name}`);
  return n;
};

/**
 * Seven of the eight level-3 Haterades. Spells are cut down to the ones the prototype runs:
 * Tamsin has Grease (bard 1st level, 2 uses), Ilsabet has Magic Missile and one scroll of Melf's Acid Arrow.
 * Pell carries 2 flasks of alchemist's fire (prototype gear).
 */
export const HATERADES: UnitDef[] = [
  fromExport(byName('Brannoc Hale'), { art: 'brannoc-hale' }),
  fromExport(byName('Gorza Redtusk'), { art: 'gorza-redtusk' }),
  fromExport(byName('Pell Underbough'), { art: 'pell-underbough', alchemistsFire: 2 }),
  fromExport(byName('Wren Calloway'), { prefersRanged: true, art: 'wren-calloway' }),
  fromExport(byName('Brother Durgan Ashfall'), { art: 'durgan-ashfall' }),
  // Bard 3, Cha 15: save DC 10 + 1 + 2 = 13. Concentration: 6 ranks + Con 1.
  fromExport(byName('Tamsin Reyl'), { art: 'tamsin-reyl', concentration: 7, spells: [{ id: 'grease', uses: 2, dc: 13, level: 1 }] }),
  // Sorcerer 3: Magic Missile 6/day; Melf's Acid Arrow from a scroll (caster level 3; Web until D-338). Concentration 6 + Con 1, Combat Casting not used.
  fromExport(byName('Ilsabet Marrow'), {
    art: 'ilsabet-marrow', prefersRanged: true, concentration: 7,
    spells: [{ id: 'magicMissile', uses: 6, dc: 0, level: 1, cl: 3 }, { id: 'acidArrow', uses: 1, dc: 13, level: 2, cl: 3, scroll: true }],
  }),
];

const paralysis = { dc: 12, duration: parseDice('1d4+1'), immuneRace: 'Elf' };

/** SRD Ghoul (d20srd.org monsters/ghoul.htm), as in dnd-eldoria-story npcs/enemies/ghoul.md. */
export const GHOUL: Omit<UnitDef, 'id' | 'name' | 'short'> = {
  side: 'monsters',
  type: 'undead',
  race: 'Ghoul',
  alignment: 'CE', // SRD alignment, for smite evil (D-299)
  hd: 2, // SRD Hit Dice, for turn undead
  label: 'Ghoul, CR 1',
  art: 'ghoul',
  hp: 13,
  ac: 14,
  touchAc: 12,
  flatFootedAc: 12,
  dexMod: 2,
  strMod: 1,
  init: 2,
  speedFt: 30,
  fort: 0,
  ref: 2,
  will: 5,
  feats: ['Multiattack'],
  attacks: [{ name: 'Bite', bonus: 2, dice: parseDice('1d6'), dmgMod: 1, crit: parseCrit('x2'), mode: 'melee', paralysis }],
  fullAttack: [
    { name: 'Bite', bonus: 2, dice: parseDice('1d6'), dmgMod: 1, crit: parseCrit('x2'), mode: 'melee', paralysis },
    { name: 'Claw', bonus: 0, dice: parseDice('1d3'), dmgMod: 0, crit: parseCrit('x2'), mode: 'melee', paralysis },
    { name: 'Claw', bonus: 0, dice: parseDice('1d3'), dmgMod: 0, crit: parseCrit('x2'), mode: 'melee', paralysis },
  ],
};

/** SRD Giant Fire Beetle (d20srd.org monsters/giantFireBeetle.htm), as in npcs/enemies/giant-fire-beetle.md. */
export const FIRE_BEETLE: Omit<UnitDef, 'id' | 'name' | 'short'> = {
  side: 'monsters',
  type: 'vermin',
  race: 'Giant Fire Beetle',
  size: 'small', // SRD: Small vermin, one square (D-332)
  alignment: 'N', // SRD alignment, for smite evil (D-299)
  label: 'Giant Fire Beetle, CR 1/3',
  hp: 4,
  ac: 16,
  touchAc: 11,
  flatFootedAc: 16,
  dexMod: 0,
  strMod: 0,
  init: 0,
  speedFt: 30,
  fort: 3,
  ref: 0,
  will: 0,
  feats: [],
  attacks: [{ name: 'Bite', bonus: 1, dice: parseDice('2d4'), dmgMod: 0, crit: parseCrit('x2'), mode: 'melee' }],
};

/**
 * SRD Mummy (d20srd.org monsters/mummy.htm), as in dnd-eldoria-story npcs/enemies/mummy.md. CR 5.
 * Mummy rot is left out: its incubation is 1 minute, longer than a battle here.
 */
export const MUMMY: Omit<UnitDef, 'id' | 'name' | 'short'> = {
  side: 'monsters',
  type: 'undead',
  race: 'Mummy',
  alignment: 'LE', // SRD alignment, for smite evil (D-299)
  hd: 8, // SRD Hit Dice, for turn undead
  label: 'Mummy, CR 5',
  art: 'mummy',
  hp: 55,
  ac: 20,
  touchAc: 10,
  flatFootedAc: 20,
  dexMod: 0,
  strMod: 7,
  init: 0,
  speedFt: 20,
  fort: 4,
  ref: 2,
  will: 8,
  feats: ['Alertness', 'Great Fortitude', 'Toughness'],
  damageReduction: 5,
  vulnerableToFire: true,
  despair: { dc: 16, duration: parseDice('1d4') },
  // mummy.md: "Walks slowly (20 ft.), so it guards its chamber rather than chasing."
  guardsWithin: 4,
  attacks: [{ name: 'Slam', bonus: 11, dice: parseDice('1d6'), dmgMod: 10, crit: parseCrit('x2'), mode: 'melee' }],
};

export const monster = (base: typeof GHOUL, id: string, name: string, short: string): UnitDef => ({ ...base, id, name, short });

export const SCENARIO_UNITS: Array<{ def: UnitDef; pos: { x: number; y: number } }> = [
  { def: HATERADES[0], pos: { x: 5, y: 5 } },
  { def: HATERADES[1], pos: { x: 4, y: 6 } },
  { def: HATERADES[2], pos: { x: 5, y: 4 } },
  { def: HATERADES[3], pos: { x: 3, y: 3 } },
  { def: HATERADES[4], pos: { x: 2, y: 5 } },
  { def: HATERADES[5], pos: { x: 4, y: 7 } },
  { def: HATERADES[6], pos: { x: 2, y: 3 } },
  { def: monster(GHOUL, 'ghoul1', 'Ghoul', 'G1'), pos: { x: 12, y: 3 } },
  { def: monster(GHOUL, 'ghoul2', 'Ghoul', 'G2'), pos: { x: 13, y: 6 } },
  { def: monster(GHOUL, 'ghoul3', 'Ghoul', 'G3'), pos: { x: 12, y: 9 } },
  { def: monster(GHOUL, 'ghoul4', 'Ghoul', 'G4'), pos: { x: 14, y: 2 } },
  { def: monster(GHOUL, 'ghoul5', 'Ghoul', 'G5'), pos: { x: 14, y: 10 } },
  { def: monster(FIRE_BEETLE, 'beetle1', 'Giant Fire Beetle', 'B1'), pos: { x: 10, y: 4 } },
  { def: monster(FIRE_BEETLE, 'beetle2', 'Giant Fire Beetle', 'B2'), pos: { x: 10, y: 7 } },
  { def: monster(FIRE_BEETLE, 'beetle3', 'Giant Fire Beetle', 'B3'), pos: { x: 11, y: 8 } },
];

/**
 * Second fight: the mummy wakes in the crypt under the Gravewatch graveyard (src/data/maps.ts GRAVEWATCH_CRYPT).
 * Same heroes, fresh, at the foot of the crypt stair; the mummy on its dais.
 */
export const MUMMY_UNITS: Array<{ def: UnitDef; pos: { x: number; y: number } }> = [
  ...SCENARIO_UNITS.filter((u) => u.def.side === 'haterades').map((u, i) => ({ def: u.def, pos: CRYPT_HERO_SQUARES[i] })),
  { def: monster(MUMMY, 'mummy', 'Mummy', 'M'), pos: CRYPT_MUMMY_SQUARE },
];
