/** Print one seeded auto-battle, then win counts over many seeds. Run: npx vite-node scripts/simulate.ts [seed] [ghouls|mummy] */
import { newBattle, DEFAULT_SEED, isFight } from '../src/scenario';
import { autoBattle } from '../src/rules/ai';
import { hash } from '../src/rules/battle';

const seed = Number(process.argv[2] ?? DEFAULT_SEED);
const arg = process.argv[3] ?? 'ghouls';
const fight = isFight(arg) ? arg : 'ghouls';
const b = newBattle(seed, fight);
const out = autoBattle(b);
console.log(b.log.map((l) => `[${l.round}] ${l.text}`).join('\n'));
console.log(`${fight} seed ${seed}: ${out} after ${b.round} rounds, state ${hash(b.snapshot())}`);
