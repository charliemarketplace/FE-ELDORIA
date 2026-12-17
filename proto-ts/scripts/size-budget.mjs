// Fails when a built folder is larger than its budget (docs/acceptance.md, question 29: first load under 15 MB).
// Usage: node scripts/size-budget.mjs <folder> <limit in MB>
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const [dir = 'dist', limitArg = '15'] = process.argv.slice(2);
const limit = Number(limitArg) * 1024 * 1024;
const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    const s = statSync(p);
    if (s.isDirectory()) walk(p);
    else files.push({ path: relative(dir, p), size: s.size });
  }
};
walk(dir);
const total = files.reduce((n, f) => n + f.size, 0);
const mb = (n) => (n / 1024 / 1024).toFixed(2);
console.log(`size-budget: ${dir} is ${mb(total)} MB in ${files.length} files (limit ${limitArg} MB)`);
for (const f of files.sort((a, b) => b.size - a.size).slice(0, 5)) console.log(`  ${mb(f.size)} MB  ${f.path}`);
if (total > limit) {
  console.error(`size-budget: ${dir} is over the ${limitArg} MB limit`);
  process.exit(1);
}
