// Screenshots of the prototype on desktop and phone sizes, driven by real mouse and touch input.
// Run: npm run build && npm run screenshots   (needs `npx playwright install chromium` once)
// Set CHROMIUM_PATH to use a Chromium that is already installed.
import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] ?? 'screenshots';
await mkdir(out, { recursive: true });
const server = await preview({ preview: { port: 4174, strictPort: true } });
const url = 'http://localhost:4174/?seed=20261211';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });

const views = [
  { name: 'desktop', viewport: { width: 1280, height: 900 }, touch: false },
  { name: 'phone', viewport: { width: 390, height: 844 }, touch: true, deviceScaleFactor: 3 },
  { name: 'landscape', viewport: { width: 844, height: 390 }, touch: true, deviceScaleFactor: 3 },
];

for (const v of views) {
  const ctx = await browser.newContext({ viewport: v.viewport, hasTouch: v.touch, isMobile: v.touch, deviceScaleFactor: v.deviceScaleFactor ?? 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error(`[${v.name}] page error:`, e.message));
  await page.goto(url);
  const idle = () => page.waitForFunction(() => window.__proto?.isIdle(), null, { timeout: 30000 });
  const tap = async (pt) => (v.touch ? page.touchscreen.tap(pt.x, pt.y) : page.mouse.click(pt.x, pt.y));
  await idle();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${v.name}-1-move-range.png` });
  const tileAt = (p) => page.evaluate(({ x, y }) => window.__proto.tileToClient(x, y), p);
  const button = (n) => page.evaluate((name) => window.__proto.buttonToClient(name), n);

  // Find a square from which the current Haterade can hit a foe; end turns until one exists.
  let plan = null;
  for (let i = 0; i < 12 && !plan; i++) {
    plan = await page.evaluate(() => {
      const b = window.__proto.battle;
      const u = b.current();
      const foes = b.living('monsters');
      const opts = [...b.moveOptions(u).values()].sort((x, y) => y.provokers.length - x.provokers.length);
      for (const r of opts) {
        const p = r.path[r.path.length - 1];
        for (const a of u.attacks) for (const f of foes) if (b.canAttack(u, f, a, p)) return { to: p, foe: f.id, weapon: u.attacks.indexOf(a), stay: r.cost === 0 };
      }
      return null;
    });
    if (!plan) {
      await tap(await button('end'));
      await idle();
    }
  }
  if (!plan) throw new Error('no attack found');
  if (v.touch) {
    await page.evaluate(() => window.__proto.zoom(1.4));
    await page.waitForTimeout(100);
  }
  if (!plan.stay) {
    await tap(await tileAt(plan.to)); // first tap: preview with path and AoO flags
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/${v.name}-2-move-preview.png` });
    await tap(await button('confirm'));
    await idle();
  }
  // The action bar cycles weapons (and Power Attack after a melee weapon that has it) until the plan's weapon shows.
  for (let i = 0; i < 8 && plan.weapon !== (await page.evaluate(() => { const s = window.__proto.scene; return s.weapon.get(s.battle.current().id) ?? 0; })); i++) await tap(await button('act'));
  const foe = await page.evaluate((id) => window.__proto.battle.unit(id).pos, plan.foe);
  await tap(await tileAt(foe));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${v.name}-3-attack-forecast.png` });
  await tap(await tileAt(foe));
  await page.waitForTimeout(650);
  await page.screenshot({ path: `${out}/${v.name}-4-attack-result.png` });
  await ctx.close();
}
await browser.close();
server.httpServer.close();
console.log(`screenshots written to ${out}/`);
