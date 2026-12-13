// Headless check of the default squad (decision D-281) at phone size (390x844): New game, then the quick-start card,
// starts in the market with Puncho, Frieren, Fern and Clerico as your own party (no training, no class screens),
// through a fight and a level-up in the Party window.
// Build, run 'npx vite preview', then: node scripts/browser-default-squad.mjs http://localhost:4173/ shots/squad
// Set CHROMIUM_PATH to use a Chromium binary instead of Playwright's own download.
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots/squad'] = process.argv.slice(2);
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
const tap = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: 5000 });
const see = (id) => page.locator(`[data-testid="${id}"]`).first().waitFor({ timeout: 5000 });
const ev = (js) => page.evaluate(js);
const expectEq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const NAMES = ['Puncho', 'Frieren', 'Fern', 'Clerico'];

await step('title', async () => { await page.goto(`${url}?seed=7`); await ev('localStorage.clear()'); await page.reload(); await see('title'); });
await step('new game: the quick-start card comes first', async () => {
  await tap('title-new'); await see('newparty-default'); await see('newparty-custom'); await see('newparty-haterades');
  const first = await ev(`document.querySelector('[data-testid="newparty"] .ch-cards .ch-card')?.getAttribute('data-testid')`);
  expectEq('first card', first, 'newparty-default');
  const text = await page.locator('[data-testid="newparty-default"]').innerText();
  for (const n of NAMES) if (!text.includes(n)) throw new Error(`card does not name ${n}`);
  await shot('01-choose');
});
await step('one tap starts the game in the market with the four heroes', async () => {
  await tap('newparty-default'); await page.waitForTimeout(1200);
  expectEq('mode', await ev('window.__eldoria.mode'), 'field');
  const s = await ev(`(() => { const st = window.__eldoria.session.state; return {
    mode: st.party.mode, names: st.party.members.map((m) => m.name), classes: st.party.members.map((m) => m.cls),
    levels: st.party.members.map((m) => m.level), feats: st.party.members.map((m) => m.feats), full: st.party.members.map((m) => m.hp > 0),
    prologue: !!st.prologue, tutorial: st.tutorial.status, map: st.world.map, tags: st.story.party, log: st.log } })()`);
  expectEq('party mode', s.mode, 'custom');
  expectEq('names', s.names, NAMES);
  expectEq('classes', s.classes, ['fighter', 'sorcerer', 'sorcerer', 'cleric']);
  expectEq('levels', s.levels, [3, 3, 3, 3]);
  expectEq('feats', s.feats, [
    ['Weapon Focus (longsword)', 'Power Attack', 'Improved Initiative', 'Combat Reflexes', 'Point Blank Shot'],
    ['Improved Initiative', 'Combat Casting'], ['Improved Initiative', 'Toughness', 'Combat Casting'], ['Improved Initiative', 'Power Attack']]);
  expectEq('no opening left', s.prologue, false);
  expectEq('tutorial', s.tutorial, 'off');
  expectEq('map', s.map, 'eldoria_market');
  if (!s.tags.includes('mode:custom') || s.tags.includes('mode:haterades')) throw new Error(`story party tags ${s.tags.join(',')}`);
  expectEq('log', s.log, ['The party sets out: Puncho, Frieren, Fern, Clerico.']);
  const windows = await page.locator('[data-testid="prologue-hints"], [data-testid="classes-suggested"], [data-testid="tutorial-yes"]').count();
  expectEq('no opening or tutorial windows', windows, 0);
  const saved = await ev(`JSON.parse(localStorage.getItem('fe-eldoria:save:auto')).state.party.members.map((m) => m.name)`);
  expectEq('autosave party', saved, NAMES);
  await shot('02-market');
});
await step('first fight: the four heroes fight it and win', async () => {
  await ev('window.__eldoria.battle("gravewatch_ford")'); await page.waitForTimeout(1500);
  expectEq('mode', await ev('window.__eldoria.mode'), 'battle');
  const side = await ev(`window.__proto.battle.units.filter((u) => u.side === 'haterades').map((u) => u.name)`);
  for (const n of NAMES) if (!side.some((x) => x.startsWith(n))) throw new Error(`${n} is not in the fight (${side.join(', ')})`);
  await shot('03-fight');
  let won = false;
  for (let t = 0; t < 12 && !won; t++) {
    const o = await ev('window.__eldoria.finishBattle()');
    await see('battle-result');
    won = o === 'haterades';
    if (!won) { await tap('result-ok'); await page.waitForTimeout(300); await ev('window.__eldoria.rest()'); await tap('camp-ok'); await page.waitForTimeout(300); await ev('window.__eldoria.battle("gravewatch_ford")'); await page.waitForTimeout(1200); }
  }
  if (!won) throw new Error('no win in 12 tries');
  await shot('04-result');
  await tap('result-ok'); await page.waitForTimeout(600);
  expectEq('back on the field', await ev('window.__eldoria.mode'), 'field');
});
await step('level-up: Puncho to level 4 in the Party window', async () => {
  // The test gives Puncho the XP for level 4; the level-up itself is the player's own screen.
  await ev(`window.__eldoria.session.update((s) => { s.party.members[0].xp = Math.max(s.party.members[0].xp, 6000); })`);
  await ev('window.__eldoria.menu()'); await tap('menu-party'); await see('party-list');
  await tap('party-member-hero-puncho'); await tap('party-levelup'); await see('party-level-panel');
  await page.locator('[data-testid="party-level-ability"]').selectOption('str');
  await tap('party-level-feat-open'); await tap('party-level-feat-cleave');
  await shot('05-level-up');
  await tap('party-level-confirm'); await page.waitForTimeout(400);
  const p = await ev(`(() => { const m = window.__eldoria.session.state.party.members[0]; return { level: m.level, str: m.base.str, feats: m.feats }; })()`);
  expectEq('Puncho after level-up', p, { level: 4, str: 17, feats: ['Weapon Focus (longsword)', 'Power Attack', 'Improved Initiative', 'Combat Reflexes', 'Point Blank Shot', 'Cleave'] });
  await shot('06-level-4');
});
await step('no page errors', async () => { if (errors.length) throw new Error(errors.join(' | ')); });

console.log(steps.join('\n'));
await browser.close();
console.log(failed ? 'FAILED' : 'ALL PASS');
process.exit(failed ? 1 : 0);
