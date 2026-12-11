// Headless check of the market duel: story scene, duel terms, battle, result. Usage: node scripts/browser-duel.mjs <outdir> [url]
import { chromium } from 'playwright';
const out = process.argv[2] ?? 'screenshots';
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const tap = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: 4000 });
await page.goto((process.argv[3] ?? 'http://localhost:4173/') + '?seed=11');
await tap('title-new'); await tap('newparty-custom'); await tap('newparty-suggested'); await tap('newparty-start'); await tap('prologue-skip'); await tap('classes-suggested'); await tap('classes-next'); await tap('classes-done');
await page.waitForTimeout(500);
await page.evaluate(() => { window.__eldoria.session.state.story.flags.theodogre_case = 'witnessed'; window.__eldoria.cutscene('zone_of_truth'); });
await page.waitForTimeout(300); await page.screenshot({ path: `${out}/phone-20-cutscene.png` });
for (let i = 0; i < 40; i++) {
  if (await page.locator('[data-testid^="cutscene-choice-"]').count()) break;
  if (!(await page.locator('[data-testid="cutscene"]').count())) break;
  await page.locator('[data-testid="cutscene-box"]').click(); await page.waitForTimeout(60);
}
await page.screenshot({ path: `${out}/phone-21-duel-terms.png` });
const opts = await page.locator('[data-testid^="cutscene-choice-"]').evaluateAll((els) => els.map((e) => e.dataset.testid + ': ' + e.textContent));
console.log('choices', opts);
await page.locator('[data-testid^="cutscene-choice-"]').first().click();
await page.waitForTimeout(1500);
console.log('errs so far', errs); console.log('mode', await page.evaluate(() => window.__eldoria.mode));
await page.screenshot({ path: `${out}/phone-22-duel.png` });
const o = await page.evaluate(() => window.__eldoria.finishBattle());
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/phone-23-duel-result.png` });
console.log('outcome', o, 'duel_result', await page.evaluate(() => window.__eldoria.session.state.story.flags.duel_result));
console.log('result text', await page.locator('[data-testid="battle-result"]').innerText());
console.log('errors', errs);
const duelResult = await page.evaluate(() => window.__eldoria.session.state.story.flags.duel_result);
if (errs.length || !duelResult || duelResult === 'none') process.exitCode = 1;
await browser.close();
