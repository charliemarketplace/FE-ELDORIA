// The battle maps (src/data/maps.ts) in the built game, on phone portrait, phone landscape and desktop screens.
// For each screen: a new game with the suggested party, then the training fight (Ford Shallows) and the crypt fight
// (Gravewatch Crypt) through the page's battle hook. Each map gets a screenshot when the battle is ready, and the
// computer plays the fight to the end through the page's finishBattle hook. The plain prototype's mummy fight
// (?mode=battle&fight=mummy) is shot on each screen too.
// Checks: each fight opens on its own map, the training fight is won, and no page errors.
// Usage: node scripts/browser-maps.mjs <url> <outdir>   (CHROMIUM_PATH optional, as in the other scripts)
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots/maps'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });

const SCREENS = [
  { name: 'phone-portrait', viewport: { width: 390, height: 844 }, phone: true },
  { name: 'small-phone-portrait', viewport: { width: 360, height: 640 }, phone: true },
  { name: 'phone-landscape', viewport: { width: 844, height: 390 }, phone: true },
  { name: 'small-phone-landscape', viewport: { width: 667, height: 375 }, phone: true },
  { name: 'desktop', viewport: { width: 1280, height: 800 }, phone: false },
];
const FIGHTS = [
  { id: 'training', map: 'Ford Shallows', mustWin: true },
  { id: 'gravewatch_crypt', map: 'Gravewatch Crypt', mustWin: false },
];

const steps = [];
let failed = false;

for (const screen of SCREENS) {
  const ctx = await browser.newContext({ viewport: screen.viewport, isMobile: screen.phone, hasTouch: screen.phone, deviceScaleFactor: 2 });
  await prepareContext(ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
  const shot = (n) => page.screenshot({ path: `${out}/${screen.name}-${n}.png` });
  const tap = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: 8000 });
  const ev = (js) => page.evaluate(js);
  const idle = () => page.waitForFunction(() => window.__proto?.isIdle(), null, { timeout: 30000 });
  const step = async (n, fn) => {
    const label = `${screen.name}: ${n}`;
    try { await fn(); steps.push(`ok   ${label}`); } catch (e) { failed = true; steps.push(`FAIL ${label}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n.replace(/\W+/g, '-')}`).catch(() => {}); }
  };

  await step('prototype mummy fight on the crypt map', async () => {
    await page.goto(`${url}?mode=battle&fight=mummy&seed=20261215`);
    await idle(); await page.waitForTimeout(500);
    const name = await ev('window.__proto.battle.map.name');
    if (name !== 'Gravewatch Crypt') throw new Error(`map ${name}`);
    await shot('00-prototype-crypt');
  });

  let started = false;
  await step('new game with the suggested party', async () => {
    await page.goto(`${url}?seed=20261215`);
    for (const id of ['title-new', 'newparty-custom', 'newparty-suggested', 'newparty-start', 'prologue-skip', 'classes-suggested', 'classes-next', 'classes-done']) await tap(id);
    await page.waitForTimeout(800);
    started = true;
  });

  for (const [i, f] of FIGHTS.entries()) {
    if (!started) break;
    await step(`${f.id} opens on ${f.map}`, async () => {
      await ev(`window.__eldoria.battle(${JSON.stringify(f.id)})`);
      await page.waitForFunction(() => window.__eldoria.mode === 'battle', null, { timeout: 15000 });
      await page.waitForFunction((m) => window.__proto?.battle?.map?.name === m && window.__proto.isIdle(), f.map, { timeout: 30000 })
        .catch(async () => { throw new Error(`map ${await ev('window.__proto?.battle?.map?.name ?? null')}`); });
      await page.waitForTimeout(600);
      await shot(`${String(i + 1).padStart(2, '0')}-${f.id}`);
      const o = await ev('window.__eldoria.finishBattle()');
      if (f.mustWin && o !== 'haterades') throw new Error(`outcome ${o}`);
      await page.waitForTimeout(800);
      // Close the result so the field (or the end of the run) is back before the next fight.
      for (let k = 0; k < 4 && (await page.locator('[data-testid="result-ok"]').count()); k++) { await tap('result-ok'); await page.waitForTimeout(400); }
      if (f.mustWin) { await ev('window.__eldoria.rest()'); if (await page.locator('[data-testid="camp-ok"]').count()) await tap('camp-ok'); }
    });
  }

  if (errs.length) { failed = true; steps.push(`FAIL ${screen.name}: page errors\n  ${errs.join('\n  ')}`); }
  await ctx.close();
}

await browser.close();
console.log(steps.join('\n'));
if (failed) process.exit(1);
