// Market bet, lost, on a phone (390 x 844): the bet choice, team against team, then a loss.
// Checks: Theodogre offers "Let's bet 100 coins on this" with a raise to 150 and no death duel; the Haterades stand
// with him; Bet 100 starts the fight; a loss takes 100 gp, gives no XP, shows the lost bet, and the story moves on.
// Usage: node browser-bet-loss.mjs <outdir> [url]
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
const xps = () => page.evaluate(() => window.__eldoria.session.state.party.members.map((m) => m.xp));

await page.goto((process.argv[3] ?? 'http://localhost:4173/') + '?seed=12');
await tap('title-new'); await tap('newparty-custom'); await tap('newparty-suggested'); await tap('newparty-start'); await tap('prologue-skip'); await tap('classes-suggested'); await tap('classes-next'); await tap('classes-done');
await page.waitForTimeout(500);
await page.evaluate(() => {
  const f = window.__eldoria.session.state.story.flags;
  f.theodogre_case = 'witnessed';
  f.gold = 150;
  window.__eldoria.cutscene('zone_of_truth');
});
const said = [];
for (let i = 0; i < 40; i++) {
  if (await page.locator('[data-testid^="cutscene-choice-"]').count()) break;
  if (!(await page.locator('[data-testid="cutscene"]').count())) break;
  said.push(await page.locator('[data-testid="cutscene"]').innerText().catch(() => ''));
  await page.locator('[data-testid="cutscene-box"]').click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(60);
}
const scene = said.join(' | ') + ' | ' + (await page.locator('[data-testid="cutscene"]').innerText().catch(() => ''));
await page.screenshot({ path: `${out}/bet-01-choice.png` });
check(/Let's bet 100 coins on this/.test(scene), 'Theodogre says "Let\'s bet 100 coins on this"');
check(/for their own amusement/.test(scene), 'the Haterades join for their own amusement');
const choices = await page.locator('[data-testid^="cutscene-choice-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
check(JSON.stringify(choices) === JSON.stringify(['cutscene-choice-match_wager', 'cutscene-choice-raise_wager']), `the choice is bet 100 or make it 150 (${choices})`);
const choiceText = await page.locator('[data-testid^="cutscene-choice-"]').allInnerTexts();
check(!choiceText.some((t) => /death|exemption/i.test(t)), `no death duel option (${choiceText.join(' / ')})`);

const xp0 = await xps();
await tap('cutscene-choice-match_wager');
await page.waitForTimeout(1500);
check(await page.evaluate(() => window.__eldoria.mode) === 'battle', 'the fight starts after Bet 100 coins');
const f1 = await flags();
check(f1.duel_wager === 100 && f1.gold === 150, `the bet is 100 and no gold moves yet (wager ${f1.duel_wager}, gold ${f1.gold})`);
const sides = await page.evaluate(() => {
  const b = window.__proto.battle;
  return { heroes: b.units.filter((u) => u.side === 'haterades').length, foes: b.units.filter((u) => u.side === 'monsters').map((u) => u.id) };
});
check(sides.heroes === 4 && sides.foes[0] === 'theodogre' && sides.foes.length >= 2 && sides.foes.slice(1).every((id) => id.startsWith('rival_')),
  `team against team: 4 heroes against ${sides.foes.join(', ')}`);
await page.screenshot({ path: `${out}/bet-02-teams.png` });

// Lose: every hero goes down on the party's turn.
for (let i = 0; i < 60; i++) {
  if (await page.evaluate(() => window.__proto.isIdle() && window.__proto.battle.current().side === 'haterades')) break;
  await page.waitForTimeout(200);
}
await page.evaluate(() => {
  const p = window.__proto;
  for (const u of p.battle.units.filter((x) => x.side === 'haterades')) {
    u.hp = -1;
    u.down = true;
  }
  void p.scene.afterAction();
});
for (let i = 0; i < 40; i++) {
  if (await page.evaluate(() => window.__eldoria.mode) !== 'battle') break;
  await page.waitForTimeout(150);
}
check(await page.evaluate(() => window.__eldoria.mode) === 'field', 'the lost fight leaves the fight screen');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/bet-03-lost.png` });
const f2 = await flags();
check(f2.duel_result === 'lost', `the story records the loss (duel_result ${f2.duel_result})`);
check(f2.gold === 50, `the 100 gp bet is taken once (gold ${f2.gold})`);
const xp1 = await xps();
check(JSON.stringify(xp1) === JSON.stringify(xp0), `no XP for the loss (${xp0} -> ${xp1})`);
const resultText = await page.locator('[data-testid="battle-result"]').innerText().catch(() => '');
console.log('result text:', resultText.replace(/\n+/g, ' | '));
check(/lose the bet/i.test(resultText) && /-100 gp, and no XP/.test(resultText), 'the result window shows the lost bet and no XP');
check(/Gravewatch Ford is next/.test(resultText), 'the result window says the story goes on');

await tap('result-ok');
await page.waitForTimeout(400);
// D-328: Theodogre leaves the market after the bet fight, won or lost.
const theodogreStands = await page.evaluate(() => window.__world?.scene?.npcs?.has('theodogre') ?? null);
check(theodogreStands === false, `Theodogre is gone from the market after the fight (on the map: ${theodogreStands})`);
await page.evaluate(() => window.__eldoria.talk('saldana'));
await page.waitForTimeout(800);
const saldana = await page.locator('[data-testid="dialogue"]').innerText().catch(() => '');
check(!/bet 100 coins|Answer him/i.test(saldana), 'Saldana does not offer the bet again; the story has moved on');
await page.screenshot({ path: `${out}/bet-04-saldana.png` });

check(errs.length === 0, `no page errors (${errs.join(' / ')})`);
await browser.close();
console.log(fails.length ? `FAILED: ${fails.length}` : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
