// Market bet (the party against Theodogre and the Haterades) with a page reload in the middle: scene, raise_wager
// (make it 150), fight starts, reload, Continue.
// Checks: both sides field a team, Continue goes straight into the fight, no bet dialog, fame added once, a won fight
// ends after an undo, the 150 gp is paid once, XP is given, the result shows.
// Usage: node browser-duel-reload.mjs <outdir> [url]
// Set CHROMIUM_PATH to use a Chromium binary instead of Playwright's own download.
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const out = process.argv[2] ?? 'shots';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await prepareContext(ctx);
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const tap = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: 4000 });
const fails = [];
const check = (ok, what) => { console.log(ok ? 'PASS' : 'FAIL', what); if (!ok) fails.push(what); };
const flags = () => page.evaluate(() => ({ ...window.__eldoria.session.state.story.flags }));

await page.goto((process.argv[3] ?? 'http://localhost:4173/') + '?seed=11');
await tap('title-new'); await tap('newparty-custom'); await tap('newparty-suggested'); await tap('newparty-start'); await tap('prologue-skip'); await tap('classes-suggested'); await tap('classes-next'); await tap('classes-done');
await page.waitForTimeout(500);
await page.evaluate(() => {
  const f = window.__eldoria.session.state.story.flags;
  f.theodogre_case = 'witnessed';
  f.gold = 150;
  window.__eldoria.cutscene('zone_of_truth');
});
for (let i = 0; i < 40; i++) {
  if (await page.locator('[data-testid^="cutscene-choice-"]').count()) break;
  if (!(await page.locator('[data-testid="cutscene"]').count())) break;
  // The answers can appear between the check above and this tap and cover the box: retry the loop.
  await page.locator('[data-testid="cutscene-box"]').click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(60);
}
await page.screenshot({ path: `${out}/reload-01-terms.png` });
const fame0 = (await flags()).fame;
await tap('cutscene-choice-raise_wager');
await page.waitForTimeout(1500);
const f1 = await flags();
check(await page.evaluate(() => window.__eldoria.mode) === 'battle', 'the duel starts after raise_wager');
check(f1.fame === fame0 + 1 && f1.duel_wager === 150, `raise_wager adds fame once (fame ${fame0} -> ${f1.fame}, wager ${f1.duel_wager})`);
const seed1 = await page.evaluate(() => JSON.parse(localStorage.getItem('fe-eldoria:save:auto')).state.pendingBattle);
check(seed1 === 'market_duel', `the autosave holds the duel (pendingBattle ${seed1})`);
const sides = await page.evaluate(() => {
  const b = window.__proto.battle;
  return { heroes: b.units.filter((u) => u.side === 'haterades').length, foes: b.units.filter((u) => u.side === 'monsters').map((u) => u.id) };
});
check(sides.heroes === 4 && sides.foes[0] === 'theodogre' && sides.foes.length >= 2 && sides.foes.slice(1).every((id) => id.startsWith('rival_')),
  `team against team: 4 heroes against ${sides.foes.join(', ')}`);
const xp0 = await page.evaluate(() => window.__eldoria.session.state.party.members.map((m) => m.xp));
await page.screenshot({ path: `${out}/reload-02-duel.png` });

// Reload in the middle of the duel, then Continue.
await page.reload();
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/reload-03-title.png` });
await tap('title-continue');
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/reload-04-continued.png` });
check(await page.evaluate(() => window.__eldoria.mode) === 'battle', 'Continue goes straight back into the duel');
check((await page.locator('[data-testid^="cutscene-choice-"], [data-testid="cutscene"], [data-testid="dialogue"]').count()) === 0, 'no terms dialog after Continue');
const f2 = await flags();
check(f2.fame === f1.fame && f2.duel_wager === 150 && f2.gold === 150, `nothing applied twice (fame ${f2.fame}, wager ${f2.duel_wager}, gold ${f2.gold})`);

// Move, then undo (the B button), then win: the game must still see the end of the fight. Undo builds a new
// Battle object, and the game used to keep watching the old one, so the screen stayed on the fight.
for (let i = 0; i < 60; i++) {
  if (await page.evaluate(() => window.__proto.isIdle() && window.__proto.battle.current().side === 'haterades')) break;
  await page.waitForTimeout(200);
}
const undone = await page.evaluate(() => {
  const p = window.__proto;
  const b0 = p.battle;
  const u = b0.current();
  const to = [...b0.moveOptions(u, false)].find(([, r]) => r.cost > 0)?.[0];
  if (!to) return 'no move';
  const [x, y] = to.split(',').map(Number);
  b0.exec({ t: 'move', to: { x, y } });
  p.scene.undo();
  return p.battle !== b0 ? 'ok' : 'same battle';
});
check(undone === 'ok', `a move and an undo in the duel (${undone})`);
await page.evaluate(() => {
  const p = window.__proto;
  for (const foe of p.battle.units.filter((u) => u.side === 'monsters')) {
    foe.hp = 0;
    foe.down = true;
  }
  void p.scene.afterAction();
});
for (let i = 0; i < 40; i++) {
  if (await page.evaluate(() => window.__eldoria.mode) !== 'battle') break;
  await page.waitForTimeout(150);
}
check(await page.evaluate(() => window.__eldoria.mode) === 'field', 'after an undo, the won duel still ends and leaves the fight screen');
const o = 'haterades';
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/reload-05-result.png` });
const f3 = await flags();
check(o === 'haterades' || o === 'monsters', `the duel finishes (outcome ${o})`);
check(f3.duel_result === (o === 'haterades' ? 'won' : 'lost'), `the result scene runs (duel_result ${f3.duel_result})`);
check(f3.fame === f1.fame, `fame still added once (${f3.fame})`);
check(f3.gold === (o === 'haterades' ? 300 : 0), `wager paid once (gold ${f3.gold})`);
const resultText = await page.locator('[data-testid="battle-result"]').innerText().catch(() => '');
check(/win the bet/i.test(resultText) && /\+150 gp/.test(resultText), 'the result window shows the won bet');
const xp1 = await page.evaluate(() => window.__eldoria.session.state.party.members.map((m) => m.xp));
check(xp1.every((x, i) => x > xp0[i]), `every hero gains XP for the win (${xp0} -> ${xp1})`);
console.log('result text:', resultText.replace(/\n+/g, ' | '));
const held = await page.evaluate(() => JSON.parse(localStorage.getItem('fe-eldoria:save:auto')).state.pendingBattle ?? null);
check(held === null, 'the autosave after the duel holds no battle');

// One more reload: Continue now goes to the field, and Saldana no longer offers the terms.
await tap('result-ok');
await page.reload();
await page.waitForTimeout(800);
await tap('title-continue');
await page.waitForTimeout(1200);
check(await page.evaluate(() => window.__eldoria.mode) === 'field', 'after the duel, Continue goes to the field');
await page.evaluate(() => window.__eldoria.talk('saldana'));
await page.waitForTimeout(800);
const saldana = await page.locator('[data-testid="dialogue"]').innerText().catch(() => '');
check(!/bet 100 coins|Answer him/i.test(saldana), 'Saldana does not offer the bet again');
await page.screenshot({ path: `${out}/reload-06-field-saldana.png` });

check(errs.length === 0, `no page errors (${errs.join(' / ')})`);
await browser.close();
console.log(fails.length ? `FAILED: ${fails.length}` : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
