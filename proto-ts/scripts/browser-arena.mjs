// The Tutorial Arena (src/rpg/tutorialArena.ts, src/ui/arenaView.ts), in the built game, on a phone screen (390 x 844).
// New game with the suggested party, then from the game menu: open the arena, buy a scimitar from the arena smith and a
// potion from the arena alchemist, equip the scimitar on the fighter in Party, fight wave 1 and wave 2 (the computer plays
// both sides through the page's finishBattle hook), drink a potion between waves when a hero is hurt, and leave. Then
// enter again through the arena gate on the market map, and leave before wave 1.
// Checks: 100 XP per hero per wave, gold spent at list price, the gear change kept, the field back after Leave, and no
// page errors.
// Usage: node scripts/browser-arena.mjs <url> <outdir>   (CHROMIUM_PATH optional, as in the other scripts)
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots/arena'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await prepareContext(ctx);
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
const steps = [];
let failed = false;
const shot = (n) => page.screenshot({ path: `${out}/arena-${n}.png` });
const tap = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: 4000 });
const see = (id, timeout = 5000) => page.locator(`[data-testid="${id}"]`).first().waitFor({ timeout });
const ev = (js) => page.evaluate(js);
const gold = () => ev('window.__eldoria.session.gold');
const xp = () => ev('window.__eldoria.session.state.party.members.map((m) => m.xp)');
const bag = (id) => ev(`window.__eldoria.session.state.party.bag[${JSON.stringify(id)}] ?? 0`);
const mode = () => ev('window.__eldoria.mode');
const step = async (n, fn) => {
  if (failed) { steps.push(`skip ${n}`); return; }
  try { await fn(); steps.push(`ok   ${n}`); } catch (e) { failed = true; steps.push(`FAIL ${n}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n.replace(/\W+/g, '-')}`).catch(() => {}); }
};
// Close the shop and Party windows. The arena window has no close button, so it stays.
const closeWindows = async () => { while (await page.locator('.win-close').count()) { await page.locator('.win-close').last().click(); await page.waitForTimeout(100); } };
const fightWave = async (n) => {
  const xp0 = await xp();
  const named = await page.locator('[data-testid="arena-next"]').innerText();
  await tap('arena-fight'); await page.waitForTimeout(1500);
  if ((await mode()) !== 'battle') throw new Error('mode ' + (await mode()));
  // The creatures in the fight are the ones the break window named (picked by the run's seed, D-290).
  const foes = await ev('window.__eldoria.foes()');
  if (!foes.length || foes.some((f) => !named.includes(f))) throw new Error(`foes ${foes} not in "${named}"`);
  await shot(`${String(n * 2 + 2).padStart(2, '0')}-wave${n}-battle`);
  const o = await ev('window.__eldoria.finishBattle()');
  if (o !== 'haterades') throw new Error(`wave ${n} outcome ${o}`);
  await see('arena-result', 8000); await page.waitForTimeout(400);
  if ((await mode()) !== 'arena') throw new Error('after the wave, mode ' + (await mode()));
  const xp1 = await xp();
  if (xp1.some((v, i) => v !== xp0[i] + 100)) throw new Error(`XP ${xp0} -> ${xp1}`);
  const run = await ev('window.__eldoria.arena');
  if (run.cleared !== n || run.wave !== n + 1) throw new Error('run ' + JSON.stringify(run));
  const txt = await page.locator('[data-testid="arena-result"]').innerText();
  if (!/gains 100 XP/.test(txt)) throw new Error('result: ' + txt.slice(0, 160));
  await shot(`${String(n * 2 + 3).padStart(2, '0')}-wave${n}-beaten`);
};

let fighter = null;
let xpStart = null;
await step('new game with the suggested party', async () => {
  await page.goto(`${url}?seed=7`); await see('title');
  await tap('title-new'); await tap('newparty-custom'); await tap('newparty-suggested'); await tap('newparty-start'); await tap('prologue-skip'); await tap('classes-suggested'); await tap('classes-next'); await tap('classes-done');
  await page.waitForTimeout(800);
  if ((await mode()) !== 'field') throw new Error('mode ' + (await mode()));
  fighter = await ev(`window.__eldoria.session.state.party.members.find((m) => m.cls === 'fighter').id`);
  xpStart = await xp();
});
await step('open the arena from the game menu', async () => {
  await ev('window.__eldoria.menu()'); await see('menu-arena'); await shot('01-menu');
  await tap('menu-arena'); await see('arena-fight');
  if ((await mode()) !== 'arena') throw new Error('mode ' + (await mode()));
  const next = await page.locator('[data-testid="arena-next"]').innerText();
  if (!/Wave 1/.test(next) || !/\(CR 1\/[34]\)/.test(next)) throw new Error('next: ' + next);
  // The window has no close button: Escape must not leave the arena.
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  if (!(await page.locator('[data-testid="arena-fight"]').count())) throw new Error('Escape closed the arena window');
  await shot('02-arena');
});
await step('buy a scimitar from the arena smith (15 gp)', async () => {
  const g0 = await gold(); const n0 = await bag('scimitar');
  await tap('arena-shop-arena_smith'); await see('shop-buy-scimitar');
  await tap('shop-buy-scimitar'); await page.waitForTimeout(300);
  if ((await gold()) !== g0 - 15) throw new Error(`gold ${g0} -> ${await gold()}`);
  if ((await bag('scimitar')) !== n0 + 1) throw new Error('scimitar not in the bag');
  await shot('03-smith'); await closeWindows();
});
await step('buy a potion from the arena alchemist (50 gp)', async () => {
  const g0 = await gold(); const n0 = await bag('potionCureLight');
  await tap('arena-shop-arena_alchemist'); await see('shop-buy-potionCureLight');
  // The alchemist sells no gear, so the shop opens on Items and shows no Weapons, Armor or Shields tab.
  if (await page.locator('[data-testid="shop-tab-weapon"]').count()) throw new Error('alchemist shows a Weapons tab');
  await tap('shop-buy-potionCureLight'); await page.waitForTimeout(300);
  if ((await gold()) !== g0 - 50) throw new Error(`gold ${g0} -> ${await gold()}`);
  if ((await bag('potionCureLight')) !== n0 + 1) throw new Error('potion not in the bag');
  await closeWindows();
  const shown = await page.locator('[data-testid="arena-gold"]').innerText();
  if (!shown.includes(String(await gold()))) throw new Error('arena gold line: ' + shown);
});
await step('equip the scimitar on the fighter in Party', async () => {
  await tap('arena-open-party'); await see(`party-member-${fighter}`);
  await tap(`party-member-${fighter}`); await tap('party-equip'); await see('party-equip-panel');
  await tap('party-preview-scimitar'); await tap('party-compare-equip'); await page.waitForTimeout(300);
  const w = await ev(`window.__eldoria.session.state.party.members.find((m) => m.id === ${JSON.stringify(fighter)}).equipment.weapon`);
  if (w !== 'scimitar') throw new Error('weapon ' + w);
  await shot('04-equip'); await closeWindows();
  await see('arena-fight');
});
await step('fight wave 1 and win: 100 XP each', () => fightWave(1));
await step('drink a potion if a hero is hurt', async () => {
  const ids = await ev('window.__eldoria.session.state.party.members.map((m) => m.id)');
  let drank = false;
  // On a phone, picking a hero hides the hero list, so Party is opened again for each hero.
  for (const id of ids) {
    await tap('arena-open-party'); await see(`party-member-${id}`);
    await tap(`party-member-${id}`); await page.waitForTimeout(150);
    const b = page.locator('[data-testid="party-potion"]').first();
    if (await b.count() && await b.isEnabled()) {
      const n0 = await bag('potionCureLight');
      await b.click(); await page.waitForTimeout(300);
      if ((await bag('potionCureLight')) !== n0 - 1) throw new Error('potion not used');
      drank = true;
    }
    await closeWindows();
    if (drank) break;
  }
  steps.push(`     potion: ${drank ? 'a hurt hero drank one' : 'nobody hurt, kept'}`);
  await see('arena-fight');
  const next = await page.locator('[data-testid="arena-next"]').innerText();
  if (!/Wave 2/.test(next)) throw new Error('next: ' + next);
});
await step('fight wave 2 and win: 100 XP each again', () => fightWave(2));
await step('leave the arena: back on the field, 200 XP each kept', async () => {
  const label = await page.locator('[data-testid="arena-leave"]').innerText();
  if (!/2 waves, 200 XP each/.test(label)) throw new Error('leave button: ' + label);
  await tap('arena-leave'); await page.waitForTimeout(800);
  if ((await mode()) !== 'field') throw new Error('mode ' + (await mode()));
  if ((await ev('window.__eldoria.arena')) !== null) throw new Error('run still open');
  if (await page.locator('[data-testid="arena-fight"]').count()) throw new Error('arena window still open');
  const x = await xp();
  if (x.some((v, i) => v !== xpStart[i] + 200)) throw new Error(`XP ${xpStart} -> ${x}`);
  const w = await ev(`window.__eldoria.session.state.party.members.find((m) => m.id === ${JSON.stringify(fighter)}).equipment.weapon`);
  if (w !== 'scimitar') throw new Error('weapon after leaving ' + w);
  await shot('08-field');
});
await step('enter again through the arena gate on the market map, then leave', async () => {
  const map = await ev('window.__eldoria.session.state.world.map');
  if (map !== 'eldoria_market') throw new Error('map ' + map);
  await page.waitForTimeout(600); await shot('09-market-gate');
  await ev("window.__eldoria.use('arena_gate')"); await see('arena-fight');
  if ((await mode()) !== 'arena') throw new Error('mode ' + (await mode()));
  const next = await page.locator('[data-testid="arena-next"]').innerText();
  if (!/Wave 1/.test(next)) throw new Error('a new run should start at wave 1: ' + next);
  await shot('10-gate-arena');
  await tap('arena-leave'); await page.waitForTimeout(600);
  if ((await mode()) !== 'field') throw new Error('mode ' + (await mode()));
});
await step('no page errors', async () => { if (errs.length) throw new Error(errs.slice(0, 3).join(' | ')); });

console.log(steps.join('\n'));
await browser.close();
if (failed) process.exit(1);
