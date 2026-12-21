// Story build check: forge search, gate, journal label, ford -> crypt scene -> end screen, mummy -> end screen.
// Usage: node scripts/browser-story-end.mjs <url> <outdir>
// Set CHROMIUM_PATH to use a Chromium binary instead of Playwright's own download.
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });
const report = [];
for (const sz of [{ name: 'phone', w: 390, h: 844, mobile: true, later: false }, { name: 'desktop', w: 1280, h: 800, mobile: false, later: true }]) {
  const ctx = await browser.newContext({ viewport: { width: sz.w, height: sz.h }, isMobile: sz.mobile, hasTouch: sz.mobile, deviceScaleFactor: sz.mobile ? 2 : 1 });
  await prepareContext(ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
  const steps = [];
  const shot = (n) => page.screenshot({ path: `${out}/story-${sz.name}-${n}.png` });
  const tap = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: 4000 });
  const see = (id) => page.locator(`[data-testid="${id}"]`).first().waitFor({ timeout: 5000 });
  const ev = (js) => page.evaluate(js);
  const step = async (n, fn) => { try { await fn(); steps.push(`ok   ${n}`); } catch (e) { steps.push(`FAIL ${n}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n.replace(/\W+/g, '-')}`).catch(() => {}); } };
  /** Pick a dialogue option by the start of its text, or click on through the box. */
  const say = async (start) => {
    await see('dialogue');
    for (let i = 0; i < 20; i++) {
      const b = page.locator('[data-testid="dialogue-options"] button', { hasText: start });
      if (await b.count()) { await b.first().click({ timeout: 4000 }); await page.waitForTimeout(250); return; }
      await page.locator('[data-testid="dialogue-box"]').last().click(); await page.waitForTimeout(150);
    }
    throw new Error('no option ' + start + ': ' + await page.locator('[data-testid="dialogue"]').last().innerText());
  };
  /** Click through the dialogue box until its options show. */
  const toOptions = async () => {
    for (let i = 0; i < 20 && !(await page.locator('[data-testid="dialogue-options"] button').count()); i++) {
      await page.locator('[data-testid="dialogue-box"]').last().click(); await page.waitForTimeout(150);
    }
  };
  const closeDialogue = async () => {
    for (let i = 0; i < 10 && await page.locator('[data-testid="dialogue"]').count(); i++) {
      const o = page.locator('[data-testid="dialogue-options"] button');
      if (await o.count()) await o.last().click(); else await page.locator('[data-testid="dialogue-box"]').last().click();
      await page.waitForTimeout(200);
    }
  };
  const cutsceneToChoice = async () => {
    for (let i = 0; i < 30; i++) {
      if (await page.locator('[data-testid^="cutscene-choice-"]').count()) return;
      await page.locator('[data-testid="cutscene-box"]').click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(80);
    }
    throw new Error('no choice in the cutscene');
  };
  /** Win the current battle; on a loss, close the result, rest and start it again from the given starter. */
  const winBattle = async (again) => {
    for (let t = 0; t < 12; t++) {
      const o = await ev('window.__eldoria.finishBattle()');
      await see('battle-result');
      if (o === 'haterades') return t + 1;
      await tap('result-ok'); await page.waitForTimeout(300);
      await ev('window.__eldoria.rest()'); await tap('camp-ok'); await page.waitForTimeout(300);
      await again();
      await page.waitForTimeout(800);
    }
    throw new Error('no win in 12 tries');
  };

  await step('new game', async () => {
    await page.goto(`${url}?seed=7`); await see('title');
    await tap('title-new'); await tap('newparty-custom'); await tap('newparty-suggested'); await tap('newparty-start'); await tap('prologue-skip'); await tap('classes-suggested'); await tap('classes-next'); await tap('classes-done');
    await page.waitForTimeout(600);
  });
  await step('forge search via Saldana', async () => {
    await ev('window.__eldoria.talk("saldana")'); await say('Ask Saldana for until sundown'); await closeDialogue();
    await page.waitForTimeout(400); await shot('01-forge-on-map');
    await ev('window.__eldoria.talk("forge_cellar")'); await see('dialogue'); await toOptions(); await page.waitForTimeout(300); await shot('02-forge-search');
    await say('Search the cellar'); await page.locator('[data-testid="dialogue-box"]').last().click(); await page.waitForTimeout(300); await shot('03-forge-result');
    const q = await ev('window.__eldoria.session.state.story.quests.theodogre_forge');
    if (q !== 'done' && q !== 'failed') throw new Error('quest ' + q);
    steps.push(`     forge quest ${q}, evidence ${await ev('window.__eldoria.session.state.story.flags.theodogre_evidence')}`);
    await closeDialogue();
  });
  await step('Oriel price', async () => {
    await ev('window.__eldoria.talk("oriel")'); await say('What does it cost'); await page.waitForTimeout(300);
    let all = '';
    for (let i = 0; i < 12; i++) { all += ' ' + await page.locator('[data-testid="dialogue-text"]').last().innerText(); if (i === 1) await shot('04-oriel'); if (await page.locator('[data-testid="dialogue-options"] button').count()) break; await page.locator('[data-testid="dialogue-box"]').last().click(); await page.waitForTimeout(150); }
    if (!/first rebuild of each hero is free/i.test(all) || !/50 gold for each level/.test(all)) throw new Error('Oriel said: ' + all);
    await closeDialogue();
  });
  await step('lost boy rush is offered; journal lists the fortress quest', async () => {
    await ev('window.__eldoria.talk("lost_boy")'); await see('dialogue'); await toOptions();
    const txt = await page.locator('[data-testid="dialogue-options"]').last().innerText(); await shot('05a-lost-boy');
    if (!/Promise to find her today/i.test(txt)) throw new Error('no rush option: ' + txt);
    await say('Promise to find her today'); await closeDialogue();
    // Act 2 is in the game (D-340): the promise files The Stolen Fortress as active, with the goal to reach rank D first.
    await ev('window.__eldoria.menu()'); await tap('menu-journal'); await see('journal-active'); await see('quest-goal-stolen_fortress'); await page.waitForTimeout(300); await shot('05-journal-active');
    const goal = await page.locator('[data-testid="quest-goal-stolen_fortress"]').innerText();
    if (!/rank F party/.test(goal)) throw new Error('fortress goal: ' + goal);
    while (await page.locator('.win-close').count()) await page.locator('.win-close').last().click();
  });
  await step('Saldana job opens the south gate', async () => {
    await ev('window.__eldoria.talk("saldana")'); await closeDialogue();
    await ev(`(() => { const s = window.__eldoria.session; s.update((st) => { st.story.flags.theodogre_case = 'walked_free'; }); })()`);
    await ev('window.__eldoria.talk("saldana")'); await say('Take the job, but join no alliance'); await closeDialogue();
    const open = await ev('window.__eldoria.session.state.story.flags.gate_open'); if (open !== true) throw new Error('gate shut');
    await page.waitForTimeout(400); await shot('06-gate-open');
  });
  await step('rest at the Lantern Inn and at a campfire', async () => {
    const hurt = `(() => { const s = window.__eldoria.session; s.update((st) => { for (const m of st.party.members) m.hp = 1; st.story.flags.gold = 500; delete st.campedSinceFight; }); })()`;
    const allFull = `(() => { const s = window.__eldoria.session; return s.state.party.members.every((m) => m.hp > 1); })()`;
    await ev(hurt);
    await ev(`(() => { const s = window.__eldoria.session; s.state.world = { map: 'eldoria_market', x: 17, y: 7, facing: 'up' }; })()`);
    await ev('window.__eldoria.use("lantern_inn")'); await see('rest-inn'); await shot('06a-inn');
    const g0 = await ev('window.__eldoria.session.gold');
    await tap('rest-inn'); await see('rest-result'); await shot('06b-inn-result'); await tap('camp-ok');
    const g1 = await ev('window.__eldoria.session.gold');
    if (!(await ev(allFull))) throw new Error('inn did not heal');
    if (!(g1 < g0)) throw new Error(`inn took no gold: ${g0} -> ${g1}`);
    await ev(hurt);
    await ev(`(() => { const s = window.__eldoria.session; s.state.world = { map: 'gravewatch_approach', x: 7, y: 3, facing: 'up' }; })()`);
    await ev('window.__eldoria.use("camp")'); await see('rest-camp'); await shot('06c-camp');
    await tap('rest-camp'); await see('rest-result'); await shot('06d-camp-result'); await tap('camp-ok');
    if (!(await ev(allFull))) throw new Error('camp did not heal');
    await ev('window.__eldoria.use("camp")'); await see('rest-camp');
    if (!(await page.locator('[data-testid="rest-camp"]').first().isDisabled())) throw new Error('second camp allowed before a fight');
    await tap('rest-leave'); await page.waitForTimeout(200);
    if (await page.locator('[data-testid="rest-result"], [data-testid="rest-camp"]').count()) throw new Error('rest window still open');
  });
  await step('to Gravewatch Approach (save, continue)', async () => {
    await ev(`(() => { const s = window.__eldoria.session; s.state.world = { map: 'gravewatch_approach', x: 7, y: 3, facing: 'up' }; })()`);
    await ev('window.__eldoria.rest()'); await tap('camp-ok');
    await ev('window.__eldoria.menu()'); await tap('menu-quit'); await page.waitForTimeout(300);
    const y = page.locator('[data-testid$="-yes"]'); if (await y.count()) await y.first().click();
    await tap('title-continue'); await page.waitForTimeout(1200);
    const m = await ev('window.__eldoria.session.state.world.map'); if (m !== 'gravewatch_approach') throw new Error('map ' + m);
    await shot('07-approach');
  });
  await step('win the ford', async () => {
    await ev('window.__eldoria.battle("gravewatch_ford")'); await page.waitForTimeout(1200);
    const tries = await winBattle(() => ev('window.__eldoria.battle("gravewatch_ford")'));
    steps.push(`     ford won after ${tries} tries`);
    await shot('08-ford-result');
    await tap('result-ok'); await page.waitForTimeout(500);
  });
  await step('crypt scene plays after the ford', async () => {
    await see('cutscene'); await shot('09-crypt-scene');
    await cutsceneToChoice(); await shot('10-crypt-choice');
  });
  if (sz.later) {
    await step('leave the crypt for later -> end screen', async () => {
      await tap('cutscene-choice-later'); await see('end-window'); await page.waitForTimeout(300); await shot('11-end-ford');
      steps.push('     end: ' + (await page.locator('[data-testid="end-summary"]').innerText()).replace(/\n/g, ' | '));
      await tap('end-keep'); await page.waitForTimeout(500);
      if (await page.locator('[data-testid="end-window"]').count()) throw new Error('end screen did not close');
      const p = await ev('window.__eldoria.game.scene.getScene("world").isPaused'); if (p) throw new Error('field paused after Keep exploring');
    });
    await step('crypt door on the field starts the mummy', async () => {
      await ev('window.__eldoria.talk("crypt_door")'); await see('dialogue'); await toOptions(); await page.waitForTimeout(300); await shot('12-crypt-door');
      await say('Go into the crypt'); await page.waitForTimeout(1500);
      const m = await ev('window.__eldoria.mode'); if (m !== 'battle') throw new Error('mode ' + m);
    });
  } else {
    await step('face it now -> mummy battle', async () => {
      await tap('cutscene-choice-face_it'); await page.waitForTimeout(1500);
      const m = await ev('window.__eldoria.mode'); if (m !== 'battle') throw new Error('mode ' + m);
    });
  }
  await step('mummy battle on screen', async () => {
    const foes = await ev('window.__eldoria.session && JSON.stringify(window.__eldoria.session.state.pendingBattle)');
    await shot('13-mummy-battle'); steps.push(`     pending ${foes}`);
  });
  await step('win the mummy fight -> end screen', async () => {
    const tries = await winBattle(async () => { await ev('window.__eldoria.talk("crypt_door")'); await say('Go into the crypt'); });
    steps.push(`     mummy won after ${tries} tries`);
    await shot('14-mummy-result');
    await tap('result-ok'); await see('end-window'); await page.waitForTimeout(300); await shot('15-end-crypt');
    steps.push('     end: ' + (await page.locator('[data-testid="end-title"]').innerText()) + ' / ' + (await page.locator('[data-testid="end-heroes"]').innerText()).replace(/\s+/g, ' '));
  });
  await step(sz.later ? 'Title button' : 'Keep exploring', async () => {
    if (sz.later) { await tap('end-title-button'); await see('title-continue'); await shot('16-title'); }
    else { await tap('end-keep'); await page.waitForTimeout(500); if (await page.locator('[data-testid="end-window"]').count()) throw new Error('still open'); await shot('16-after-end'); }
  });
  report.push(`== ${sz.name}`, ...steps, ...(errs.length ? errs.map((e) => `ERR  ${e}`) : ['no page errors']));
  await ctx.close();
}
await browser.close();
console.log(report.join('\n'));
if (report.some((l) => l.startsWith('FAIL') || l.startsWith('ERR'))) process.exitCode = 1;
