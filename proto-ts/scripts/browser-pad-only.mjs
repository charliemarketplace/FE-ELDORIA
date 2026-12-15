// Headless check (decision D-289) at phone size (390x844, touch): the game plays by the pad alone. Every input below is
// a tap on a button of the on-screen pad (the cross, A, B, L, R, Start); hooks only set up a fight or end one.
// Title, new party, the game menu, Settings, a fight (hero menu, End turn, the spellbook with its tabs, star, sort and
// school filter), the battle result, the Tutorial Arena, and Quit back to the title.
// Build, run 'npx vite preview', then: node scripts/browser-pad-only.mjs http://localhost:4173/ shots/pad
// Set CHROMIUM_PATH to use a Chromium binary instead of Playwright's own download.
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots/pad'] = process.argv.slice(2);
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
const shot = (n) => page.screenshot({ path: `${out}/pad-${n}.png` });
const step = async (n, fn) => {
  try { await fn(); steps.push(`ok   ${n}`); } catch (e) { failed = true; steps.push(`FAIL ${n}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n.replace(/\W+/g, '-')}`).catch(() => {}); }
};
const q = (id) => page.locator(`[data-testid="${id}"]`).first();
const see = (id) => q(id).waitFor({ timeout: 6000 });
const gone = (id) => q(id).waitFor({ state: 'detached', timeout: 6000 });
const ev = (js) => page.evaluate(js);
const expectEq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };

// The one way in: a finger on a pad button. 'start' is the Start button, whichever layout shows it.
let presses = 0;
const pad = async (name) => {
  const ids = name === 'start' ? ['btn-menu', 'btn-menu-desk'] : name === 'a' || name === 'b' || name === 'l' || name === 'r' ? [`btn-${name}`] : [`pad-${name}`];
  let box = null;
  for (const id of ids) {
    const loc = page.locator(`.gba-pad [data-testid="${id}"]`).first();
    if (await loc.count() && await loc.isVisible()) { box = await loc.boundingBox(); if (box) break; }
  }
  if (!box) throw new Error(`no ${name} button on the pad (pad shown: ${await padShown()})`);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  presses++;
  await page.waitForTimeout(220);
};
const padShown = () => ev(`(() => { const p = document.querySelector('.gba-pad'); if (!p) return false; const r = p.getBoundingClientRect(); return getComputedStyle(p).display !== 'none' && r.height > 40 && r.top < innerHeight; })()`);
const padTop = () => ev(`document.querySelector('.gba-pad').getBoundingClientRect().top`);
const focusId = () => ev('document.activeElement?.dataset?.testid ?? null');
// Move the window cursor to a control with the cross: the arm toward it, one press at a time.
const padTo = async (id) => {
  for (let i = 0; i < 30; i++) {
    if ((await focusId()) === id) return;
    const d = await ev(`(() => {
      const t = document.querySelector('[data-testid="${id}"]');
      if (!t) return 'none';
      const a = document.activeElement;
      if (!a || a === document.body || !a.closest('#ui')) return 'down';
      const ra = a.getBoundingClientRect(), rt = t.getBoundingClientRect();
      const dx = rt.left + rt.width / 2 - (ra.left + ra.width / 2), dy = rt.top + rt.height / 2 - (ra.top + ra.height / 2);
      if (Math.abs(dy) > Math.min(ra.height, rt.height) / 2) return dy > 0 ? 'down' : 'up';
      return dx > 0 ? 'right' : 'left';
    })()`);
    if (d === 'none') throw new Error(`no ${id} on screen`);
    await pad(d);
  }
  throw new Error(`the cross did not reach ${id}; the cursor is on ${await focusId()}`);
};
const windows = () => ev(`[...document.querySelectorAll('#ui > .scrim, #ui > .dlg')].map((e) => e.querySelector('[data-testid]')?.dataset.testid ?? e.className)`);
// Close every window with B, as a thumb would.
const closeAll = async () => {
  for (let i = 0; i < 6 && (await windows()).length; i++) await pad('b');
  if ((await windows()).length) throw new Error(`B did not close ${JSON.stringify(await windows())}`);
};
const heroTurn = () => page.waitForFunction(() => { const p = window.__proto; return !!p && (!!p.battle.outcome() || (!!p.scene.hero() && p.isIdle())); }, null, { timeout: 30000 });
const fight = () => ev(`(() => { const s = window.__proto.scene; const u = s.hero(); return { hero: u ? { name: u.name, x: u.pos.x, y: u.pos.y, spells: (u.spells ?? []).length } : null,
  cur: s.cursorAt, menu: s.menu ? s.menu.items.map((i) => i.id) : null, sel: s.menu ? s.menu.items[s.menu.sel].id : null, book: s.book ? s.book.tab : null }; })()`);
// The cross walks the battle cursor onto the hero's square.
const cursorToHero = async () => {
  for (let i = 0; i < 40; i++) {
    const f = await fight();
    if (!f.hero) throw new Error('no hero turn');
    const c = f.cur ?? { x: f.hero.x, y: f.hero.y };
    if (c.x === f.hero.x && c.y === f.hero.y) return;
    await pad(c.x !== f.hero.x ? (c.x < f.hero.x ? 'right' : 'left') : (c.y < f.hero.y ? 'down' : 'up'));
  }
  throw new Error(`the cursor did not reach the hero: ${JSON.stringify(await fight())}`);
};
// A on the hero opens the hero menu; the cross moves to an item; A takes it.
const heroMenu = async (item) => {
  await cursorToHero();
  await pad('a');
  let f = await fight();
  if (!f.menu) throw new Error(`A on the hero opened no menu: ${JSON.stringify(f)}`);
  if (!f.menu.includes(item)) throw new Error(`no ${item} in the hero menu: ${f.menu.join(', ')}`);
  for (let i = 0; i < 10 && f.sel !== item; i++) { await pad('down'); f = await fight(); }
  expectEq('menu pick', f.sel, item);
  await pad('a');
};
const prefs = (idx) => ev(`JSON.stringify(window.__eldoria.session.state.party.members[${idx}].spellPicker ?? null)`);

await step('title: the pad shows under the menu, and A on New game opens the new party', async () => {
  await page.goto(`${url}?seed=7`); await ev('localStorage.clear()'); await page.reload(); await see('title'); await page.waitForTimeout(500);
  if (!(await padShown())) throw new Error('no pad on the title screen');
  const nb = await q('title-new').boundingBox();
  if (!nb || nb.y + nb.height > (await padTop()) + 1) throw new Error(`New game is under the pad: ${JSON.stringify(nb)}, pad top ${await padTop()}`);
  expectEq('cursor on the title', await focusId(), 'title-new');
  await shot('01-title');
  await pad('a'); await see('newparty-default');
  expectEq('cursor on the new party', await focusId(), 'newparty-default');
});
await step('new party: A takes the quick-start squad to the field', async () => {
  await pad('a'); await page.waitForTimeout(1200);
  expectEq('mode', await ev('window.__eldoria.mode'), 'field');
  if (!(await padShown())) throw new Error('no pad in the field');
});
await step('field: Start opens the game menu, B closes it', async () => {
  await closeAll();
  await pad('start'); await see('menu-tiles');
  await shot('02-menu');
  await pad('b'); await gone('menu-tiles');
});
await step('Settings: the cross and A change a choice, and the cursor stays on it', async () => {
  await pad('start'); await see('menu-tiles');
  await padTo('menu-settings'); await pad('a'); await see('set-uiMode');
  const id = (await ev(`document.querySelector('[data-testid="set-uiMode-simple"]').getAttribute('aria-checked')`)) === 'true' ? 'set-uiMode-informative' : 'set-uiMode-simple';
  await padTo(id); await pad('a');
  expectEq(`${id} checked`, await ev(`document.querySelector('[data-testid="${id}"]').getAttribute('aria-checked')`), 'true');
  expectEq('cursor after A', await focusId(), id);
  await padTo('set-tips-switch');
  const was = await ev(`document.querySelector('[data-testid="set-tips-switch"]').getAttribute('aria-checked')`);
  await pad('a');
  const now = await ev(`document.querySelector('[data-testid="set-tips-switch"]').getAttribute('aria-checked')`);
  if (now === was) throw new Error('A did not flip the Tips switch');
  await pad('a');
  await shot('03-settings');
  await closeAll();
});
let who = '';
let idx = -1;
await step('fight: A on the hero opens the hero menu; End turn from it by the pad', async () => {
  await ev('window.__eldoria.battle("gravewatch_ford")'); await page.waitForTimeout(1500);
  await heroTurn(); await closeAll();
  if (!(await padShown())) throw new Error('no pad in the fight');
  const first = (await fight()).hero.name;
  await heroMenu('end');
  await page.waitForTimeout(400); await heroTurn(); await closeAll();
  const next = await fight();
  if (next.hero && next.hero.name === first && !(await ev('!!window.__proto.battle.outcome()'))) throw new Error(`End turn did not end ${first}'s turn`);
  await shot('04-turn-ended');
});
await step("to a caster's turn, by End turn on the pad", async () => {
  for (let i = 0; i < 8; i++) {
    const f = await fight();
    if (await ev('!!window.__proto.battle.outcome()')) throw new Error('the fight ended first');
    if (f.hero && f.hero.spells) { who = f.hero.name; break; }
    await heroMenu('end'); await page.waitForTimeout(400); await heroTurn(); await closeAll();
  }
  if (!who) throw new Error('no caster turn in 8 tries');
  idx = await ev(`window.__eldoria.session.state.party.members.findIndex((m) => ${JSON.stringify(who)}.startsWith(m.name))`);
  if (idx < 0) throw new Error(`${who} is not in the party`);
});
await step('spellbook: A on the hero, then Spellbook; L and R step the tabs', async () => {
  await heroMenu('book'); await see('spellbook');
  const t0 = (await fight()).book;
  await pad('r');
  const t1 = (await fight()).book;
  if (t1 === t0) throw new Error(`R did not step the tab (${t0})`);
  await pad('l');
  expectEq('tab after L', (await fight()).book, t0);
  await shot('05-book');
});
await step('spellbook: Start opens its menu; Sort, Star and the school filter work by the pad', async () => {
  const p0 = await prefs(idx);
  await pad('start'); await see('book-menu-sort');
  expectEq('cursor in the book menu', await focusId(), 'book-menu-star');
  await shot('06-book-menu');
  await padTo('book-menu-sort'); await pad('a'); await gone('book-menu-sort');
  const p1 = await prefs(idx);
  if (p1 === p0) throw new Error(`Sort did not change the order: ${p1}`);
  await pad('start'); await see('book-menu-star');
  await pad('a'); await gone('book-menu-star');
  if (await ev('!!window.__proto.scene.book?.swap')) await pad('a');
  const p2 = await prefs(idx);
  if (p2 === p1) throw new Error(`Star did not change the stars: ${p2}`);
  await pad('start'); await see('book-menu-school');
  await padTo('book-menu-school'); await pad('a'); await see('book-grid');
  await pad('a');
  await pad('b'); await gone('book-grid');
  await see('book-summary');
  await pad('start'); await see('book-menu-clear');
  await padTo('book-menu-clear'); await pad('a'); await gone('book-summary');
  await shot('07-book-sorted');
});
await step('spellbook: B closes it, and the fight goes on by the pad', async () => {
  await pad('b'); await gone('spellbook');
  expectEq('no window over the fight', await windows(), []);
  await pad('up');
  if (!(await fight()).cur) throw new Error('the cross does not move the cursor after the book');
});
await step('battle result: the pad stays, and A presses Continue', async () => {
  const end = await ev('window.__eldoria.finishBattle()');
  if (!end) throw new Error('the fight did not end');
  await see('result-ok'); await page.waitForTimeout(400);
  if (!(await padShown())) throw new Error('no pad over the battle result');
  const rb = await q('result-ok').boundingBox();
  if (!rb || rb.y + rb.height > (await padTop()) + 1) throw new Error(`Continue is under the pad: ${JSON.stringify(rb)}, pad top ${await padTop()}`);
  await shot('08-result');
  await padTo('result-ok'); await pad('a'); await gone('result-ok');
  await closeAll();
  expectEq('mode', await ev('window.__eldoria.mode'), 'field');
});
await step('Arena: Start, the Arena tile, then Fight wave 1, all by the pad', async () => {
  await pad('start'); await see('menu-tiles');
  await padTo('menu-arena'); await pad('a'); await see('arena-fight');
  await padTo('arena-fight'); await pad('a');
  await page.waitForFunction(() => window.__eldoria.mode === 'battle', null, { timeout: 8000 });
  await heroTurn(); await closeAll();
  await ev('window.__eldoria.finishBattle()'); await page.waitForTimeout(800);
  await shot('09-arena-break');
  // A won wave shows the arena break with Leave; a lost wave shows the Defeat result.
  await page.locator('[data-testid="arena-leave"], [data-testid="result-ok"]').first().waitFor({ timeout: 6000 });
  const leave = (await q('arena-leave').count()) ? 'arena-leave' : 'result-ok';
  await padTo(leave); await pad('a');
  await page.waitForTimeout(600);
  await closeAll();
  expectEq('mode after leaving', await ev('window.__eldoria.mode'), 'field');
});
await step('Quit: the menu, Quit, then Quit in the question; the pad is on the title again', async () => {
  await pad('start'); await see('menu-tiles');
  await padTo('menu-quit'); await pad('a'); await see('confirm-quit-yes');
  await padTo('confirm-quit-yes'); await pad('a'); await see('title'); await page.waitForTimeout(400);
  if (!(await padShown())) throw new Error('no pad on the title after Quit');
  expectEq('cursor on the title', await focusId(), 'title-continue');
  await shot('10-title-again');
});
await step('no page errors', async () => { if (errors.length) throw new Error(errors.slice(0, 3).join(' | ')); });

console.log(`pad only (${who || 'no caster'}, ${presses} pad presses):`);
for (const s of steps) console.log(s);
await browser.close();
process.exit(failed ? 1 : 0);
