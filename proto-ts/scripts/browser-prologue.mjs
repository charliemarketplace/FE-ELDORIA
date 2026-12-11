// Headless check of the new-game opening (decision D-241) at phone and desktop size: pick figures and names,
// train with the Haterades, reload, choose classes, level up, and start the field with your own party.
// Build, run 'npx vite preview', then: node scripts/browser-prologue.mjs http://localhost:4173/ screenshots
// Set CHROMIUM_PATH to use a Chromium binary instead of Playwright's own download.
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });
const sizes = [{ name: 'phone', w: 390, h: 844, mobile: true }, { name: 'desktop', w: 1280, h: 800, mobile: false }];
let failed = false;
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
    try { await fn(); steps.push(`ok   ${n}`); } catch (e) { failed = true; steps.push(`FAIL ${n}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n.replace(/\W+/g, '-')}`).catch(() => {}); }
  };
  const tap = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: 5000 });
  const see = (id) => page.locator(`[data-testid="${id}"]`).first().waitFor({ timeout: 5000 });
  const ev = (js) => page.evaluate(js);
  const expectEq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };

  await step('title', async () => { await page.goto(`${url}?seed=7`); await ev('localStorage.clear()'); await page.reload(); await see('title'); await page.waitForTimeout(500); await shot('01-title'); });
  await step('new game: two kinds of party', async () => { await tap('title-new'); await see('newparty-custom'); await see('newparty-haterades'); await shot('02-choose'); });
  await step('12 figures to pick from', async () => {
    await tap('newparty-custom'); await see('newparty-figures');
    expectEq('figures', await page.locator('[data-testid^="newparty-figure-"]').count(), 12);
    await shot('03-figures');
  });
  await step('pick a figure and type a name', async () => {
    await tap('newparty-figure-halforc-1');
    await page.locator('[data-testid="newparty-name"]').fill('Tova Ironjaw');
    expectEq('start disabled', await page.locator('[data-testid="newparty-start"]').isDisabled(), true);
    await shot('04-first-hero');
  });
  await step('fill the other three', async () => {
    await tap('newparty-suggested'); await page.waitForTimeout(200);
    expectEq('start enabled', await page.locator('[data-testid="newparty-start"]').isEnabled(), true);
    await shot('05-party');
  });
  await step('training offered with the Haterades', async () => {
    await tap('newparty-start'); await see('prologue-hints');
    const s = await ev('({ mode: window.__eldoria.session.state.party.mode, stage: window.__eldoria.session.state.prologue?.stage, first: window.__eldoria.session.state.prologue?.recruits[0] })');
    expectEq('opening', s, { mode: 'haterades', stage: 'training', first: { name: 'Tova Ironjaw', sprite: 'halforc-1' } });
    await shot('06-training-ask');
  });
  await step('training fight with hints', async () => {
    await tap('prologue-hints'); await page.waitForTimeout(1500);
    expectEq('mode', await ev('window.__eldoria.mode'), 'battle');
    await shot('07-training-battle');
  });
  await step('training ends, class choice next', async () => {
    await ev('window.__eldoria.finishBattle()'); await see('result-ok');
    expectEq('button', (await page.locator('[data-testid="result-ok"]').innerText()).trim(), 'Choose classes');
    await shot('08-training-done');
  });
  await step('reload keeps the opening', async () => {
    await page.reload(); await see('title'); await tap('title-continue'); await see('classes-next');
    expectEq('stage', await ev('window.__eldoria.session.state.prologue?.stage'), 'classes');
  });
  await step('pick classes', async () => {
    await tap('classes-0-barbarian'); await tap('classes-suggested'); await page.waitForTimeout(200);
    await shot('09-classes');
  });
  await step('level up to 3', async () => {
    await tap('classes-next'); await see('classes-done'); await shot('10-level-up');
    await tap('classes-done'); await page.waitForTimeout(1200);
  });
  await step('field with your own party', async () => {
    expectEq('mode', await ev('window.__eldoria.mode'), 'field');
    const p = await ev('(() => { const st = window.__eldoria.session.state; return { mode: st.party.mode, prologue: !!st.prologue, n: st.party.members.length, first: [st.party.members[0].name, st.party.members[0].race, st.party.members[0].cls, st.party.members[0].level, st.party.members[0].look.sprite] }; })()');
    expectEq('party', p, { mode: 'custom', prologue: false, n: 4, first: ['Tova Ironjaw', 'halfOrc', 'barbarian', 3, 'halforc-1'] });
    await page.waitForTimeout(600);
    await shot('11-field');
  });
  await step('party window shows the figures', async () => {
    while (await page.locator('.win-close').count()) await page.locator('.win-close').last().click();
    await ev('window.__eldoria.menu()'); await tap('menu-party'); await page.waitForTimeout(300);
    expectEq('figures shown', await page.locator('img.ch-figure').count() >= 4, true);
    await shot('12-party');
  });
  if (errors.length) { failed = true; steps.push(...errors.map((e) => `ERR  ${e}`)); }
  console.log(`--- ${sz.name} ${sz.w}x${sz.h}\n${steps.join('\n')}`);
  await ctx.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
