import { parseCrit, parseDice } from '../rules/dice';
import { GridMap, Pos } from '../rules/grid';
import type { UnitDef } from '../rules/units';

/**
 * Market Square: the ring of open stone where the honor duel is fought (story/maps/market-duel.yaml).
 * Original small arena, 10 x 8. Uses only the terrain the rules already know:
 *   = cobbles (road)   w market stall or crate stack (wooden, blocks sight, can be smashed)
 *   ~ fountain (deep water)   r spilled crates (rubble, difficult)   ^ market-cross steps (high ground)
 *   c Theodogre's forge cart: a wooden square, or cobbles when the party brought the pact contract.
 * The map edge is the crowd ring. The party starts west; Theodogre and the Haterades who join him start east.
 */
const ROWS = [
  'ww=w^^w=ww',
  '==========',
  '==r====r==',
  '====~~====',
  '====~~=c==',
  '==r====r==',
  '==========',
  'ww=w^^w=ww',
];

/** Where the forge cart stands. */
export const FORGE_CART: Pos = { x: 7, y: 4 };
export const DUEL_HERO_SQUARE: Pos = { x: 1, y: 4 };
export const DUEL_FOE_SQUARE: Pos = { x: 8, y: 3 };
/** Team fight: the party's squares on the west side, the lead's first. */
export const BET_HERO_SQUARES: Pos[] = [DUEL_HERO_SQUARE, { x: 1, y: 3 }, { x: 1, y: 5 }, { x: 0, y: 3 }, { x: 0, y: 5 }, { x: 1, y: 2 }, { x: 1, y: 6 }];
/** Team fight: Theodogre's square first, then the Haterades who stand with him on the east side. */
export const BET_FOE_SQUARES: Pos[] = [DUEL_FOE_SQUARE, { x: 8, y: 5 }, { x: 8, y: 2 }, { x: 9, y: 4 }, { x: 8, y: 6 }, { x: 9, y: 3 }, { x: 9, y: 5 }, { x: 9, y: 2 }];

export function marketSquare(opts: { forgeCart: boolean }): GridMap {
  return new GridMap('Market Square', ROWS.map((r) => r.replace('c', opts.forgeCart ? 'w' : '=')));
}

export const MARKET_SQUARE = marketSquare({ forgeCart: true });

/** Every arena map, for map checks. */
export const ARENAS: GridMap[] = [MARKET_SQUARE];

/**
 * Theodogre, the devil-pact smith, as a duelist. Human fighter 3 (SRD NPC build, 20 hit points):
 * Str 16, Dex 12, Con 10. Chain shirt (AC 15, touch 11, flat-footed 14), speed 30 ft.
 * Feats: Power Attack, Cleave, Improved Initiative, Iron Will, Great Fortitude.
 * Greataxe: +3 base attack, +3 Str = +6; 1d12 + 4 (1.5 x Str), crit x3.
 * Difficulty (tuned so the suggested lead wins about 3 in 4 and the premade lead about 3 in 5 on Normal):
 * Normal: 20 hp, +6. Story: a tired smith (15 hp, +4). Hard: a smith fed by his devil (27 hp, +7, AC 16).
 */
export function theodogre(difficulty: 'story' | 'normal' | 'hard'): UnitDef {
  const hp = difficulty === 'story' ? 15 : difficulty === 'hard' ? 27 : 20;
  const bonus = difficulty === 'story' ? 4 : difficulty === 'hard' ? 7 : 6;
  const ac = difficulty === 'hard' ? 16 : 15;
  return {
    id: 'theodogre',
    name: 'Theodogre',
    short: 'Theodogre',
    side: 'monsters',
    type: 'humanoid',
    race: 'Human',
    label: 'Human Fighter 3, devil-pact smith',
    hp,
    ac,
    touchAc: 11,
    flatFootedAc: ac - 1,
    dexMod: 1,
    strMod: 3,
    init: 5,
    speedFt: 30,
    fort: 5,
    ref: 2,
    will: 3, // fighter 3 base +1, Wis 10, Iron Will +2
    feats: ['Power Attack', 'Cleave', 'Improved Initiative', 'Iron Will', 'Great Fortitude'],
    bab: 3,
    attacks: [{ name: 'Greataxe', bonus, dice: parseDice('1d12'), dmgMod: 4, crit: parseCrit('x3'), mode: 'melee', twoHanded: true }],
  };
}
