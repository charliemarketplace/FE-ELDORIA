// Headless check of the built game at phone and desktop size. Build, run 'npx vite preview', then: node scripts/browser-smoke.mjs http://localhost:4173/ screenshots
// Set CHROMIUM_PATH to use a Chromium binary instead of Playwright's own download.
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });
const sizes = [{ name: 'phone', w: 390, h: 844, mobile: true }, { name: 'desktop', w: 1280, h: 800, mobile: false }];
const report = [];
for (const sz of sizes) {
  const ctx = await browser.newContext({ viewport: { width: sz.w, height: sz.h }, isMobile: sz.mobile, hasTouch: sz.mobile, deviceScaleFactor: sz.mobile ? 2 : 1 });
  await prepareContext(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const steps = [];
  const shot = async (n) => page.screenshot({ path: `${out}/${sz.name}-${n}.png` });
  const step = async (n, fn) => {
    try { await fn(); steps.push(`ok   ${n}`); } catch (e) { steps.push(`FAIL ${n}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n}`).catch(() => {}); }
  };
  const tap = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: 4000 });
  const see = (id) => page.locator(`[data-testid="${id}"]`).first().waitFor({ timeout: 4000 });
  const closeTop = async () => { const b = page.locator('.win-close').last(); if (await b.count()) await b.click(); };
  const ev = (js) => page.evaluate(js);
  await step('load page', async () => { await page.goto(`${url}?seed=7`); await see('title'); await page.waitForTimeout(600); await shot('01-title'); });
  await step('new game', async () => { await tap('title-new'); await tap('newparty-custom'); await see('newparty-suggested'); await shot('02-new-party'); });
  await step('suggested party', async () => { await tap('newparty-suggested'); await page.waitForTimeout(300); await shot('03-party-picked'); await tap('newparty-start'); });
  await step('training asked', async () => { await see('prologue-skip'); await shot('04-training-ask'); await tap('prologue-skip'); });
  await step('classes', async () => { await tap('classes-suggested'); await tap('classes-next'); await tap('classes-done'); await page.waitForTimeout(800); await shot('05-field'); });
  await step('field running', async () => { const m = await ev('window.__eldoria.mode'); if (m !== 'field') throw new Error(`mode ${m}`); });
  await step('walk', async () => {
    const before = await ev('JSON.stringify(window.__eldoria.session.state.world)');
    for (const k of ['ArrowUp', 'ArrowUp', 'ArrowLeft']) { await page.keyboard.down(k); await page.waitForTimeout(260); await page.keyboard.up(k); await page.waitForTimeout(120); }
    const after = await ev('JSON.stringify(window.__eldoria.session.state.world)');
    if (before === after) throw new Error('did not move: ' + after);
    await shot('06-walked');
  });
  await step('talk to Veras', async () => { await ev('window.__eldoria.talk("veras")'); await see('dialogue'); await page.waitForTimeout(700); await shot('07-dialogue'); });
  await step('close dialogue', async () => {
    for (let i = 0; i < 12 && await page.locator('[data-testid="dialogue"]').count(); i++) {
      const opts = page.locator('[data-testid="dialogue-options"] button');
      if (await opts.count()) await opts.last().click(); else await page.locator('[data-testid="dialogue-box"]').click();
      await page.waitForTimeout(250);
    }
    await closeTop();
  });
  await step('menu', async () => { await page.locator('.scrim, .dlg').count().then(async (n) => { while (await page.locator('.win-close').count()) await page.locator('.win-close').last().click(); }); await ev('window.__eldoria.menu()'); await see('menu-tiles'); await shot('08-menu'); });
  await step('party sheet', async () => { await tap('menu-party'); await page.waitForTimeout(300); await shot('09-party'); await closeTop(); });
  await step('encyclopedia', async () => { await tap('menu-codex'); await page.waitForTimeout(300); await shot('10-codex'); });
  await step('encyclopedia fight clip', async () => {
    // A rule page with a fight clip: the clip fits the screen, and Next moves the caption on.
    try {
      await page.locator('[data-testid="codex-search"]').fill('Flanking');
      await tap('codex-item-rule.flanking');
      await see('codex-clip');
      const fits = async (what) => {
        const vp = page.viewportSize();
        const b = await page.locator('[data-testid="codex-clip-stage"]').boundingBox();
        if (!b || b.width > vp.width || b.height > vp.height * 0.7) throw new Error(`${what}: clip ${JSON.stringify(b)} does not fit ${vp.width}x${vp.height}`);
      };
      await fits(sz.name);
      const capSel = '[data-testid="codex-clip-caption"]';
      await page.waitForFunction((sel) => document.querySelector(sel)?.textContent, capSel, { timeout: 3000 });
      await tap('codex-clip-play');
      const before = await page.locator(capSel).textContent();
      await tap('codex-clip-next');
      await page.waitForFunction(([sel, b]) => document.querySelector(sel)?.textContent !== b, [capSel, before], { timeout: 3000 })
        .catch(() => { throw new Error('Next did not change the caption'); });
      await shot('10b-codex-clip');
      if (sz.mobile) {
        await page.setViewportSize({ width: sz.h, height: sz.w });
        await page.waitForTimeout(200);
        await fits('phone landscape');
        await shot('10c-codex-clip-landscape');
      }
    } finally {
      await page.setViewportSize({ width: sz.w, height: sz.h });
      await closeTop();
    }
  });
  await step('journal', async () => { await tap('menu-journal'); await page.waitForTimeout(300); await shot('11-journal'); await closeTop(); });
  await step('settings', async () => { await tap('menu-settings'); await page.waitForTimeout(300); await shot('12-settings'); await closeTop(); });
  await step('save to slot 1', async () => { await tap('menu-save'); await page.waitForTimeout(300); await tap('slot-slot1-save'); await page.waitForTimeout(300); const y = page.locator('[data-testid$="-yes"]'); if (await y.count()) await y.first().click(); await page.waitForTimeout(300); await shot('13-saved'); await closeTop(); });
  await step('close menu', async () => { while (await page.locator('.win-close').count()) await page.locator('.win-close').last().click(); await page.waitForTimeout(200); const p = await ev('window.__eldoria.game.scene.getScene("world").isPaused'); if (p) throw new Error('field still paused after closing every window'); });
  await step('shop', async () => { await ev('window.__eldoria.talk("veras")'); await page.waitForTimeout(200); });
  await step('battle start', async () => {
    while (await page.locator('.win-close').count()) await page.locator('.win-close').last().click();
    while (await page.locator('[data-testid="dialogue"],[data-testid="note"]').count()) { const o = page.locator('.dlg-options button'); if (await o.count()) await o.last().click(); else await page.locator('.dlg-box').first().click(); await page.waitForTimeout(150); }
    await ev('window.__eldoria.battle("gravewatch_ford")'); await page.waitForTimeout(1500);
    const m = await ev('window.__eldoria.mode'); if (m !== 'battle') throw new Error('mode ' + m);
    await shot('14-battle');
  });
  await step('battle tap', async () => { const c = page.locator('canvas'); const bb = await c.boundingBox(); await page.mouse.click(bb.x + bb.width * 0.3, bb.y + bb.height * 0.4); await page.waitForTimeout(500); await shot('15-battle-tap'); });
  await step('battle end', async () => { const o = await ev('window.__eldoria.finishBattle()'); await see('battle-result'); await page.waitForTimeout(300); await shot('16-result'); steps.push(`     outcome ${o}`); await tap('result-ok'); await page.waitForTimeout(400); });
  await step('back in field', async () => { const m = await ev('window.__eldoria.mode'); if (m !== 'field') throw new Error('mode ' + m); const p = await ev('window.__eldoria.game.scene.getScene("world").isPaused'); if (p) throw new Error('field paused after result'); await shot('17-after-battle'); });
  await step('camp rest', async () => { await ev('window.__eldoria.rest()'); await see('camp-ok'); await tap('camp-ok'); });
  await step('quit and continue', async () => { await ev('window.__eldoria.menu()'); await tap('menu-quit'); await page.waitForTimeout(300); const y = page.locator('[data-testid$="-yes"]'); if (await y.count()) await y.first().click(); await see('title-continue'); await shot('18-title-continue'); await tap('title-continue'); await page.waitForTimeout(800); const m = await ev('window.__eldoria.mode'); if (m !== 'field') throw new Error('mode ' + m); await shot('19-continued'); });
  report.push(`== ${sz.name} ${sz.w}x${sz.h}`, ...steps, ...(errors.length ? errors.map((e) => `ERR  ${e}`) : ['no page errors']));
  await ctx.close();
}
await browser.close();
console.log(report.join('\n'));
if (report.some((l) => l.startsWith('FAIL') || l.startsWith('ERR'))) process.exitCode = 1;
