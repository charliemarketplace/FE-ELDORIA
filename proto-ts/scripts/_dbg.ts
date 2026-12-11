import { GridMap, hasCover, lineOfSight } from '../src/rules/grid';
const out: string[] = [];
for (let wx = 1; wx < 4; wx++) for (let wy = 0; wy < 3; wy++) {
  const rows = ['.....', '.....', '.....'].map((r, y) => r.split('').map((c, x) => (x === wx && y === wy ? '#' : c)).join(''));
  const m = new GridMap('t', rows);
  const a = { x: 0, y: 1 };
  for (let tx = 2; tx < 5; tx++) for (let ty = 0; ty < 3; ty++) {
    const t = { x: tx, y: ty };
    if (m.blocksSight(t)) continue;
    if (lineOfSight(m, a, t) && hasCover(m, a, t, (p) => m.blocksSight(p))) out.push(`${rows.join('/')} target ${tx},${ty}`);
  }
}
console.log(out.slice(0, 10).join('\n'));
