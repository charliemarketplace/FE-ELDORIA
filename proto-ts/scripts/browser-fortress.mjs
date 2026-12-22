// Act 2, the old fortress (D-340), in the built game, on phone portrait, phone landscape and desktop screens.
// For each screen: a new game with the suggested party, moved to rank D by flags (the trials are checked elsewhere).
// Then through the page's hooks: Lyra gives the job, Whereza asks to come and joins, the party goes to the fortress
// road (save, then continue), gives the dying goblin water, goes in by the supply door, wins the yard (finishBattle),
// plays the yard scene, opens the keep doors, wins the keep, picks the chief choice (alive on even screens, killed on
// odd ones), plays the clan hall and sees the Rank C end screen.
// Checks: each fight opens on its own map with Whereza on the party side and the ogre in the keep, the flags move as
// the story says, the end screen reads Rank C, and no page errors.
// FORTRESS_SCREENS=p390x844,desktop runs only those screens (CI splits the five over three jobs: about 3 minutes each).
// PRINT_SHOTS=1 also prints each screenshot to the log as JPEG base64 lines ("SHOT <name> <i>/<n> <data>").
// Usage: node scripts/browser-fortress.mjs <url> <outdir>   (CHROMIUM_PATH optional, as in the other scripts)
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots/fortress'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });

const SCREENS = [
  { name: 'p390x844', viewport: { width: 390, height: 844 }, phone: true },
  { name: 'p360x640', viewport: { width: 360, height: 640 }, phone: true },
  { name: 'l844x390', viewport: { width: 844, height: 390 }, phone: true },
  { name: 'l667x375', viewport: { width: 667, height: 375 }, phone: true },
  { name: 'desktop', viewport: { width: 1280, height: 800 }, phone: false },
];

const only = process.env.FORTRESS_SCREENS ? process.env.FORTRESS_SCREENS.split(',') : null;
const report = [];
let failed = false;

for (const [si, screen] of SCREENS.entries()) {
  if (only && !only.includes(screen.name)) continue;
  // Desktop at 1x: at 2x the software renderer draws 2560 x 1600 pixels a frame and the page runs short of frames, so
  // every Playwright click waited out its timeout and the job ran past its 10 minutes (2026-12-22).
  const ctx = await browser.newContext({ viewport: screen.viewport, isMobile: screen.phone, hasTouch: screen.phone, deviceScaleFactor: screen.phone ? 2 : 1 });
  await prepareContext(ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
  const steps = [];
  let stop = false;
  const shot = async (n) => {
    await page.screenshot({ path: `${out}/${screen.name}-${n}.png` });
    if (!process.env.PRINT_SHOTS) return;
    const b64 = (await page.screenshot({ type: 'jpeg', quality: 60 })).toString('base64');
    const size = 60000;
    const k = Math.ceil(b64.length / size);
    for (let i = 0; i < k; i++) console.log(`SHOT ${screen.name}-${n} ${i + 1}/${k} ${b64.slice(i * size, (i + 1) * size)}`);
  };
  // On the big desktop screen the software-drawn canvas can starve the page of frames, so Playwright's click (which
  // waits for the element to be stable and hit) times out now and then. One normal try, then the element's own
  // click() in the page, which needs no frame. Each fallback is counted in the log.
  let fallbacks = 0;
  // When the element is gone after the timeout, the click landed (the window moved on); the step checks the result.
  // The element must be in the page first (up to `timeout`); then a short normal click, then the fallback.
  const press = async (loc, timeout = 6000) => {
    await loc.waitFor({ state: 'attached', timeout });
    await loc.click({ timeout: 2500 }).catch(async () => {
      fallbacks += 1;
      if (await loc.count()) await loc.evaluate((el) => el.click(), undefined, { timeout });
    });
  };
  const tap = (id) => press(page.locator(`[data-testid="${id}"]`).first());
  const see = (id, timeout = 8000) => page.locator(`[data-testid="${id}"]`).first().waitFor({ timeout });
  const ev = (js) => page.evaluate(js);
  const flag = (f) => ev(`window.__eldoria.session.state.story.flags[${JSON.stringify(f)}]`);
  const step = async (n, fn) => {
    if (stop) { steps.push(`skip ${n}`); return; }
    try { await fn(); steps.push(`ok   ${n}`); } catch (e) { stop = true; failed = true; steps.push(`FAIL ${n}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n.replace(/\W+/g, '-')}`).catch(() => {}); }
  };
  const say = async (start) => {
    await see('dialogue');
    for (let i = 0; i < 20; i++) {
      const b = page.locator('[data-testid="dialogue-options"] button', { hasText: start });
      if (await b.count()) { await press(b.first(), 4000); await page.waitForTimeout(250); return; }
      await press(page.locator('[data-testid="dialogue-box"]').last()); await page.waitForTimeout(150);
    }
    throw new Error('no option ' + start + ': ' + await page.locator('[data-testid="dialogue"]').last().innerText());
  };
  const closeDialogue = async () => {
    for (let i = 0; i < 12 && await page.locator('[data-testid="dialogue"]').count(); i++) {
      const o = page.locator('[data-testid="dialogue-options"] button');
      if (await o.count()) await press(o.last()); else await press(page.locator('[data-testid="dialogue-box"]').last());
      await page.waitForTimeout(200);
    }
  };
  /** Click through the open cutscenes; pick `choice` (an option id) when a choice shows. Shoots the first line of each. */
  const scenes = async (tag, choice) => {
    // A tap that cannot land (another element on top, two boxes) is kept, so a scene that never ends says why.
    let missed = null;
    for (let i = 0, n = 0; i < 120; i++) {
      if (!(await page.locator('[data-testid="cutscene"]').count())) {
        await page.waitForTimeout(300);
        if (!(await page.locator('[data-testid="cutscene"]').count())) return;
      }
      const c = page.locator(`[data-testid="cutscene-choice-${choice}"]`);
      if (choice && await c.count()) { await shot(`${tag}-choice`); await press(c.first()); await page.waitForTimeout(300); continue; }
      if (i === 0 || i === 4) await shot(`${tag}-${n++}`);
      await press(page.locator('[data-testid="cutscene-box"]'), 2000).catch((e) => { missed = e; }); await page.waitForTimeout(90);
    }
    const boxes = await page.locator('[data-testid="cutscene-box"]').count();
    const text = (await page.locator('[data-testid="cutscene"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120);
    throw new Error(`the scene did not end (${boxes} box(es), "${text}")` + (missed ? `: ${String(missed.message).split('\n').slice(0, 6).join(' / ')}` : ''));
  };
  /** Win the current fight: the computer plays it; a loss rests and starts it again (up to 4 tries). */
  const winFight = async (again) => {
    for (let t = 0; t < 4; t++) {
      const o = await ev('window.__eldoria.finishBattle()'); await see('battle-result');
      if (o === 'haterades') return t;
      await tap('result-ok'); await page.waitForTimeout(400); await ev('window.__eldoria.rest()'); await tap('camp-ok');
      await again(); await page.waitForTimeout(1500);
    }
    throw new Error('the party lost four times');
  };
  const inBattle = async (mapName) => {
    await page.waitForFunction(() => window.__eldoria.mode === 'battle', null, { timeout: 15000 });
    await page.waitForFunction((m) => window.__proto?.battle?.map?.name === m && window.__proto.isIdle(), mapName, { timeout: 30000 })
      .catch(async () => { throw new Error(`map ${await ev('window.__proto?.battle?.map?.name ?? null')}`); });
    await page.waitForTimeout(700);
  };

  await step('new game, rank D', async () => {
    await page.goto(`${url}?seed=20261221`); await see('title');
    for (const id of ['title-new', 'newparty-custom', 'newparty-suggested', 'newparty-start', 'prologue-skip']) await tap(id);
    // The class picker can draw itself again just after it opens, and a tap on the old Suggested button is lost.
    // Tap until Next is enabled.
    for (let i = 0; i < 4 && !(await page.locator('[data-testid="classes-next"]:not([disabled])').count()); i++) {
      await tap('classes-suggested'); await page.waitForTimeout(250);
    }
    await tap('classes-next'); await tap('classes-done');
    await page.waitForTimeout(700);
    await ev(`(() => { const s = window.__eldoria.session; s.update((st) => {
      Object.assign(st.story.flags, { ford_cleared: true, gate_open: true, saldana_job: 'refused', sponsor: 'declined', evening_spent: true, trials_done: 5, guild_rank: 'D', lost_boy: 'helped', duel_result: 'won', end_shown: 'trials' });
      st.story.quests.main_story = 'done'; st.story.quests.stolen_fortress = 'available';
    }); })()`);
  });
  await step('Lyra gives the fortress job', async () => {
    await ev('window.__eldoria.talk("lyra")'); await see('dialogue'); await page.waitForTimeout(300); await shot('01-lyra');
    await say("We'll take the job"); await closeDialogue();
    if ((await flag('fortress_job')) !== true) throw new Error('no job');
  });
  await step('Whereza asks to come and joins', async () => {
    await ev('window.__eldoria.talk("lost_boy")'); await see('dialogue');
    await say('Bring him along'); await closeDialogue();
    if ((await flag('whereza')) !== 'joined') throw new Error('whereza ' + (await flag('whereza')));
  });
  await step('go to the fortress road (save, then continue)', async () => {
    await ev(`(() => { const s = window.__eldoria.session; s.state.world = { map: 'fortress_road', x: 12, y: 8, facing: 'up' }; })()`);
    await ev('window.__eldoria.rest()'); await tap('camp-ok');
    await ev('window.__eldoria.menu()'); await tap('menu-quit'); await page.waitForTimeout(300);
    const y = page.locator('[data-testid$="-yes"]'); if (await y.count()) await press(y.first());
    await tap('title-continue'); await page.waitForTimeout(1200);
    const m = await ev('window.__eldoria.session.state.world.map'); if (m !== 'fortress_road') throw new Error('map ' + m);
    await shot('02-road');
  });
  await step('the dying goblin tells of the supply door', async () => {
    await ev('window.__eldoria.talk("dying_goblin")'); await see('dialogue'); await page.waitForTimeout(300); await shot('03-goblin');
    await say('Give him water'); await say('Did you see a woman'); await say("We'll find the door"); await closeDialogue();
    if ((await flag('supply_door')) !== true) throw new Error('no supply door');
  });
  await step('in by the supply door: the yard, with Whereza', async () => {
    await ev('window.__eldoria.talk("supply_door")'); await say('Go in through'); await closeDialogue();
    await inBattle('Fortress Yard');
    const units = await ev('window.__proto.battle.units.map((u) => u.id + ":" + u.side)');
    if (!units.includes('whereza:haterades')) throw new Error('no Whereza: ' + units.join(' '));
    await shot('04-yard');
    const t = await winFight(async () => { await ev('window.__eldoria.talk("supply_door")'); await say('Go in through'); await closeDialogue(); });
    steps.push(`     yard won after ${t} loss(es): ` + (await page.locator('[data-testid="battle-result"]').innerText()).replace(/\n+/g, ' | ').slice(0, 200));
    await shot('05-yard-result'); await tap('result-ok'); await page.waitForTimeout(800);
    await scenes('06-yard-scene');
    if ((await flag('fortress_yard')) !== true) throw new Error('yard flag');
    if ((await flag('whoseya')) !== 'freed') throw new Error('whoseya ' + (await flag('whoseya')));
    if ((await flag('scry_tags')) !== 1) throw new Error('scry tags ' + (await flag('scry_tags')));
  });
  const choice = si % 2 === 0 ? 'take' : 'slay';
  await step(`the inner keep with the ogre, then the chief (${choice})`, async () => {
    await closeDialogue();
    await ev('window.__eldoria.talk("keep_door")'); await say('Open the doors'); await closeDialogue();
    await inBattle('Inner Keep');
    const ogre = await ev('(() => { const o = window.__proto.battle.units.find((u) => u.id === "ogre"); return o ? o.size : null; })()');
    if (ogre !== 'large') throw new Error('ogre ' + ogre);
    await shot('07-keep');
    await winFight(async () => { await ev('window.__eldoria.talk("keep_door")'); await say('Open the doors'); await closeDialogue(); });
    await shot('08-keep-result'); await tap('result-ok'); await page.waitForTimeout(800);
    await scenes('09-keep-scene', choice);
    await see('end-window', 10000);
    const title = await page.locator('[data-testid="end-title"]').innerText();
    steps.push('     end: ' + title + ' / ' + (await page.locator('[data-testid="end-summary"]').innerText()).replace(/\s+/g, ' ').slice(0, 300));
    await shot('10-end');
    if (title !== 'Rank C') throw new Error('end title ' + title);
    if ((await flag('goblin_chief')) !== (choice === 'take' ? 'taken' : 'slain')) throw new Error('chief ' + (await flag('goblin_chief')));
    if ((await flag('guild_rank')) !== 'C') throw new Error('rank ' + (await flag('guild_rank')));
  });

  if (errs.length) { failed = true; steps.push(`FAIL page errors\n  ${errs.join('\n  ')}`); }
  if (fallbacks) steps.push(`     ${fallbacks} click(s) fell back to the element's own click()`);
  report.push(`== ${screen.name}`, ...steps);
  await ctx.close();
}

await browser.close();
console.log(report.join('\n'));
if (failed) process.exit(1);
