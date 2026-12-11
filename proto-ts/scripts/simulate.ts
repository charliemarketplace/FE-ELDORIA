/** Print one seeded auto-battle, then win counts over many seeds. Run: npx vite-node scripts/simulate.ts [seed] */
import { newBattle, DEFAULT_SEED } from '../src/scenario';
import { autoBattle } from '../src/rules/ai';
import { hash } from '../src/rules/battle';

const seed = Number(process.argv[2] ?? DEFAULT_SEED);
const b = newBattle(seed);
const out = autoBattle(b);
console.log(b.log.map((l) => `[${l.round}] ${l.text}`).join('\n'));
console.log(`seed ${seed}: ${out} after ${b.round} rounds, state ${hash(b.snapshot())}`);
const wins: Record<string, number> = {};
for (let s = 1; s <= 500; s++) {
  const r = autoBattle(newBattle(s));
  wins[r] = (wins[r] ?? 0) + 1;
}
console.log('500 seeds:', wins);
