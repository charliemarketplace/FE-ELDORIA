import { Battle } from './rules/battle';
import { GRAVEWATCH_FORD } from './data/maps';
import { SCENARIO_UNITS } from './data/roster';

export const DEFAULT_SEED = 20261211;

export const newBattle = (seed = DEFAULT_SEED): Battle => new Battle(GRAVEWATCH_FORD, SCENARIO_UNITS, seed);
