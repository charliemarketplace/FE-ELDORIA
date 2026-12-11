/** Win rate and losses for each fight over many seeded auto-battles. Run: npx vite-node scripts/balance.ts [seeds] */
import { FIGHTS, FightId, newBattle } from '../src/scenario';
import { autoBattle } from '../src/rules/ai';

const n = Number(process.argv[2] ?? 300);
for (const fight of Object.keys(FIGHTS) as FightId[]) {
  const wins: Record<string, number> = {};
  const downs: number[] = [];
  let rounds = 0;
  for (let s = 1; s <= n; s++) {
    const b = newBattle(s, fight);
    const r = autoBattle(b);
    wins[r] = (wins[r] ?? 0) + 1;
    rounds += b.round;
    const d = b.units.filter((u) => u.side === 'haterades' && u.down).length;
    downs[d] = (downs[d] ?? 0) + 1;
  }
  const avg = downs.reduce((s, c, i) => s + (c ?? 0) * i, 0) / n;
  console.log(`${FIGHTS[fight].name}: ${JSON.stringify(wins)} over ${n} seeds, ${(rounds / n).toFixed(1)} rounds, ${avg.toFixed(2)} Haterades down on average`);
  console.log(`  Haterades down per fight: ${[...downs].map((c, i) => `${i}:${c ?? 0}`).join(' ')}`);
}
