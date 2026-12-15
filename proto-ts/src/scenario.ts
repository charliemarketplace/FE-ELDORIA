import { Battle } from './rules/battle';
import { GRAVEWATCH_CRYPT, GRAVEWATCH_FORD } from './data/maps';
import { MUMMY_UNITS, SCENARIO_UNITS } from './data/roster';

export const DEFAULT_SEED = 20261211;

/** The fights at Gravewatch Ford, in the order they are played: the ghouls at the river, then the mummy in its crypt. */
export const FIGHTS = {
  ghouls: { name: 'Ghouls at the ford', map: GRAVEWATCH_FORD, units: SCENARIO_UNITS },
  mummy: { name: 'The mummy wakes', map: GRAVEWATCH_CRYPT, units: MUMMY_UNITS },
} as const;
export type FightId = keyof typeof FIGHTS;

export const isFight = (id: string | null): id is FightId => id !== null && id in FIGHTS;

export const newBattle = (seed = DEFAULT_SEED, fight: FightId = 'ghouls'): Battle => new Battle(FIGHTS[fight].map, FIGHTS[fight].units, seed);

/** Which fight the button after a battle starts: the mummy after a won ghoul fight, else the same fight again. */
export const nextFight = (fight: FightId, outcome: string | null): FightId => (fight === 'ghouls' && outcome === 'haterades' ? 'mummy' : fight);
