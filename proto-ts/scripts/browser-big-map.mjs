// Big battle maps on a phone (D-329, D-330): the water trial (Storm Cavern, 20x14) on 390x844 and 360x640.
// Checks, on each screen:
//   1. the player zooms in, ends the turn, and the next hero turn keeps that zoom;
//   2. the Map button opens the whole-field overview inside the map view; a tap on the exit moves the camera there,
//      keeps the zoom and closes the overview;
//   3. Fit shows the whole map, the button then reads Back, and Back returns to the zoom from before;
//   4. no page errors.
// Usage: node scripts/browser-big-map.mjs <url> <outdir>   (CHROMIUM_PATH optional, as in the other scripts)
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots/big-map'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });

const SCREENS = [
  { name: 'phone-portrait', viewport: { width: 390, height: 844 } },
  { name: 'small-phone-portrait', viewport: { width: 360, height: 640 } },
];
const EXIT = { x: 19, y: 7 }; // src/data/depths.ts STORM_EXIT
const fails = [];
const check = (ok, what) => { console.log(ok ? 'PASS' : 'FAIL', what); if (!ok) fails.push(what); };

for (const screen of SCREENS) {
  const ctx = await browser.newContext({ viewport: screen.viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await prepareContext(ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
  const tap = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: 8000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const cam = () => ev(() => window.__proto.camera());
  const shot = (n) => page.screenshot({ path: `${out}/${screen.name}-${n}.png` });
  const heroTurn = () => page.waitForFunction(() => {
    const p = window.__proto;
    return p && p.isIdle() && !p.battle.outcome() && p.battle.current().side === 'haterades';
  }, null, { timeout: 60000 });
  const at = `${screen.name}:`;
  try {
    await page.goto(`${url}?seed=20261219`);
    for (const id of ['title-new', 'newparty-custom', 'newparty-suggested', 'newparty-start', 'prologue-skip', 'classes-suggested', 'classes-next', 'classes-done']) await tap(id);
    await page.waitForTimeout(600);
    await ev(() => window.__eldoria.battle('storm_cavern'));
    await page.waitForFunction(() => window.__proto?.battle?.map?.name === 'Storm Cavern', null, { timeout: 30000 });
    await heroTurn();
    await page.waitForTimeout(500);
    await shot('01-start');

    // 1. Zoom in, end the turn, and the next hero turn keeps the zoom.
    const c0 = await cam();
    await ev(() => { window.__proto.zoom(1.25); window.__proto.zoom(1.25); });
    const c1 = await cam();
    check(c1.zoom > c0.zoom + 0.01 || c0.zoom >= 2.49, `${at} the zoom buttons zoom in (${c0.zoom.toFixed(2)} -> ${c1.zoom.toFixed(2)})`);
    const first = await ev(() => window.__proto.battle.current().id);
    await ev(() => window.__proto.command('end'));
    await page.waitForFunction((id) => window.__proto.battle.current().id !== id, first, { timeout: 20000 });
    await heroTurn();
    await page.waitForTimeout(500);
    const c2 = await cam();
    check(Math.abs(c2.zoom - c1.zoom) < 0.001, `${at} the next hero turn keeps the zoom (${c1.zoom.toFixed(3)} -> ${c2.zoom.toFixed(3)})`);
    const hero = await ev(() => { const u = window.__proto.battle.current(); return { ...u.pos }; });
    const seen = (c, p) => Math.abs((p.x + 0.5) * c.tile - c.cx) <= c.w / c.zoom / 2 && Math.abs((p.y + 0.5) * c.tile - c.cy) <= c.h / c.zoom / 2;
    check(seen(c2, hero), `${at} the hero whose turn it is is in view (hero ${hero.x},${hero.y}; view center ${Math.round(c2.cx)},${Math.round(c2.cy)}, ${Math.round(c2.w / c2.zoom)}x${Math.round(c2.h / c2.zoom)} world px)`);
    await shot('02-next-turn-zoom-kept');

    // 2. The Map button opens the overview; a tap on the exit moves the camera there and keeps the zoom.
    const btn = await ev(() => window.__proto.buttonToClient('mapView'));
    check(!!btn, `${at} the Map button is on screen`);
    if (btn) await page.touchscreen.tap(btn.x, btn.y);
    else await ev(() => window.__proto.command('mapView'));
    await page.waitForTimeout(300);
    const panel = page.locator('[data-testid="mini-panel"]');
    check(await panel.isVisible(), `${at} the map overview opens`);
    const box = await panel.boundingBox();
    const map = await page.locator('[data-testid="mini-map"]').boundingBox();
    check(!!box && box.x >= 0 && box.y >= 0 && box.x + box.width <= screen.viewport.width && box.y + box.height <= screen.viewport.height,
      `${at} the overview fits the screen (${box && `${Math.round(box.width)}x${Math.round(box.height)} at ${Math.round(box.x)},${Math.round(box.y)}`})`);
    const cell = map ? map.width / 20 : 0;
    check(cell >= 7, `${at} each square of the overview is 7 css px or more (${cell.toFixed(1)})`);
    await shot('03-map-open');
    const tx = map ? map.x + (EXIT.x + 0.5) * cell : 0, ty = map ? map.y + (EXIT.y + 0.5) * cell : 0;
    const under = await ev(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? `${e.tagName}.${e.className}` : 'nothing'; }, [tx, ty]);
    check(/b-mini-map/.test(under), `${at} the overview is the top element where the exit is drawn (${under})`);
    if (map) await page.touchscreen.tap(tx, ty);
    await page.waitForTimeout(400);
    check(!(await panel.count()), `${at} a tap on the overview closes it`);
    const c3 = await cam();
    check(Math.abs(c3.zoom - c2.zoom) < 0.001, `${at} the jump keeps the zoom (${c2.zoom.toFixed(3)} -> ${c3.zoom.toFixed(3)})`);
    check(seen(c3, EXIT), `${at} the exit is in view after the tap`);
    await shot('04-jumped-to-exit');

    // 3. Fit, then Back.
    await ev(() => window.__proto.command('zoomFit'));
    await page.waitForTimeout(300);
    const c4 = await cam();
    check(Math.abs(c4.zoom - c4.fit) < 0.01, `${at} Fit shows the whole map (zoom ${c4.zoom.toFixed(3)}, fit ${c4.fit.toFixed(3)})`);
    check((await ev(() => window.__proto.label('zoomFit'))) === 'Back', `${at} the Fit button then reads Back`);
    await shot('05-fit');
    await ev(() => window.__proto.command('zoomFit'));
    await page.waitForTimeout(300);
    const c5 = await cam();
    check(Math.abs(c5.zoom - c3.zoom) < 0.01, `${at} Back returns to the zoom from before (${c3.zoom.toFixed(3)} -> ${c5.zoom.toFixed(3)})`);
    check((await ev(() => window.__proto.label('zoomFit'))) === 'Fit', `${at} the button reads Fit again`);
  } catch (e) {
    check(false, `${at} ${String(e.message).split('\n')[0]}`);
    await shot('fail').catch(() => {});
  }
  check(errs.length === 0, `${at} no page errors (${errs.join(' / ')})`);
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `FAILED: ${fails.length}` : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
