import exported from './haterades-l3.json';
import { parseCrit, parseDice } from '../rules/dice';
import { ExportedNpc, fromExport, UnitDef } from '../rules/units';

const byName = (name: string): ExportedNpc => {
  const n = (exported.units as ExportedNpc[]).find((u) => u.name === name);
  if (!n) throw new Error(`no exported NPC named ${name}`);
  return n;
};

/** Five of the eight level-3 Haterades. The sorcerers and the bard need spells, which the prototype lacks. */
export const HATERADES: UnitDef[] = [
  fromExport(byName('Brannoc Hale'), { art: 'brannoc-hale' }),
  fromExport(byName('Gorza Redtusk'), { art: 'gorza-redtusk' }),
  fromExport(byName('Pell Underbough'), { art: 'pell-underbough' }),
  fromExport(byName('Wren Calloway'), { prefersRanged: true, art: 'wren-calloway' }),
  fromExport(byName('Brother Durgan Ashfall'), { art: 'durgan-ashfall' }),
];

const paralysis = { dc: 12, duration: parseDice('1d4+1'), immuneRace: 'Elf' };

/** SRD Ghoul (d20srd.org monsters/ghoul.htm), as in dnd-eldoria-story npcs/enemies/ghoul.md. */
export const GHOUL: Omit<UnitDef, 'id' | 'name' | 'short'> = {
  side: 'monsters',
  type: 'undead',
  race: 'Ghoul',
  label: 'Ghoul, CR 1',
  art: 'ghoul',
  hp: 13,
  ac: 14,
  dexMod: 2,
  init: 2,
  speedFt: 30,
  fort: 0,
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
  label: 'Giant Fire Beetle, CR 1/3',
  hp: 4,
  ac: 16,
  dexMod: 0,
  init: 0,
  speedFt: 30,
  fort: 3,
  feats: [],
  attacks: [{ name: 'Bite', bonus: 1, dice: parseDice('2d4'), dmgMod: 0, crit: parseCrit('x2'), mode: 'melee' }],
};

export const monster = (base: typeof GHOUL, id: string, name: string, short: string): UnitDef => ({ ...base, id, name, short });

export const SCENARIO_UNITS: Array<{ def: UnitDef; pos: { x: number; y: number } }> = [
  { def: HATERADES[0], pos: { x: 5, y: 5 } },
  { def: HATERADES[1], pos: { x: 4, y: 6 } },
  { def: HATERADES[2], pos: { x: 5, y: 4 } },
  { def: HATERADES[3], pos: { x: 3, y: 3 } },
  { def: HATERADES[4], pos: { x: 2, y: 5 } },
  { def: monster(GHOUL, 'ghoul1', 'Ghoul', 'G1'), pos: { x: 12, y: 3 } },
  { def: monster(GHOUL, 'ghoul2', 'Ghoul', 'G2'), pos: { x: 13, y: 6 } },
  { def: monster(GHOUL, 'ghoul3', 'Ghoul', 'G3'), pos: { x: 12, y: 9 } },
  { def: monster(GHOUL, 'ghoul4', 'Ghoul', 'G4'), pos: { x: 14, y: 2 } },
  { def: monster(GHOUL, 'ghoul5', 'Ghoul', 'G5'), pos: { x: 14, y: 10 } },
  { def: monster(FIRE_BEETLE, 'beetle1', 'Giant Fire Beetle', 'B1'), pos: { x: 10, y: 4 } },
  { def: monster(FIRE_BEETLE, 'beetle2', 'Giant Fire Beetle', 'B2'), pos: { x: 10, y: 7 } },
  { def: monster(FIRE_BEETLE, 'beetle3', 'Giant Fire Beetle', 'B3'), pos: { x: 11, y: 8 } },
];
