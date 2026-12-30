// The Giant Owl Egg, in the built game.
// Phone: lure path (buy bait from Hesper, lure the hen, hand over the egg, 120 + 80 gp).
// Desktop: fight path (attack the hen, win, hand over the egg, 120 gp, no bonus). The menu has no Camp tile (D-350).
// The story is moved forward by the page's test hooks (talk, battle, finishBattle, rest) and one flag (ford_cleared, with
// the quest set to available as the story engine's quest refresh would),
// so this checks the new content, not the walk to it (scripts/browser-walk.mjs does the walk). Last, the Map window
// must show the roost with the egg taken, and its "Travel here" must take the party to the North Road (D-351).
// Usage: node scripts/browser-owl-camp.mjs <url> <outdir>   (CHROMIUM_PATH optional, as in the other scripts)
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots/owl'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });
const report = [];
for (const sz of [{ name: 'phone', w: 390, h: 844, mobile: true, path: 'lure' }, { name: 'desktop', w: 1280, h: 800, mobile: false, path: 'fight' }]) {
  const ctx = await browser.newContext({ viewport: { width: sz.w, height: sz.h }, isMobile: sz.mobile, hasTouch: sz.mobile, deviceScaleFactor: sz.mobile ? 2 : 1 });
  await prepareContext(ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
  const steps = [];
  let failed = false;
  const shot = (n) => page.screenshot({ path: `${out}/owl-${sz.name}-${n}.png` });
  const tap = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: 4000 });
  const see = (id, timeout = 5000) => page.locator(`[data-testid="${id}"]`).first().waitFor({ timeout });
  const ev = (js) => page.evaluate(js);
  const gold = () => ev('window.__eldoria.session.gold');
  const flag = (f) => ev(`window.__eldoria.session.state.story.flags[${JSON.stringify(f)}]`);
  const quest = () => ev('window.__eldoria.session.state.story.quests.giant_owl_egg');
  const step = async (n, fn) => {
    if (failed) { steps.push(`skip ${n}`); return; }
    try { await fn(); steps.push(`ok   ${n}`); } catch (e) { failed = true; steps.push(`FAIL ${n}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n.replace(/\W+/g, '-')}`).catch(() => {}); }
  };
  const say = async (start) => {
    await see('dialogue');
    for (let i = 0; i < 20; i++) {
      const b = page.locator('[data-testid="dialogue-options"] button', { hasText: start });
      if (await b.count()) { await b.first().click({ timeout: 4000 }); await page.waitForTimeout(250); return; }
      await page.locator('[data-testid="dialogue-box"]').last().click(); await page.waitForTimeout(150);
    }
    throw new Error('no option ' + start + ': ' + await page.locator('[data-testid="dialogue"]').last().innerText());
  };
  const closeDialogue = async () => {
    for (let i = 0; i < 10 && await page.locator('[data-testid="dialogue"]').count(); i++) {
      const o = page.locator('[data-testid="dialogue-options"] button');
      if (await o.count()) await o.last().click(); else await page.locator('[data-testid="dialogue-box"]').last().click();
      await page.waitForTimeout(200);
    }
  };
  const closeWindows = async () => { while (await page.locator('.win-close').count()) { await page.locator('.win-close').last().click(); await page.waitForTimeout(100); } };

  await step('new game, ford already cleared', async () => {
    await page.goto(`${url}?seed=7`); await see('title');
    await tap('title-new'); await tap('newparty-custom'); await tap('newparty-suggested'); await tap('newparty-start'); await tap('prologue-skip'); await tap('classes-suggested'); await tap('classes-next'); await tap('classes-done');
    await page.waitForTimeout(600);
    await ev(`(() => { const s = window.__eldoria.session; s.update((st) => { st.story.flags.ford_cleared = true; if (st.story.quests.giant_owl_egg === 'hidden') st.story.quests.giant_owl_egg = 'available'; }); })()`);
  });
  await step('Hesper offers the job; the Journal lists it', async () => {
    await ev('window.__eldoria.talk("hesper")'); await see('dialogue'); await page.waitForTimeout(300); await shot('01-hesper');
    await say("We'll take the job"); await closeDialogue();
    if ((await quest()) !== 'active') throw new Error('quest ' + (await quest()));
    await ev('window.__eldoria.menu()'); await tap('menu-journal'); await page.waitForTimeout(400);
    const txt = await page.locator('[data-testid="journal"]').first().innerText().catch(() => page.locator('.win').last().innerText());
    if (!/Giant Owl Egg/i.test(txt)) throw new Error('journal: ' + txt.slice(0, 200));
    await shot('02-journal'); await closeWindows();
  });
  const startGold = await gold().catch(() => 0);
  if (sz.path === 'lure') {
    await step('buy the mutton (15 gp)', async () => {
      const g0 = await gold();
      await ev('window.__eldoria.talk("hesper")'); await say('Buy a side of mutton'); await closeDialogue();
      if ((await flag('owl_bait')) !== true) throw new Error('no bait');
      if ((await gold()) !== g0 - 15) throw new Error(`gold ${g0} -> ${await gold()}`);
    });
  }
  await step('go to the roost (save, then continue)', async () => {
    await ev(`(() => { const s = window.__eldoria.session; s.state.world = { map: 'owl_roost', x: 1, y: 5, facing: 'right' }; })()`);
    await ev('window.__eldoria.rest()'); await tap('camp-ok');
    await ev('window.__eldoria.menu()'); await tap('menu-quit'); await page.waitForTimeout(300);
    const y = page.locator('[data-testid$="-yes"]'); if (await y.count()) await y.first().click();
    await tap('title-continue'); await page.waitForTimeout(1200);
    const m = await ev('window.__eldoria.session.state.world.map'); if (m !== 'owl_roost') throw new Error('map ' + m);
    await shot('03-roost');
  });
  if (sz.path === 'lure') {
    await step('lure the hen off and take the egg', async () => {
      await ev('window.__eldoria.talk("owl_nest")'); await see('dialogue'); await page.waitForTimeout(300); await shot('04-nest');
      await say('Lure her off'); await closeDialogue();
      if ((await flag('owl_egg')) !== 'carried') throw new Error('egg ' + (await flag('owl_egg')));
      if ((await flag('owl_hen')) === 'slain') throw new Error('hen slain');
    });
  } else {
    await step('Settings: set Battle speed to Fast', async () => {
      await ev('window.__eldoria.menu()'); await tap('menu-settings'); await see('set-battleSpeed');
      await tap('set-battleSpeed-fast'); await page.waitForTimeout(200); await shot('03b-speed');
      const sp = await ev('window.__eldoria.session.state.settings.battleSpeed');
      if (sp !== 'fast') throw new Error('battleSpeed ' + sp);
      await closeWindows();
    });
    await step('attack the hen and win', async () => {
      await ev('window.__eldoria.talk("owl_nest")'); await say('Attack the hen'); await page.waitForTimeout(1500);
      if ((await ev('window.__eldoria.mode')) !== 'battle') throw new Error('mode ' + (await ev('window.__eldoria.mode')));
      await shot('04-owl-battle');
      // Battle speed Fast reaches the scene through the live hook: a 1000 ms animation plays in 350 ms.
      const ms = await ev('window.__proto.scene.ms(1000)');
      if (ms !== 350) throw new Error('battle speed not applied: ' + ms);
      // Tap the hen while she is out of reach: her danger area shows in pink, and the forecast says so.
      await page.waitForFunction(() => window.__proto && window.__proto.isIdle(), null, { timeout: 8000 });
      const henAt = await ev(`(() => { const b = window.__proto.battle; const h = b.units.find((u) => u.side === 'monsters'); return b.current().side === 'haterades' ? window.__proto.tileToClient(h.pos.x, h.pos.y) : null; })()`);
      if (henAt) {
        await page.mouse.click(henAt.x, henAt.y); await page.waitForTimeout(300);
        const st = await ev(`(() => { const sc = window.__proto.scene; return { on: sc.dangerOf, text: sc.ui.warn.text + ' ' + sc.ui.fc.text }; })()`);
        steps.push(`     danger: ${st.on ? 'shown' : 'none'} | ${st.text.replace(/\s+/g, ' ').trim().slice(0, 120)}`);
        if (st.on && !/Pink squares|strike almost anywhere/.test(st.text)) throw new Error('danger shown without its note');
        await shot('04b-owl-danger');
      }
      for (let t = 0; t < 8; t++) {
        const o = await ev('window.__eldoria.finishBattle()'); await see('battle-result');
        if (o === 'haterades') break;
        await tap('result-ok'); await page.waitForTimeout(300); await ev('window.__eldoria.rest()'); await tap('camp-ok');
        await ev('window.__eldoria.talk("owl_nest")'); await say('Fight her'); await page.waitForTimeout(1200);
      }
      const lines = await page.locator('[data-testid="battle-result"]').innerText();
      steps.push('     result: ' + lines.replace(/\n+/g, ' | ').slice(0, 300));
      if (!/fallen heroes too/.test(lines)) throw new Error('no XP line');
      if (/grew closer/.test(lines)) throw new Error('a camp bond line is still in the result (D-350)');
      await shot('05-owl-result'); await tap('result-ok'); await page.waitForTimeout(600); await closeDialogue();
      if ((await flag('owl_egg')) !== 'carried') {
        // After the fight the egg is on the nest: take it.
        await ev('window.__eldoria.talk("owl_nest")'); await see('dialogue'); await shot('05b-nest-after');
        const take = page.locator('[data-testid="dialogue-options"] button', { hasText: /egg/i });
        if (await take.count()) await take.first().click();
        await closeDialogue();
      }
      if ((await flag('owl_egg')) !== 'carried') throw new Error('egg ' + (await flag('owl_egg')));
    });
  }
  await step('hand the egg to Hesper; the quest is done and paid', async () => {
    const g0 = await gold();
    await ev(`(() => { const s = window.__eldoria.session; s.state.world = { map: 'eldoria_market', x: 11, y: 6, facing: 'up' }; })()`);
    await ev('window.__eldoria.talk("hesper")'); await see('dialogue'); await page.waitForTimeout(300); await shot('06-deliver');
    await say('Hand over the egg'); await closeDialogue();
    const pay = (await gold()) - g0;
    steps.push(`     paid ${pay} gp (start ${startGold})`);
    if ((await quest()) !== 'done') throw new Error('quest ' + (await quest()));
    if (pay !== (sz.path === 'lure' ? 200 : 120)) throw new Error('pay ' + pay);
  });
  await step('the menu has no Camp tile (camp talks removed, D-350)', async () => {
    await ev('window.__eldoria.menu()'); await see('menu-tiles');
    if (await page.locator('[data-testid="menu-camp"]').count()) throw new Error('the Camp tile is still in the menu');
    await closeWindows();
  });
  await step('the Map shows the roost and what happened there', async () => {
    await ev('window.__eldoria.menu()'); await tap('menu-map'); await see('map-drawing'); await page.waitForTimeout(300); await shot('09-map');
    if (!(await page.locator('[data-testid="map-drawing"] svg .wm-ring').count())) throw new Error('no "you are here" ring');
    const roost = await page.locator('[data-testid="map-place-owl_roost"]').innerText();
    steps.push('     ' + roost.replace(/\s+/g, ' ').trim());
    if (!roost.includes('Egg taken')) throw new Error('roost card: ' + roost);
    await closeWindows();
  });
  await step('fast travel from the Map to the North Road (D-351)', async () => {
    await ev(`window.__eldoria.session.unlock('place.north-road')`);
    await ev('window.__eldoria.menu()'); await tap('menu-map'); await see('map-drawing');
    await tap('map-travel-north_road'); await page.waitForTimeout(900); await shot('10-travelled');
    const at = await ev('window.__eldoria.session.state.world.map');
    steps.push(`     now on ${at}`);
    if (at !== 'north_road') throw new Error('after travel the party is on ' + at);
    if (await page.locator('[data-testid="map"]').count()) throw new Error('the Map is still open after travel');
    if ((await ev('window.__eldoria.mode')) !== 'field') throw new Error('not on the field after travel');
  });
  await step('the North Road bandits step out as the party arrives, and the party pays the toll (D-355)', async () => {
    if ((await flag('ford_cleared')) !== true) { steps.push('     skipped: the ford is not cleared'); return; }
    const g0 = await gold();
    await see('dialogue', 4000);
    // The line types out letter by letter: wait for it.
    const line = await page.waitForFunction(() => {
      const d = [...document.querySelectorAll('[data-testid="dialogue"]')].pop();
      return d && /block the road/.test(d.textContent || '') ? d.textContent : null;
    }, null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(async () => page.locator('[data-testid="dialogue"]').last().innerText());
    steps.push('     ' + String(line).replace(/\s+/g, ' ').slice(0, 120));
    if (!/block the road/.test(String(line))) throw new Error('no ambush line: ' + line);
    await shot('10b-ambush');
    await say('Pay the toll'); await closeDialogue();
    if ((await flag('bandits_north_road')) !== 'paid') throw new Error('band not paid: ' + (await flag('bandits_north_road')));
    if (g0 - (await gold()) !== 50) throw new Error('toll ' + (g0 - (await gold())));
  });
  await step('fast travel to Bandit Woods, one of the new field maps (D-353)', async () => {
    await ev(`window.__eldoria.session.unlock('place.bandit-woods')`);
    // Rank E brings the roaming foe groups (D-355); the screenshot shows the wolves and worgs on the map.
    await ev(`window.__eldoria.session.state.story.flags.guild_rank = 'E'`);
    await ev('window.__eldoria.menu()'); await tap('menu-map'); await see('map-drawing'); await shot('11-region-map');
    await tap('map-travel-bandit_woods'); await page.waitForTimeout(1200); await shot('12-bandit-woods');
    const at = await ev('window.__eldoria.session.state.world.map');
    steps.push(`     now on ${at}`);
    if (at !== 'bandit_woods') throw new Error('after travel the party is on ' + at);
  });
  if (sz.path === 'fight') {
    await step('Power Attack: the action bar offers it and the forecast shows the trade', async () => {
      await ev('window.__eldoria.battle("gravewatch_ford")'); await page.waitForTimeout(1500);
      const idle = () => page.waitForFunction(() => window.__proto && window.__proto.isIdle(), null, { timeout: 15000 });
      await idle();
      const who = () => ev(`(() => { const b = window.__proto.battle; const u = b.current(); return { hero: u.side === 'haterades', name: u.short, pa: u.side === 'haterades' && u.attacks.some((a) => b.powerAttackMax(u, a) > 0) }; })()`);
      let w = await who();
      for (let i = 0; i < 12 && !w.pa; i++) {
        if (w.hero) {
          if (!(await ev('window.__proto.sheetOpen()'))) { const m = await ev("window.__proto.buttonToClient('view')"); if (m) await page.mouse.click(m.x, m.y); else await ev("window.__proto.command('view')"); await page.waitForTimeout(150); }
          const at = await ev("window.__proto.buttonToClient('auto')"); if (at) await page.mouse.click(at.x, at.y); else await ev("window.__proto.command('auto')");
        }
        await page.waitForTimeout(400); await idle(); w = await who();
      }
      if (!w.pa) throw new Error('no hero with Power Attack came up');
      const label = () => ev("window.__proto.label('act')");
      for (let i = 0; i < 8 && !/Power/.test(await label()); i++) {
        const at = await ev("window.__proto.buttonToClient('act')"); if (at) await page.mouse.click(at.x, at.y); else await ev("window.__proto.command('act')"); await page.waitForTimeout(200);
      }
      if (!/Power/.test(await label())) throw new Error('action bar: ' + (await label()));
      const trade = await ev(`(() => { const b = window.__proto.battle; const u = b.current(); const a = u.attacks.find((x) => b.powerAttackMax(u, x) > 0); const f = b.foesOf(u).filter((x) => !x.down)[0]; return { max: b.powerAttackMax(u, a), best: b.bestPower(u, f, a, false), foe: f.short, ac: f.ac }; })()`);
      steps.push(`     ${w.name}: bar "${(await label()).replace(/\s+/g, ' ')}", up to ${trade.max} points, best ${trade.best} against ${trade.foe} (AC ${trade.ac})`);
      await shot('11-power-attack');
    });
  }
  if (sz.path === 'lure') {
    await step('Phone: the ring box sits under the forecast card and the zoom row fades (D-361)', async () => {
      await ev('window.__eldoria.battle("gravewatch_ford")'); await page.waitForTimeout(1500);
      const idle = () => page.waitForFunction(() => window.__proto && window.__proto.isIdle(), null, { timeout: 15000 });
      await idle(); await closeWindows();
      const padTap = async (id) => { const b = await page.locator(`.gba-pad [data-testid="${id}"]`).first().boundingBox(); if (!b) throw new Error(`no ${id}`); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(250); };
      const card = () => ev(`(() => { const c = document.querySelector('[data-testid="duel-card"]'); return c ? c.getBoundingClientRect().toJSON() : null; })()`);
      let c = null;
      for (let i = 0; i < 12 && !c; i++) {
        const hero = await ev("(() => { const b = window.__proto.battle; const u = b.current(); return u.side === 'haterades' && u.attacks.some((a) => b.powerAttackMax(u, a) > 0); })()");
        if (hero) { await padTap('btn-r'); c = await card(); if (c) break; }
        if (await ev('!!window.__proto.battle.outcome()')) break;
        await ev("window.__proto.command('auto')"); await page.waitForTimeout(400); await idle();
      }
      if (!c) throw new Error('no forecast card came up for a hero with Power Attack');
      // L to the Power Attack entry when it reaches this foe; the box is checked either way.
      for (let i = 0; i < 4 && !/Power/.test(await ev("window.__proto.label('act')")); i++) await padTap('btn-l');
      await page.waitForTimeout(300);
      c = await card();
      const ring = await ev(`(() => { const r = document.querySelector('[data-testid="ring-row"]'); return r ? r.getBoundingClientRect().toJSON() : null; })()`);
      if (!ring || !c) throw new Error(`ring ${JSON.stringify(ring)} card ${JSON.stringify(c)}`);
      if (ring.top < c.bottom - 1) throw new Error(`the ring box (top ${ring.top}) is not under the card (bottom ${c.bottom})`);
      if (ring.top - c.bottom > 80) throw new Error(`the ring box is far from the card: ${ring.top - c.bottom}px`);
      const zoom = await ev("(() => { const b = window.__proto.scene.buttons; return ['mapView', 'zoomOut', 'zoomIn', 'zoomFit'].filter((n) => b[n]).map((n) => b[n].bg.alpha); })()");
      if (zoom.some((a) => a > 0.05)) throw new Error(`the zoom row still shows: ${zoom.join(',')}`);
      const names = await ev(`[...document.querySelectorAll('[data-testid="ring-prev-name"], [data-testid="ring-name"] b, [data-testid="ring-next-name"]')].map((e) => e.textContent).join(' | ')`);
      steps.push(`     ring: ${names}; card bottom ${Math.round(c.bottom)}, ring top ${Math.round(ring.top)}; zoom alpha ${zoom.join(',')}`);
      await shot('12-ring-under-card');
      await page.screenshot({ path: `${out}/owl-phone-12-ring-under-card.jpg`, type: 'jpeg', quality: 70 });
      if (process.env.PRINT_SHOTS) {
        const b64 = (await page.screenshot({ type: 'jpeg', quality: 70 })).toString('base64');
        for (let i = 0, n = Math.ceil(b64.length / 60000); i < n; i++) console.log(`SHOT ring-under-card ${i + 1}/${n} ${b64.slice(i * 60000, (i + 1) * 60000)}`);
      }
      // B clears the forecast: the zoom row comes back.
      await padTap('btn-b'); await page.waitForTimeout(400);
      if (!(await card())) {
        const back = await ev("(() => { const b = window.__proto.scene.buttons; return ['zoomFit'].filter((n) => b[n]).map((n) => b[n].bg.alpha); })()");
        steps.push(`     after B: zoom alpha ${back.join(',')}`);
      }
      // End the fight, so the next step starts on the field as before.
      await ev('window.__eldoria.finishBattle()');
      await see('result-ok', 8000); await tap('result-ok'); await page.waitForTimeout(800); await closeWindows();
      if ((await ev('window.__eldoria.mode')) === 'battle') throw new Error('still in the fight after the result');
    });
    await step('Left-hand layout: battle buttons and zoom swap sides', async () => {
      await ev('window.__eldoria.menu()'); await tap('menu-settings'); await see('set-leftHand');
      await tap('set-leftHand-switch'); await page.waitForTimeout(200);
      if ((await ev('window.__eldoria.session.state.settings.leftHand')) !== true) throw new Error('leftHand not set');
      await closeWindows();
      await ev('window.__eldoria.battle("gravewatch_ford")'); await page.waitForTimeout(1500);
      if ((await ev('window.__eldoria.mode')) !== 'battle') throw new Error('mode ' + (await ev('window.__eldoria.mode')));
      await page.waitForFunction(() => window.__proto && window.__proto.isIdle(), null, { timeout: 8000 });
      const at = await ev(`(() => ({ kind: window.__proto.layout(), zoom: window.__proto.buttonToClient('zoomFit'), confirm: window.__proto.buttonToClient('confirm') }))()`);
      steps.push(`     ${at.kind}: zoom Fit at x ${Math.round(at.zoom.x)}${at.confirm ? `, Confirm at x ${Math.round(at.confirm.x)}` : ''}`);
      steps.push(`     ${at.confirm ? '' : 'pad deck: no Confirm button on the map (A confirms)'}`);
      if (at.kind === 'portrait' && !(at.zoom.x < sz.w / 2 && (!at.confirm || at.confirm.x < sz.w / 2))) throw new Error('buttons not on the left');
      await shot('10-left-hand');
    });
  }
  await ctx.close();
  report.push(`== ${sz.name} ${sz.w}x${sz.h} (${sz.path})`, ...steps, ...(errs.length ? errs.map((e) => `ERR  ${e}`) : ['no page errors']));
}
await browser.close();
console.log(report.join('\n'));
if (report.some((l) => l.startsWith('FAIL') || l.startsWith('ERR') || l.startsWith('skip'))) process.exitCode = 1;
