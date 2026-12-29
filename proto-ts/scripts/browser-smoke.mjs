// Headless check of the built game at phone and desktop size. Build, run 'npx vite preview', then: node scripts/browser-smoke.mjs http://localhost:4173/ screenshots
// Set CHROMIUM_PATH to use a Chromium binary instead of Playwright's own download.
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });
const sizes = [{ name: 'phone', w: 390, h: 844, mobile: true }, { name: 'desktop', w: 1280, h: 800, mobile: false }];
const report = [];
for (const sz of sizes) {
  const ctx = await browser.newContext({ viewport: { width: sz.w, height: sz.h }, isMobile: sz.mobile, hasTouch: sz.mobile, deviceScaleFactor: sz.mobile ? 2 : 1 });
  await prepareContext(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const steps = [];
  const shot = async (n) => page.screenshot({ path: `${out}/${sz.name}-${n}.png` });
  const step = async (n, fn) => {
    try { await fn(); steps.push(`ok   ${n}`); } catch (e) { steps.push(`FAIL ${n}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n}`).catch(() => {}); }
  };
  const tap = (id) => page.locator(`[data-testid="${id}"]`).first().click({ timeout: 4000 });
  const see = (id) => page.locator(`[data-testid="${id}"]`).first().waitFor({ timeout: 4000 });
  const closeTop = async () => { const b = page.locator('.win-close').last(); if (await b.count()) await b.click(); };
  const ev = (js) => page.evaluate(js);
  await step('load page', async () => { await page.goto(`${url}?seed=7`); await see('title'); await page.waitForTimeout(600); await shot('01-title'); });
  await step('new game', async () => { await tap('title-new'); await tap('newparty-custom'); await see('newparty-suggested'); await shot('02-new-party'); });
  await step('suggested party', async () => { await tap('newparty-suggested'); await page.waitForTimeout(300); await shot('03-party-picked'); await tap('newparty-start'); });
  await step('training asked', async () => { await see('prologue-skip'); await shot('04-training-ask'); await tap('prologue-skip'); });
  await step('classes', async () => { await tap('classes-suggested'); await tap('classes-next'); await tap('classes-done'); await page.waitForTimeout(800); await shot('05-field'); });
  await step('field running', async () => { const m = await ev('window.__eldoria.mode'); if (m !== 'field') throw new Error(`mode ${m}`); });
  await step('walk', async () => {
    const before = await ev('JSON.stringify(window.__eldoria.session.state.world)');
    for (const k of ['ArrowUp', 'ArrowUp', 'ArrowLeft']) { await page.keyboard.down(k); await page.waitForTimeout(260); await page.keyboard.up(k); await page.waitForTimeout(120); }
    const after = await ev('JSON.stringify(window.__eldoria.session.state.world)');
    if (before === after) throw new Error('did not move: ' + after);
    await shot('06-walked');
  });
  await step('talk to Veras', async () => { await ev('window.__eldoria.talk("veras")'); await see('dialogue'); await page.waitForTimeout(700); await shot('07-dialogue'); });
  await step('close dialogue', async () => {
    for (let i = 0; i < 12 && await page.locator('[data-testid="dialogue"]').count(); i++) {
      const opts = page.locator('[data-testid="dialogue-options"] button');
      if (await opts.count()) await opts.last().click(); else await page.locator('[data-testid="dialogue-box"]').click();
      await page.waitForTimeout(250);
    }
    await closeTop();
  });
  await step('menu', async () => { await page.locator('.scrim, .dlg').count().then(async (n) => { while (await page.locator('.win-close').count()) await page.locator('.win-close').last().click(); }); await ev('window.__eldoria.menu()'); await see('menu-tiles'); await shot('08-menu'); });
  await step('party sheet', async () => { await tap('menu-party'); await page.waitForTimeout(300); await shot('09-party'); await closeTop(); });
  await step('encyclopedia', async () => { await tap('menu-codex'); await page.waitForTimeout(300); await shot('10-codex'); });
  await step('encyclopedia fight clip', async () => {
    // A rule page with a fight clip: the clip fits the screen, and Next moves the caption on.
    try {
      await page.locator('[data-testid="codex-search"]').fill('Flanking');
      await tap('codex-item-rule.flanking');
      await see('codex-clip');
      const fits = async (what) => {
        const vp = page.viewportSize();
        const b = await page.locator('[data-testid="codex-clip-stage"]').boundingBox();
        if (!b || b.width > vp.width || b.height > vp.height * 0.7) throw new Error(`${what}: clip ${JSON.stringify(b)} does not fit ${vp.width}x${vp.height}`);
      };
      await fits(sz.name);
      const capSel = '[data-testid="codex-clip-caption"]';
      await page.waitForFunction((sel) => document.querySelector(sel)?.textContent, capSel, { timeout: 3000 });
      await tap('codex-clip-play');
      const before = await page.locator(capSel).textContent();
      await tap('codex-clip-next');
      await page.waitForFunction(([sel, b]) => document.querySelector(sel)?.textContent !== b, [capSel, before], { timeout: 3000 })
        .catch(() => { throw new Error('Next did not change the caption'); });
      await shot('10b-codex-clip');
      if (sz.mobile) {
        await page.setViewportSize({ width: sz.h, height: sz.w });
        await page.waitForTimeout(200);
        await fits('phone landscape');
        await shot('10c-codex-clip-landscape');
      }
    } finally {
      await page.setViewportSize({ width: sz.w, height: sz.h });
      await closeTop();
    }
  });
  await step('journal', async () => { await tap('menu-journal'); await page.waitForTimeout(300); await shot('11-journal'); await closeTop(); });
  await step('settings', async () => { await tap('menu-settings'); await page.waitForTimeout(300); await shot('12-settings'); await closeTop(); });
  await step('save to slot 1', async () => { await tap('menu-save'); await page.waitForTimeout(300); await tap('slot-slot1-save'); await page.waitForTimeout(300); const y = page.locator('[data-testid$="-yes"]'); if (await y.count()) await y.first().click(); await page.waitForTimeout(300); await shot('13-saved'); await closeTop(); });
  await step('close menu', async () => { while (await page.locator('.win-close').count()) await page.locator('.win-close').last().click(); await page.waitForTimeout(200); const p = await ev('window.__eldoria.game.scene.getScene("world").isPaused'); if (p) throw new Error('field still paused after closing every window'); });
  await step('shop', async () => { await ev('window.__eldoria.talk("veras")'); await page.waitForTimeout(200); });
  await step('battle start', async () => {
    while (await page.locator('.win-close').count()) await page.locator('.win-close').last().click();
    while (await page.locator('[data-testid="dialogue"],[data-testid="note"]').count()) { const o = page.locator('.dlg-options button'); if (await o.count()) await o.last().click(); else await page.locator('.dlg-box').first().click(); await page.waitForTimeout(150); }
    await ev('window.__eldoria.battle("gravewatch_ford")'); await page.waitForTimeout(1500);
    const m = await ev('window.__eldoria.mode'); if (m !== 'battle') throw new Error('mode ' + m);
    await shot('14-battle');
  });
  await step('battle tap', async () => { const c = page.locator('canvas:not(.minimap-canvas)'); const bb = await c.boundingBox(); await page.mouse.click(bb.x + bb.width * 0.3, bb.y + bb.height * 0.4); await page.waitForTimeout(500); await shot('15-battle-tap'); });
  // Phone only: the fight runs from the on-screen pad (D-270, D-271, D-272). R picks a foe, A opens the square menu,
  // L and R move the pick, A takes Attack, L and R turn the weapon, B goes back, A A attacks. The cross moves the cursor.
  await step('battle pad', async () => {
    if (!sz.mobile) return;
    const cdp = await ctx.newCDPSession(page);
    const st = () => ev(() => {
      const p = window.__proto, sc = p.scene, b = p.battle, u = sc.hero(), pl = sc.plan;
      return {
        hero: !!u, idle: p.isIdle(), menu: sc.menu ? sc.menu.items.map((i) => i.id) : null, sel: sc.menu ? sc.menu.sel : -1,
        plan: pl ? pl.kind : null, side: pl && pl.approach ? `${pl.approach.to.x},${pl.approach.to.y}` : null,
        cursor: sc.cursorAt ? `${sc.cursorAt.x},${sc.cursorAt.y}` : null, foes: b.units.filter((f) => f.side !== 'haterades' && !f.down).map((f) => `${f.pos.x},${f.pos.y}`),
        act: u ? JSON.stringify(sc.currentAct(u)) : '', hist: b.history.length, over: !!b.outcome(),
        heroAt: u ? `${u.pos.x},${u.pos.y}` : null, armed: !!sc.undoArmedAt, hint: document.querySelector('.pad-hint')?.textContent ?? '',
      };
    });
    const box = async (id) => {
      const r = await page.locator(`.gba-pad [data-testid="${id}"]`).first().boundingBox();
      if (!r) throw new Error(`${id} is not on screen`);
      const vp = page.viewportSize();
      if (r.width < 36 || r.height < 30) throw new Error(`${id} is ${Math.round(r.width)}x${Math.round(r.height)}, too small to tap`);
      if (r.x < 0 || r.y < 0 || r.x + r.width > vp.width || r.y + r.height > vp.height) throw new Error(`${id} is off screen: ${JSON.stringify(r)}`);
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    };
    const press = async (id) => { const c = await box(id); await page.touchscreen.tap(c.x, c.y); await page.waitForTimeout(180); return st(); };
    const cross = async (dir) => {
      const c = await box(`pad-${dir}`);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y, id: 1 }] });
      await page.waitForTimeout(120);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(150);
      return st();
    };
    const heroTurn = () => page.waitForFunction(() => { const p = window.__proto; return !!p && (!!p.battle.outcome() || (!!p.scene.hero() && p.isIdle())); }, null, { timeout: 30000 });
    const expect = (ok, what, s) => { if (!ok) throw new Error(`${what}: ${JSON.stringify(s)}`); };
    await heroTurn();
    while (await page.locator('.win-close').count()) await page.locator('.win-close').last().click();
    if (await ev(() => !!document.querySelector('#ui > .dlg, #ui > .scrim'))) throw new Error('a window covers the fight, so the pad cannot act');
    for (const id of ['btn-l', 'btn-r', 'btn-a', 'btn-b', 'pad-up', 'pad-down', 'pad-left', 'pad-right']) await box(id);
    // A portrait phone gets the pad deck (D-275): a line that says what A, B, L and R do, and the shortcut column.
    if (sz.mobile) {
      for (const id of ['pad-sc-aux', 'pad-sc-end', 'pad-sc-speed']) await box(id);
      // D-356: the context line has three parts at most and fits the deck.
      const hl = await ev(() => { const el = document.querySelector('.pad-hint'); return el ? { n: el.querySelectorAll('.pad-hint-part').length, sw: el.scrollWidth, cw: el.clientWidth } : null; });
      if (!hl || hl.n > 3 || hl.sw > hl.cw + 1) throw new Error(`the pad line does not fit: ${JSON.stringify(hl)}`);
      const hint = await page.locator('[data-testid="pad-hint"]').textContent();
      if (!/A/.test(hint ?? '')) throw new Error(`the pad deck has no button line: ${hint}`);
      steps.push(`     pad deck line: ${hint}`);
      const size = async (sel) => { const r = await page.locator(sel).first().boundingBox(); return r ? `${Math.round(r.width)}x${Math.round(r.height)}` : 'none'; };
      steps.push(`     pad sizes: cross ${await size('.gba-pad .pad-cross')}, A ${await size('[data-testid="btn-a"]')}, B ${await size('[data-testid="btn-b"]')}, End turn ${await size('[data-testid="pad-sc-end"]')}`);
      // D-279: the compact panel between map and pad, and the map above it, in css px.
      const lay = await ev(() => { const L = window.__proto.scene.L; const k = window.innerWidth / L.w; return { map: Math.round(L.map.h * k), panel: Math.round(L.hud.h * k), deck: Math.round((L.deck ?? 0) * k) }; });
      steps.push(`     heights: map ${lay.map}, panel ${lay.panel}, pad ${lay.deck}`);
      if (lay.panel > 100) throw new Error(`the panel is ${lay.panel} px tall, more than 100`);
      const cr = await page.locator('.gba-pad .pad-cross').boundingBox();
      if (!cr || cr.width < 180) throw new Error(`the cross is too small on a phone: ${JSON.stringify(cr)}`);
      // D-280: the cross and A/B sit right under the strip, with the context line at the bottom of the deck.
      const dk = await page.locator('.gba-pad.deck').boundingBox();
      const ab = await page.locator('[data-testid="btn-a"]').boundingBox();
      const vh = await ev(() => window.innerHeight);
      if (dk && cr && ab) {
        steps.push(`     pad position: cross top ${Math.round(cr.y - dk.y)} px below the deck top, cross centre at ${Math.round(100 * (cr.y + cr.height / 2) / vh)}% of the screen, A centre at ${Math.round(100 * (ab.y + ab.height / 2) / vh)}%`);
        if (cr.y - dk.y > 50) throw new Error(`the cross sits ${Math.round(cr.y - dk.y)} px below the deck top, more than 50`);
      }
    }
    let s = await st();
    steps.push(`     pad: the turn starts with the cursor ${s.foes.includes(s.cursor) ? 'on a foe in reach' : 'on the hero'}`);
    if (s.plan) s = await press('btn-b');
    expect(!s.plan && !s.menu, 'B clears the preview from the tap before', s);
    const c0 = (await st()).cursor;
    s = await cross('right');
    expect(s.cursor && s.cursor !== c0, 'the cross moves the cursor', s);
    // D-284: A on an open square in reach shows the route at once (no menu); B drops it.
    const open = await ev(() => { const sc = window.__proto.scene; const u = sc.hero(); const k = [...sc.moves.keys()].find((q) => { const [x, y] = q.split(',').map(Number); return !sc.battle.unitAt({ x, y }) && (x !== u.pos.x || y !== u.pos.y); }); if (!k) return null; const [x, y] = k.split(',').map(Number); sc.setCursor({ x, y }); return k; });
    if (open) {
      s = await press('btn-a');
      expect(!s.menu && (s.plan === 'move' || s.plan === 'step'), 'A on an open square previews the move with no menu', s);
      steps.push(`     pad: A on ${open} previewed a ${s.plan}, the next A moves`);
      s = await press('btn-b');
      expect(!s.plan && !s.menu, 'B drops the move preview', s);
      // D-356: B undoes only on a second press. Move, B arms the undo, B again takes the move back.
      const from = s.heroAt;
      await ev(`window.__proto.scene.setCursor({ x: ${open.split(',')[0]}, y: ${open.split(',')[1]} })`);
      await press('btn-a');
      s = await press('btn-a');
      await heroTurn();
      s = await st();
      if (s.heroAt !== from && !s.over) {
        s = await press('btn-b');
        expect(s.armed && s.heroAt !== from, 'the first B after a move arms the undo and moves nothing', s);
        s = await press('btn-b');
        expect(!s.armed && s.heroAt === from, 'the second B undoes the move', s);
        steps.push('     pad: B, B undid the move; one B only armed it');
      }
    }
    // D-277: the map menu's Units, Status and Options windows, the hero's Equip window, and the speed shortcut.
    if (sz.mobile) {
      const vp = page.viewportSize();
      const win = async (open, id, rowSel) => {
        await ev(open);
        const w = page.locator(`[data-testid="${id}-close"]`);
        await w.waitFor({ timeout: 3000 });
        const n = rowSel ? await page.locator(rowSel).count() : 0;
        if (rowSel) {
          if (!n) throw new Error(`${id} shows no rows`);
          const r = await page.locator(rowSel).first().boundingBox();
          if (!r || r.height < 36 || r.x < 0 || r.x + r.width > vp.width) throw new Error(`${id} row does not fit: ${JSON.stringify(r)}`);
        }
        const text = (await page.locator('.scrim').last().textContent()) ?? '';
        await w.click();
        await page.waitForTimeout(150);
        return { n, text };
      };
      const units = await win(() => window.__proto.scene.openUnits(), 'battle-units', '[data-testid^="battle-unit-"]');
      const status = await win(() => window.__proto.scene.openStatus(), 'battle-status');
      if (!/Round/.test(status.text) || !/Win/.test(status.text)) throw new Error(`Status lacks round or win: ${status.text}`);
      const opts = await win(() => window.__proto.scene.openOptions(), 'battle-options', '[data-testid^="battle-opt-"]');
      const equip = await win(() => window.__proto.scene.openEquip(window.__proto.scene.hero()), 'battle-equip', '[data-testid^="battle-equip-"]');
      steps.push(`     windows: ${units.n} units, status, ${opts.n} option buttons, ${equip.n} weapons`);
      const speed0 = await page.getByTestId('pad-sc-speed').textContent();
      await press('pad-sc-speed');
      const speed1 = await page.getByTestId('pad-sc-speed').textContent();
      if (speed1 === speed0) throw new Error(`the speed shortcut did not change: ${speed0}`);
      await press('pad-sc-speed');
      await press('pad-sc-speed');
      const speed3 = await page.getByTestId('pad-sc-speed').textContent();
      if (speed3 !== speed0) throw new Error(`three taps should come back to ${speed0}, got ${speed3}`);
      steps.push(`     speed: ${speed0} -> ${speed1} -> back to ${speed3}`);
    }
    let attacked = false;
    for (let turn = 0; turn < 4 && !attacked; turn++) {
      await heroTurn();
      s = await st();
      if (s.over) break;
      s = await press('btn-r');
      expect(s.foes.includes(s.cursor), 'R puts the cursor on a foe', s);
      if (!s.plan) {
        // No action reaches a foe this turn: R only points.
        steps.push(`     pad: no foe in reach on turn ${turn + 1}, ending the turn`);
        const e = await ev(() => window.__proto.buttonToClient('end'));
        if (e) await page.touchscreen.tap(e.x, e.y);
        else {
          // The pad deck (D-275): End turn sits beside the cross and asks once before it ends the turn.
          // D-288: End turn takes two taps. The first arms it ("Tap again to end turn"); any other press puts it back.
          const h0 = (await st()).hist;
          await press('pad-sc-end');
          expect(/Tap again to end turn/.test(await page.getByTestId('pad-sc-end').textContent()), 'one tap on End turn asks for a second tap', {});
          expect((await st()).hist === h0, 'one tap on End turn does not end the turn', {});
          await press('btn-b');
          expect((await page.getByTestId('pad-sc-end').textContent()) === 'End turn', 'another press puts End turn back', {});
          expect((await st()).hist === h0, 'End turn put back does not end the turn', {});
          await press('pad-sc-end');
          await page.waitForTimeout(250);
          await press('pad-sc-end');
          steps.push('     pad: End turn took two taps; B between them put it back');
        }
        await page.waitForTimeout(400);
        continue;
      }
      // D-356: R shows the forecast at once; L turns the action and keeps it; R again keeps a forecast.
      expect(['attack', 'cast', 'throw'].includes(s.plan) && !s.menu, 'R shows the attack forecast', s);
      // D-357: the box over the forecast names the action L steps, and matches the forecast's weapon.
      if (await ev(() => { const sc = window.__proto.scene; return sc.ringEl !== null && sc.ringEl !== undefined; })) {
        const ring = await page.getByTestId('ring-name').innerText();
        const used = await ev(() => { const sc = window.__proto.scene, u = sc.hero(), pl = sc.plan; return pl && pl.kind === 'attack' ? u.attacks[pl.weapon].name : ''; });
        if (used && !ring.includes(used)) throw new Error(`the box reads ${ring} but the forecast uses ${used}`);
        steps.push(`     pad: the box reads ${ring.replace(/\s+/g, ' ')}`);
      }
      const act0 = s.act;
      const turned = await press('btn-l');
      steps.push(`     pad: L turned ${act0} to ${turned.act}`);
      expect(turned.plan, 'L keeps the forecast', turned);
      s = await press('btn-r');
      expect(s.plan && s.foes.includes(s.cursor), 'R keeps a forecast on a foe', s);
      if (s.side) steps.push(`     pad: Attack walks to ${s.side} first`);
      // Start on a forecast opens the foe's menu with Details; B closes it.
      { const r = await page.locator('.gba-pad [data-testid="btn-menu"]').first().boundingBox(); await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await page.waitForTimeout(180); s = await st(); }
      expect(s.menu && s.menu.includes('details'), "Start on a forecast opens the foe's menu", s);
      s = await press('btn-b');
      expect(!s.menu && !s.armed, 'B closes the menu', s);
      // A on the foe previews the attack straight away (no menu), as a tap does.
      s = await press('btn-a');
      expect(s.plan && !s.menu, 'A on the foe shows the forecast with no menu', s);
      // One B clears the forecast and undoes nothing.
      const before = s.heroAt;
      s = await press('btn-b');
      expect(!s.plan && !s.menu && s.heroAt === before, 'one B clears the forecast', s);
      s = await press('btn-r');
      expect(s.plan, 'R brings the forecast back', s);
      const h0 = s.hist;
      s = await press('btn-a');
      await page.waitForFunction((h) => window.__proto.battle.history.length > h, h0, { timeout: 5000 });
      attacked = true;
      steps.push('     pad: A attacked');
      // D-277: the roll line shows the d20, the total and the AC.
      await page.waitForFunction(() => /d20 \d+ [+-]\d+ = \d+ vs AC \d+/.test(document.querySelector('[data-testid="roll-line"]')?.textContent ?? ''), null, { timeout: 5000 });
      steps.push(`     roll line: ${await page.getByTestId('roll-line').textContent()}`);
    }
    if (!attacked && !(await st()).over) throw new Error('no attack by the pad in 4 turns');
    await shot('15b-battle-pad');
  });
  await step('battle end', async () => { const o = await ev('window.__eldoria.finishBattle()'); await see('battle-result'); await page.waitForTimeout(300); await shot('16-result'); steps.push(`     outcome ${o}`); await tap('result-ok'); await page.waitForTimeout(400); });
  await step('back in field', async () => { const m = await ev('window.__eldoria.mode'); if (m !== 'field') throw new Error('mode ' + m); const p = await ev('window.__eldoria.game.scene.getScene("world").isPaused'); if (p) throw new Error('field paused after result'); await shot('17-after-battle'); });
  await step('camp rest', async () => { await ev('window.__eldoria.rest()'); await see('camp-ok'); await tap('camp-ok'); });
  await step('quit and continue', async () => { await ev('window.__eldoria.menu()'); await tap('menu-quit'); await page.waitForTimeout(300); const y = page.locator('[data-testid$="-yes"]'); if (await y.count()) await y.first().click(); await see('title-continue'); await shot('18-title-continue'); await tap('title-continue'); await page.waitForTimeout(800); const m = await ev('window.__eldoria.mode'); if (m !== 'field') throw new Error('mode ' + m); await shot('19-continued'); });
  report.push(`== ${sz.name} ${sz.w}x${sz.h}`, ...steps, ...(errors.length ? errors.map((e) => `ERR  ${e}`) : ['no page errors']));
  await ctx.close();
}
await browser.close();
console.log(report.join('\n'));
if (report.some((l) => l.startsWith('FAIL') || l.startsWith('ERR'))) process.exitCode = 1;
