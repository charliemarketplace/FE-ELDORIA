// Headless check of the spell picker (decision D-286) at phone size (390x844): the default squad's sorcerer in the
// first fight. A on the hero, then Spellbook, opens the spellbook (no hold, D-289); tabs, Max dmg sort, school filter
// and stars; a pick goes back to the forecast with the ring row; a tap on L steps the action; the stars are saved.
// Build, run 'npx vite preview', then: node scripts/browser-spellbook.mjs http://localhost:4173/ shots/spellbook
// Set CHROMIUM_PATH to use a Chromium binary instead of Playwright's own download.
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots/spellbook'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await prepareContext(ctx);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
const steps = [];
let failed = false;
const shot = (n) => page.screenshot({ path: `${out}/phone-${n}.png` });
const step = async (n, fn) => {
  try { await fn(); steps.push(`ok   ${n}`); } catch (e) { failed = true; steps.push(`FAIL ${n}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n.replace(/\W+/g, '-')}`).catch(() => {}); }
};
const q = (id) => page.locator(`[data-testid="${id}"]`).first();
const tap = (id) => q(id).click({ timeout: 5000 });
const see = (id) => q(id).waitFor({ timeout: 5000 });
const gone = (id) => q(id).waitFor({ state: 'detached', timeout: 5000 });
const ev = (js) => page.evaluate(js);
const expectEq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const heroTurn = () => page.waitForFunction(() => { const p = window.__proto; return !!p && (!!p.battle.outcome() || (!!p.scene.hero() && p.isIdle())); }, null, { timeout: 30000 });
const rows = () => ev(`[...document.querySelectorAll('[data-testid="book-list"] [data-testid^="book-row-"]')].map((e) => e.dataset.testid.slice(9))`);
const actLabel = () => ev('window.__proto.label("act")');
// A tap on a pad button, as a finger does.
const padTap = async (id) => {
  const b = await page.locator(`.gba-pad [data-testid="${id}"]`).first().boundingBox();
  if (!b) throw new Error(`${id} has no box`);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(200);
};
// The cross walks the cursor onto the hero; A opens the hero menu; the cross moves to Spellbook; A opens the book.
const bookByPad = async () => {
  const at = () => ev('(() => { const s = window.__proto.scene; const u = s.hero(); return { c: s.cursorAt ?? u.pos, h: u.pos, menu: s.menu ? s.menu.items.map((i) => i.id) : null, sel: s.menu ? s.menu.items[s.menu.sel].id : null }; })()');
  for (let i = 0; i < 40; i++) {
    const { c, h } = await at();
    if (c.x === h.x && c.y === h.y) break;
    await padTap(c.x !== h.x ? (c.x < h.x ? 'pad-right' : 'pad-left') : (c.y < h.y ? 'pad-down' : 'pad-up'));
  }
  await padTap('btn-a');
  let m = await at();
  if (!m.menu || !m.menu.includes('book')) throw new Error(`no Spellbook in the hero menu: ${JSON.stringify(m)}`);
  for (let i = 0; i < 10 && m.sel !== 'book'; i++) { await padTap('pad-down'); m = await at(); }
  await padTap('btn-a');
};
// What is on screen, for a failure message.
const state = () => ev(`(() => { const s = window.__proto.scene; return { book: !!document.querySelector('[data-testid="spellbook"]'),
  window: [...document.querySelectorAll('#ui > .dlg, #ui > .scrim')].map((e) => e.className + ': ' + (e.textContent ?? '').slice(0, 60)),
  hero: s.hero()?.name ?? null, idle: window.__proto.isIdle(), menu: !!s.menu, mode: s.mode }; })()`);
// Close any tip window over the fight, as a player would, so the pad acts.
const closeWindows = async () => {
  for (let i = 0; i < 5 && (await page.locator('.win-close').count()); i++) await page.locator('.win-close').last().click();
};
let who = '';
let idx = -1;
const prefs = () => ev(`window.__eldoria.session.state.party.members[${idx}].spellPicker ?? null`);

await step('new game with the default squad, then the first fight', async () => {
  await page.goto(`${url}?seed=7`); await ev('localStorage.clear()'); await page.reload(); await see('title');
  await tap('title-new'); await tap('newparty-default'); await page.waitForTimeout(1200);
  await ev('window.__eldoria.battle("gravewatch_ford")'); await page.waitForTimeout(1500);
  await heroTurn();
});
await step("to a caster's turn", async () => {
  for (let i = 0; i < 8; i++) {
    const s = await ev('(() => { const u = window.__proto.scene.hero(); return u ? { name: u.name, spells: (u.spells ?? []).filter((x) => !x.potion).length } : null; })()');
    if (s && s.spells) { who = s.name; break; }
    if (await ev('!!window.__proto.battle.outcome()')) throw new Error('the fight ended first');
    await ev('window.__proto.command("end")'); await page.waitForTimeout(400); await heroTurn();
  }
  if (!who) throw new Error('no caster turn in 8 tries');
  idx = await ev(`window.__eldoria.session.state.party.members.findIndex((m) => ${JSON.stringify(who)}.startsWith(m.name))`);
  if (idx < 0) throw new Error(`${who} is not in the party`);
  expectEq('no prefs yet', await prefs(), null);
  await shot('01-caster-turn');
});
await step('A on the hero, then Spellbook: the book opens on the starred tab, and the action does not step', async () => {
  await closeWindows();
  const s0 = await state();
  if (s0.window.length) throw new Error(`a window covers the fight: ${JSON.stringify(s0)}`);
  const before = await actLabel();
  await bookByPad();
  try { await see('spellbook'); } catch { throw new Error(`no spellbook from the hero menu: ${JSON.stringify(await state())}`); }
  expectEq('action after opening the book', await actLabel(), before);
  await see('book-tab-star'); await see('book-tab-all'); await see('book-tab-1');
  const r = await rows();
  for (const id of ['grease', 'magicMissile']) if (!r.includes(id)) throw new Error(`starred tab lacks ${id} (${r.join(',')})`);
  const box = await q('spellbook').boundingBox();
  if (!box || box.x < 0 || box.y < 0 || box.x + box.width > 391 || box.y + box.height > 845) throw new Error(`the book is off screen: ${JSON.stringify(box)}`);
  if (box.height < 220) throw new Error(`the book is too short: ${box.height}`);
  const star = await q('book-star-magicMissile').boundingBox();
  if (!star || star.width < 43 || star.height < 43) throw new Error(`star tap target ${JSON.stringify(star)}`);
  await shot('02-book-starred');
});
await step('All tab: Max dmg first, Magic Missile on top with 10 against the target or as printed', async () => {
  await tap('book-tab-all');
  const r = await rows();
  expectEq('first row', r[0], 'magicMissile');
  const sort = await q('book-sort').innerText();
  if (!/Max dmg/.test(sort)) throw new Error(`sort chip reads ${sort}`);
  const row = await q('book-row-magicMissile').innerText();
  if (!/10/.test(row)) throw new Error(`Magic Missile row: ${row}`);
  await shot('03-book-all');
});
await step('sort cycles; school filter narrows the list and the summary chip clears it', async () => {
  await tap('book-sort');
  if (!/Level/.test(await q('book-sort').innerText())) throw new Error('sort did not move to Level');
  await tap('book-school'); await see('book-grid'); await shot('04-school-grid');
  await tap('book-school-evo'); await tap('book-grid-done'); await gone('book-grid');
  expectEq('Evocation only', await rows(), ['magicMissile']);
  await see('book-summary'); await shot('05-filtered');
  await tap('book-summary');
  if ((await rows()).length < 2) throw new Error('the filter did not clear');
  const p = await prefs();
  if (!p || p.sort !== 'level') throw new Error(`prefs not saved: ${JSON.stringify(p)}`);
});
await step('unstar Grease: saved with the hero, and off the starred tab', async () => {
  await tap('book-star-grease');
  const p = await prefs();
  if (!p || !Array.isArray(p.stars) || p.stars.includes('grease') || !p.stars.includes('magicMissile')) throw new Error(`stars ${JSON.stringify(p)}`);
  await tap('book-tab-star');
  if ((await rows()).includes('grease')) throw new Error('Grease still on the starred tab');
});
await step('pick Magic Missile: the book closes, the spell is in hand, the ring row shows', async () => {
  await tap('book-pick-magicMissile'); await gone('spellbook');
  const lab = await actLabel();
  if (!/Magic Missile/.test(lab)) throw new Error(`action reads ${lab}`);
  await see('ring-row');
  const ring = await q('ring-name').innerText();
  if (!/Magic Missile/.test(ring)) throw new Error(`ring row reads ${ring}`);
  const rb = await q('ring-row').boundingBox();
  if (!rb || rb.x < 0 || rb.x + rb.width > 391) throw new Error(`ring row off screen ${JSON.stringify(rb)}`);
  await shot('06-ring-row');
});
await step('the ring row arrows and a tap on L step the action; Grease is off the ring', async () => {
  const seen = new Set([await actLabel()]);
  for (let i = 0; i < 6; i++) { await page.touchscreen.tap(...(await (async () => { const b = await q('btn-l').boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; })())); await page.waitForTimeout(150); seen.add(await actLabel()); }
  if (seen.size < 2) throw new Error('a tap on L did not step the action');
  if ([...seen].some((s) => /Grease/.test(s))) throw new Error(`Grease is still on L: ${[...seen].join(' | ')}`);
  if (await q('spellbook').count()) throw new Error('a tap on L opened the book');
});
await step('keyboard: B opens the book, Esc closes it', async () => {
  await closeWindows();
  await page.keyboard.press('b'); await see('spellbook');
  await page.keyboard.press('Escape'); await gone('spellbook');
  await shot('07-closed');
});
await step('no page errors', async () => { if (errors.length) throw new Error(errors.slice(0, 3).join(' | ')); });

console.log(`spell picker (${who || 'no caster'}):`);
for (const s of steps) console.log(s);
await browser.close();
process.exit(failed ? 1 : 0);
