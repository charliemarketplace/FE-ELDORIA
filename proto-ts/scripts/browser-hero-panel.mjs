// The battle info panel (the hero panel) stays in full view on five screens (D-320).
// For each screen: new game with the suggested party, open the Tutorial Arena and start wave 1. On the 390 x 844 phone
// also start the Gravewatch Ford story fight. Checks, in css px:
//   - the canvas is inside the window (top >= 0, bottom <= window height);
//   - on a portrait phone with the pad deck: the info panel's bottom, and the bottom of the "Left this turn" line,
//     are at or above the deck's top edge;
//   - no page errors.
// A last step on the 390 x 844 phone puts back the old canvas box (100vh, with 56 px more as a phone's address bar
// gives) and checks that the deck then covers the panel, so the check can see the fault it guards against.
// PRINT_SHOTS=1 also prints each screenshot to the log as JPEG base64 lines ("SHOT <name> <i>/<n> <data>"), for a
// reader who cannot download the screenshot artifact.
// Usage: node scripts/browser-hero-panel.mjs <url> <outdir>   (CHROMIUM_PATH optional, as in the other scripts)
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots/hero-panel'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });

const SCREENS = [
  { name: 'p360x640', width: 360, height: 640, phone: true },
  { name: 'p390x844', width: 390, height: 844, phone: true, story: true, oldBox: true },
  { name: 'p412x915', width: 412, height: 915, phone: true },
  { name: 'l844x390', width: 844, height: 390, phone: true },
  { name: 'desktop', width: 1280, height: 800, phone: false },
];

const steps = [];
let failed = false;

const printShot = async (page, name) => {
  if (!process.env.PRINT_SHOTS) return;
  const b64 = (await page.screenshot({ type: 'jpeg', quality: 70 })).toString('base64');
  const size = 60000;
  const n = Math.ceil(b64.length / size);
  for (let i = 0; i < n; i++) console.log(`SHOT ${name} ${i + 1}/${n} ${b64.slice(i * size, (i + 1) * size)}`);
};

// Where the canvas, the info panel, the budget line and the deck are, in css px.
const measure = (page) => page.evaluate(() => {
  const g = window.__eldoria.game;
  const sc = g.scene.getScene('battle');
  const L = sc.L;
  const c = g.canvas.getBoundingClientRect();
  const s = c.height / L.h;
  const pad = document.querySelector('#ui > .gba-pad.deck');
  const padTop = pad && getComputedStyle(pad).display !== 'none' ? pad.getBoundingClientRect().top : null;
  const bud = sc.ui.budget;
  // HUD texts sit at HUD_Y (10000) and up in the HUD camera, which is drawn at L.hud.
  const budBottom = c.top + (L.hud.y + (bud.y - 10000) + bud.height) * s;
  return {
    kind: L.kind, deck: L.deck ?? 0, vw: innerWidth, vh: innerHeight,
    top: c.top, bottom: c.bottom, hudBottom: c.top + (L.hud.y + L.hud.h) * s,
    padTop, budget: bud.text, budBottom,
  };
});

const fmt = (m) => `${m.kind}${m.deck ? ` deck ${m.deck}` : ''}, canvas ${Math.round(m.top)}-${Math.round(m.bottom)} of ${m.vh}, panel bottom ${Math.round(m.hudBottom)}` +
  (m.padTop !== null ? `, deck top ${Math.round(m.padTop)}` : '') + (m.budget ? `, "${m.budget}" bottom ${Math.round(m.budBottom)}` : '');

const checkPanel = (m) => {
  if (m.top < -1 || m.bottom > m.vh + 1) throw new Error(`canvas outside the window: ${fmt(m)}`);
  if (m.hudBottom > m.vh + 1) throw new Error(`panel below the window: ${fmt(m)}`);
  if (m.kind === 'portrait' && m.deck) {
    if (m.padTop === null) throw new Error('portrait fight without the pad deck');
    if (m.hudBottom > m.padTop + 1) throw new Error(`deck covers the panel: ${fmt(m)}`);
    if (m.budget && m.budBottom > m.padTop + 1) throw new Error(`deck covers the budget line: ${fmt(m)}`);
  }
};

for (const sz of SCREENS) {
  if (failed) { steps.push(`skip ${sz.name}`); continue; }
  const ctx = await browser.newContext({ viewport: { width: sz.width, height: sz.height }, isMobile: sz.phone, hasTouch: sz.phone, deviceScaleFactor: sz.phone ? 2 : 1 });
  await prepareContext(ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
  // As browser-walk.mjs presses: wait for the control, then a touch tap on a phone or a click on a desktop.
  const tap = async (id) => {
    const loc = page.locator(`[data-testid="${id}"]`).first();
    await loc.waitFor({ timeout: 6000 });
    try {
      if (sz.phone) await loc.tap({ timeout: 4000 }); else await loc.click({ timeout: 4000 });
    } catch (e) {
      throw new Error(`${id}: ${String(e.message).split('\n').slice(0, 6).join(' / ')}`);
    }
  };
  const see = (id, timeout = 5000) => page.locator(`[data-testid="${id}"]`).first().waitFor({ timeout });
  const ev = (js) => page.evaluate(js);
  const mode = () => ev('window.__eldoria.mode');
  const shot = async (n) => {
    await page.screenshot({ path: `${out}/${sz.name}-${n}.png` });
    await printShot(page, `${sz.name}-${n}`);
  };
  const step = async (n, fn) => {
    if (failed) { steps.push(`skip ${sz.name}: ${n}`); return; }
    try { const note = await fn(); steps.push(`ok   ${sz.name}: ${n}${note ? ` (${note})` : ''}`); } catch (e) { failed = true; steps.push(`FAIL ${sz.name}: ${n}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n.replace(/\W+/g, '-')}`).catch(() => {}); }
  };

  await step('new game with the suggested party', async () => {
    await page.goto(`${url}?seed=7`); await see('title');
    await tap('title-new'); await tap('newparty-custom'); await tap('newparty-suggested'); await tap('newparty-start'); await tap('prologue-skip'); await tap('classes-suggested'); await tap('classes-next'); await tap('classes-done');
    await page.waitForTimeout(800);
    if ((await mode()) !== 'field') throw new Error('mode ' + (await mode()));
  });
  await step('arena wave 1: the info panel is in full view', async () => {
    await ev('window.__eldoria.openArena()'); await see('arena-fight');
    await tap('arena-fight'); await page.waitForTimeout(1800);
    if ((await mode()) !== 'battle') throw new Error('mode ' + (await mode()));
    const m = await measure(page);
    await shot('arena');
    checkPanel(m);
    return fmt(m);
  });
  if (sz.story) {
    await step('story fight (Gravewatch Ford): the info panel is in full view', async () => {
      await ev('window.__eldoria.finishBattle()'); await see('arena-result', 8000); await page.waitForTimeout(300);
      await tap('arena-leave'); await page.waitForTimeout(800);
      await ev('window.__eldoria.battle("gravewatch_ford")'); await page.waitForTimeout(1800);
      if ((await mode()) !== 'battle') throw new Error('mode ' + (await mode()));
      const m = await measure(page);
      await shot('story');
      checkPanel(m);
      return fmt(m);
    });
  }
  if (sz.oldBox) {
    await step('the old 100vh canvas box with an address bar: the deck covers the panel (the check sees it)', async () => {
      await ev(`(() => { const g = document.getElementById('game'); g.style.position = 'static'; g.style.inset = 'auto'; g.style.width = '100vw'; g.style.height = 'calc(100vh + 56px)'; window.dispatchEvent(new Event('resize')); })()`);
      await page.waitForTimeout(800);
      const m = await measure(page);
      await shot('old-box');
      if (m.padTop === null || m.hudBottom <= m.padTop + 1) throw new Error(`the old box should push the panel under the deck: ${fmt(m)}`);
      const note = `covered by ${Math.round(m.hudBottom - m.padTop)} px: ${fmt(m)}`;
      await ev(`(() => { const g = document.getElementById('game'); for (const k of ['position', 'inset', 'width', 'height']) g.style.removeProperty(k); window.dispatchEvent(new Event('resize')); })()`);
      await page.waitForTimeout(800);
      checkPanel(await measure(page));
      return note;
    });
  }
  await step('no page errors', async () => { if (errs.length) throw new Error(errs.slice(0, 3).join(' | ')); });
  await ctx.close();
}

console.log(steps.join('\n'));
await browser.close();
if (failed) process.exit(1);
