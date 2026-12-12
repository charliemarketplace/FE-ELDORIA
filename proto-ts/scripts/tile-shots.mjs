// Screenshots of the map tiles in the game: the Gravewatch Ford battle and the Eldoria Market field.
// Run: npm run build && node scripts/tile-shots.mjs [out_dir]   (default screenshots/tiles)
import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';

const out = process.argv[2] ?? 'screenshots/tiles';
await mkdir(out, { recursive: true });
const server = await preview({ preview: { port: 4176, strictPort: true } });
const url = 'http://localhost:4176/';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const errors = [];

const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('requestfailed', (r) => errors.push('request failed: ' + r.url()));

// The battle: the whole map at the desktop fit.
await page.goto(`${url}?mode=battle&seed=20261211`);
await page.waitForFunction(() => window.__proto?.isIdle(), null, { timeout: 30000 });
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/battle-gravewatch-ford.png` });

// The field: a new game with the suggested party, straight to the market.
const tap = async (id) => {
  const loc = page.getByTestId(id);
  await loc.waitFor({ timeout: 8000 });
  await loc.click();
};
await page.goto(`${url}?seed=20261211`);
for (const id of ['title-new', 'newparty-custom', 'newparty-suggested', 'newparty-start', 'prologue-skip', 'classes-suggested', 'classes-next', 'classes-done']) await tap(id);
await page.waitForFunction(() => window.__world && window.__world.isIdle(), null, { timeout: 15000 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/field-eldoria-market.png` });

await browser.close();
server.httpServer.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('saved', out);
