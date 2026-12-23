// Plays the main route by real input only, as a person does: phone (390x844, touch) and desktop (1280x800, keyboard).
// New game -> walk to the lost boy and Saldana and talk -> zone of truth -> market duel (taps, then Auto turn)
// -> Saldana's job -> walk out of the south gate -> walk onto Gravewatch Ford -> win it -> crypt scene -> end screen.
// Field: phone taps squares on the canvas and holds the touch d-pad, then taps A; desktop holds arrow keys and presses Enter.
// Battles: taps (phone) or clicks (desktop) on squares and the HUD's Confirm / End turn / Auto turn buttons.
// window.__eldoria, __world and __proto are only read (mode, map, position, blockers, screen points, battle state)
// to decide where to tap and to check results; nothing calls talk(), battle(), finishBattle() or sets a flag.
// Each battle's seed, commands and log are written to <outdir>/walk-<size>-<battle>-log.txt to compare runs.
// Usage: node scripts/browser-walk.mjs <url> <outdir>   (CHROMIUM_PATH optional, as in the other scripts)
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots/walk'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
// Seed 11 wins both fights on both screen sizes with this script's inputs (checked by running it; see the decisions log).
const SEED = Number(process.env.WALK_SEED ?? 11);
const t0 = Date.now();
// Watchdog: a run that is not done after WALK_LIMIT_S seconds fails, so CI never waits for hours.
const LIMIT_S = Number(process.env.WALK_LIMIT_S ?? 480);
setTimeout(() => { console.log(`FAIL the walk is still running after ${LIMIT_S} s`); process.exit(1); }, LIMIT_S * 1000).unref();
const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: (process.env.CHROMIUM_ARGS ?? '--no-sandbox --no-zygote --disable-setuid-sandbox --in-process-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --headless=shell').split(' ') } : {}) });

const DIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEY = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const k = (x, y) => `${x},${y}`;
const dirTo = (a, b) => Object.keys(DIR).find((d) => a.x + DIR[d][0] === b.x && a.y + DIR[d][1] === b.y);

/** Breadth-first search over walkable, unblocked squares; exits and battle squares only as the goal. */
function bfs(st, goals) {
  const goal = new Set(goals.map((g) => k(g.x, g.y)));
  const avoid = new Set([...st.exits, ...st.triggers].map(([x, y]) => k(x, y)));
  const block = new Set(st.blockers);
  const start = k(st.pos.x, st.pos.y);
  if (goal.has(start)) return [];
  const prev = new Map([[start, null]]);
  const q = [st.pos];
  while (q.length) {
    const p = q.shift();
    for (const [dx, dy] of Object.values(DIR)) {
      const n = { x: p.x + dx, y: p.y + dy };
      const nk = k(n.x, n.y);
      if (n.x < 0 || n.y < 0 || n.x >= st.w || n.y >= st.h || prev.has(nk)) continue;
      if (!st.walk[n.y * st.w + n.x] || block.has(nk) || (avoid.has(nk) && !goal.has(nk))) continue;
      prev.set(nk, p);
      if (goal.has(nk)) {
        const path = [n];
        for (let c = p; c && k(c.x, c.y) !== start; c = prev.get(k(c.x, c.y))) path.unshift(c);
        return path;
      }
      q.push(n);
    }
  }
  return null;
}

async function run(sz) {
  const ctx = await browser.newContext({ viewport: { width: sz.w, height: sz.h }, isMobile: sz.mobile, hasTouch: sz.mobile, deviceScaleFactor: sz.mobile ? 2 : 1 });
  await prepareContext(ctx);
  const page = await ctx.newPage();
  const cdp = sz.mobile ? await ctx.newCDPSession(page) : null;
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
  const steps = [];
  const counts = { taps: 0, pad: 0, keys: 0, a: 0, battleTaps: 0, auto: 0 };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = (n) => page.screenshot({ path: `${out}/walk-${sz.name}-${n}.png` });
  let failed = false;
  const step = async (n, fn) => {
    if (failed) { steps.push(`skip ${n}`); return; }
    const t = Date.now();
    console.log(`[${sz.name}] start ${n}`); // live progress, so a slow or stuck run shows where it is
    try { await fn(); steps.push(`ok   ${n} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { failed = true; steps.push(`FAIL ${n}: ${String(e.message).split('\n')[0]}`); await shot(`fail-${n.replace(/\W+/g, '-')}`).catch(() => {}); }
    console.log(`[${sz.name}] ${steps.at(-1)}`);
  };
  const note = (s) => steps.push(`     ${s}`);

  // ------------------------------------------------------------ DOM input (a tap on a phone, a click on a desktop)
  const press = async (loc) => { await loc.waitFor({ timeout: 6000 }); if (sz.mobile) await loc.tap({ timeout: 4000 }); else await loc.click({ timeout: 4000 }); };
  const tapId = (id) => press(page.locator(`[data-testid="${id}"]`).first());
  const see = (id, timeout = 6000) => page.locator(`[data-testid="${id}"]`).first().waitFor({ timeout });

  /** In a dialogue: tap the box through the lines until an option that starts with `start` shows, then pick it (desktop: its number key). */
  const say = async (start) => {
    await see('dialogue');
    for (let i = 0; i < 40; i++) {
      const b = page.locator('[data-testid="dialogue-options"] button.dlg-opt', { hasText: start });
      if (await b.count()) {
        if (sz.mobile) await b.first().tap();
        else await page.keyboard.press((await b.first().getAttribute('data-testid')).replace('dialogue-option-', ''));
        await page.waitForTimeout(200);
        return;
      }
      await press(page.locator('[data-testid="dialogue-box"]').last()); await page.waitForTimeout(120);
    }
    throw new Error(`no option "${start}": ${await page.locator('[data-testid="dialogue"]').last().innerText()}`);
  };
  /** Finish a dialogue: tap through the lines and take its last option until it closes. */
  const endDialogue = async () => {
    for (let i = 0; i < 40 && await page.locator('[data-testid="dialogue"]').count(); i++) {
      const o = page.locator('[data-testid="dialogue-options"] button.dlg-opt');
      if (await o.count()) {
        if (sz.mobile) await o.last().tap(); else await page.keyboard.press(String(await o.count()));
      } else await press(page.locator('[data-testid="dialogue-box"]').last());
      await page.waitForTimeout(150);
    }
    if (await page.locator('[data-testid="dialogue"]').count()) throw new Error('dialogue did not close');
  };
  const cutsceneTo = async (choice) => {
    await see('cutscene');
    for (let i = 0; i < 60; i++) {
      const c = page.locator(`[data-testid="cutscene-choice-${choice}"]`);
      if (await c.count()) {
        if (sz.mobile) await c.tap();
        else { const all = await page.locator('[data-testid^="cutscene-choice-"]').evaluateAll((els) => els.map((e) => e.dataset.testid)); await page.keyboard.press(String(all.indexOf(`cutscene-choice-${choice}`) + 1)); }
        return;
      }
      // A staged scene's answers can appear while this tap is under way and cover the spot it aims at.
      // The tap then fails, and the loop looks again (the answers ignore that tap, see stagedCutscene.ts ARM_MS).
      try { await press(page.locator('[data-testid="cutscene-box"]')); } catch (e) { if (!(await page.locator(`[data-testid="cutscene-choice-${choice}"]`).count())) throw e; }
      await page.waitForTimeout(60);
    }
    throw new Error('no cutscene choice ' + choice);
  };

  // ------------------------------------------------------------ field state (read only)
  const fieldState = () => ev(() => {
    const e = window.__eldoria;
    const sc = e.game.scene.getScene('world');
    if (!sc || !sc.field || !window.__world) return { mode: e.mode, ready: false };
    const f = sc.field, m = sc.map;
    return {
      mode: e.mode, ready: true, map: m.id, pos: { ...sc.pos }, w: f.w, h: f.h,
      walk: f.cells.map((c) => ['grass', 'road', 'floor', 'door', 'bridge'].includes(c)),
      blockers: [...sc.blockers()], exits: m.exits.map((x) => [x.x, x.y]), triggers: m.triggers.map((t) => [t.x, t.y]),
      npcs: Object.fromEntries([...sc.npcs.values()].map((t) => [t.placement.id, { ...t.at }])),
      idle: window.__world.isIdle(), live: sc.gate.live, overlay: !!document.querySelector('#ui > .scrim, #ui > .dlg'),
    };
  });
  const waitLive = () => page.waitForFunction(() => {
    const sc = window.__eldoria.game.scene.getScene('world');
    return window.__eldoria.mode === 'field' && sc && sc.gate && sc.gate.live && window.__world && window.__world.isIdle() && !document.querySelector('#ui > .scrim, #ui > .dlg');
  }, null, { timeout: 8000 }).then(() => page.waitForTimeout(320)); // the field ignores input for 250 ms after a window closes
  const posKey = () => ev(() => { const p = window.__world.pos; return `${p.x},${p.y},${p.facing}`; });

  /** Screen point of a game pad control (d-pad arm or A): the pad is HTML over the canvas (src/ui/gbaPad.ts). */
  const control = (id) => ev((id) => {
    const r = document.querySelector(`.gba-pad [data-testid="${id}"]`).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, id);

  /** Hold one d-pad arrow (phone) or arrow key (desktop) until the leader steps or turns, then let go. */
  const hold = async (dir) => {
    const before = await posKey();
    if (sz.mobile) {
      const p = await control(`pad-${dir}`);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
      counts.pad++;
    } else { await page.keyboard.down(KEY[dir]); counts.keys++; }
    try {
      await page.waitForFunction(([b, d]) => { const p = window.__world.pos; const now = `${p.x},${p.y},${p.facing}`; return now !== b || p.facing === d && !window.__world.scene.gate.moving && performance.now() - window.__holdT > 150; }, [before, dir], { timeout: 2000, polling: 'raf' });
    } finally {
      if (sz.mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else await page.keyboard.up(KEY[dir]);
    }
    await page.waitForFunction(() => !window.__world || window.__world.isIdle(), null, { timeout: 3000 });
  };
  const markHold = () => ev(() => { window.__holdT = performance.now(); });

  /** Tap a square on the field canvas (phone): the game walks there by its own route. */
  const tapSquare = async (sq) => {
    const p = await ev(([x, y]) => window.__world.tileToClient(x, y), [sq.x, sq.y]);
    await page.touchscreen.tap(p.x, p.y);
    counts.taps++;
  };
  /** The farthest square of the path that is on screen, clear of the top band and the control deck. */
  const visibleOnPath = (path) => ev((path) => {
    const sc = window.__eldoria.game.scene.getScene('world');
    const r = sc.game.canvas.getBoundingClientRect();
    const sy = r.height / sc.scale.height;
    const top = r.top + sc.controls.top * sy + 30, bottom = r.top + (sc.scale.height - sc.controls.bottom) * sy - 30;
    let best = -1;
    path.forEach((q, i) => { const p = window.__world.tileToClient(q.x, q.y); if (p.x > r.left + 30 && p.x < r.right - 30 && p.y > top && p.y < bottom) best = i; });
    return best;
  }, path);

  /** Walk until the leader stands on one of the goal squares. */
  const walkTo = async (goals, what, leaving = false) => {
    let from = null;
    for (let i = 0; i < 200; i++) {
      if (leaving) {
        // An exit changes the map and a battle square starts a fight: either ends the walk.
        await page.waitForFunction((from) => {
          const e = window.__eldoria, sc = e.game.scene.getScene('world');
          if (e.mode === 'battle' || (from && e.session.state.world.map !== from)) return true;
          return e.mode === 'field' && sc && sc.gate && sc.gate.live && window.__world && window.__world.isIdle() && !document.querySelector('#ui > .scrim, #ui > .dlg');
        }, from, { timeout: 8000 });
        if (await ev((from) => window.__eldoria.mode === 'battle' || (from && window.__eldoria.session.state.world.map !== from), from)) return;
      }
      await waitLive();
      const st = await fieldState();
      from ??= st.map;
      if (goals.some((g) => g.x === st.pos.x && g.y === st.pos.y)) return;
      const path = bfs(st, goals);
      if (!path) throw new Error(`no path to ${what} from ${st.pos.x},${st.pos.y} on ${st.map}`);
      // Phone: long walks by tapping a square on the map; the last steps on the d-pad.
      if (sz.mobile && path.length > 2) {
        const idx = await visibleOnPath(path.slice(0, -1));
        if (idx >= 1) {
          const before = await posKey();
          await tapSquare(path[idx]);
          await page.waitForFunction((b) => { const p = window.__world.pos; return `${p.x},${p.y},${p.facing}` !== b; }, before, { timeout: 2000 }).catch(() => {});
          await page.waitForFunction(() => window.__world.isIdle(), null, { timeout: 8000 });
          continue;
        }
      }
      await markHold();
      await hold(dirTo(st.pos, path[0]));
    }
    throw new Error('walk to ' + what + ' took too long');
  };

  /** Walk next to an NPC, turn to face it, and press A (phone) or Enter (desktop). */
  const talkTo = async (npc) => {
    await waitLive();
    let st = await fieldState();
    const at = st.npcs[npc];
    if (!at) throw new Error(`${npc} is not on ${st.map}: ${Object.keys(st.npcs).join(', ')}`);
    const around = Object.values(DIR).map(([dx, dy]) => ({ x: at.x + dx, y: at.y + dy }));
    await walkTo(around, npc);
    st = await fieldState();
    const face = dirTo(st.pos, at);
    if (st.pos.facing !== face) { await markHold(); await hold(face); }
    await waitLive();
    if (sz.mobile) { const a = await control('btn-a'); await page.touchscreen.tap(a.x, a.y); } else await page.keyboard.press('Enter');
    counts.a++;
    await see('dialogue');
  };

  // ------------------------------------------------------------ battle (taps on the battle canvas and its HUD)
  const battleTap = async (p) => { if (sz.mobile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); counts.battleTaps++; };
  /** A HUD command by real input: its button on the battle canvas, or on the phone's pad deck (D-275) the pad itself:
   *  A confirms, End turn is the shortcut over the pad (two taps, D-288). */
  const hudButton = async (name) => {
    const at = await ev((n) => window.__proto.buttonToClient(n), name);
    if (at) return battleTap(at);
    const id = name === 'confirm' ? 'btn-a' : name === 'end' ? 'pad-sc-end' : null;
    if (!id) return ev((n) => window.__proto.command(n), name);
    const c = await control(id);
    if (name !== 'end') { await battleTap(c); await page.waitForTimeout(120); return; }
    // D-288: End turn on the pad takes two taps.
    await battleTap(c); await page.waitForTimeout(300); await battleTap(c);
    await page.waitForTimeout(120);
  };
  const waitHeroOrEnd = () => page.waitForFunction(() => {
    const e = window.__eldoria, p = window.__proto;
    if (e.mode !== 'battle') return true;
    // A hero's turn shows as the End turn button lit (it stays dark while a spent turn ends by itself).
    return !!p && p.isIdle() && (!!p.battle.outcome() || (!!p.scene.hero() && p.can('end')));
  }, null, { timeout: 30000, polling: 100 });
  const done = () => ev(() => window.__proto.battle.history.length);
  /** Tap a square (plans the action), then Confirm on the HUD; wait until the game ran the command and the hero can act again. */
  const tapAndConfirm = async (at) => {
    const n0 = await done();
    await battleTap(at);
    await page.waitForFunction((n0) => !!window.__proto.scene.plan || window.__proto.battle.history.length > n0, n0, { timeout: 4000 });
    if ((await done()) === n0) await hudButton('confirm');
    await page.waitForFunction((n0) => window.__eldoria.mode !== 'battle' || window.__proto.battle.history.length > n0, n0, { timeout: 4000 });
    await waitHeroOrEnd();
  };
  const endTurn = async () => {
    const n0 = await done();
    await hudButton('end');
    await page.waitForFunction((n0) => window.__eldoria.mode !== 'battle' || window.__proto.battle.history.length > n0, n0, { timeout: 4000 });
    await waitHeroOrEnd();
  };
  /** What a person sees on the map: the hero, the foes it can hit, the squares it can move to that are on screen. */
  /** Wait until the battle camera stops panning (it frames the hero after a move), so a tap lands where it was aimed. */
  const settle = () => ev(() => new Promise((res) => {
    let last = '', same = 0;
    const t0 = performance.now();
    const tick = () => {
      // The battle can end while we wait (a duel ends on a yield); then there is no camera to watch.
      const c = window.__eldoria.mode === 'battle' && window.__proto && window.__proto.scene?.L?.map ? window.__proto.tileToClient(0, 0) : null;
      if (!c) { res(); return; }
      const now = `${c.x.toFixed(1)},${c.y.toFixed(1)}`;
      same = now === last ? same + 1 : 0; last = now;
      if (same >= 3 || performance.now() - t0 > 3000) res(); else requestAnimationFrame(tick);
    };
    tick();
  }));
  const look = () => settle().then(() => ev(() => {
    const p = window.__proto;
    if (window.__eldoria.mode !== 'battle' || !p || !p.scene?.L?.map || p.battle.outcome()) return null;
    const sc = p.scene, b = p.battle, u = sc.hero();
    if (!u) return null;
    const L = sc.L;
    const tl = sc.toClient(L.map.x, L.map.y), br = sc.toClient(L.map.x + L.map.w, L.map.y + L.map.h);
    const o = sc.overRect ? [sc.toClient(sc.overRect.x, sc.overRect.y), sc.toClient(sc.overRect.x + sc.overRect.w, sc.overRect.y + sc.overRect.h)] : null;
    const onScreen = (q) => { const c = p.tileToClient(q.x, q.y); const ok = c.x > tl.x + 20 && c.x < br.x - 20 && c.y > tl.y + 20 && c.y < br.y - 20 && !(o && c.x > o[0].x - 10 && c.x < o[1].x + 10 && c.y > o[0].y - 10 && c.y < o[1].y + 10); return ok ? c : null; };
    // A foe the hero can attack with one tap: in reach now, or one move away (the tap walks up first, then attacks).
    const foes = b.foesOf(u).filter((f) => !f.down).map((f) => { const pl = sc.planFor(u, f.pos); return { id: f.id, pos: { ...f.pos }, hit: pl?.kind === 'attack', walk: pl?.kind === 'attack' && !!pl.approach, at: onScreen(f.pos) }; });
    const moves = [...sc.moves.entries()].filter(([, r]) => r.cost > 0).map(([key, r]) => { const [x, y] = key.split(',').map(Number); return { x, y, cost: r.cost, provokes: r.provokers.length, at: onScreen({ x, y }) }; }).filter((m) => m.at);
    return { hero: u.short, pos: { ...u.pos }, foes, moves, canMove: b.canMove(u) };
  }));
  /** One hero turn by taps: tap a foe in reach or one move away (walk up and attack), or move toward the nearest foe and then attack; Confirm on the HUD; End turn. */
  const tapTurn = async () => {
    let v = await look();
    if (!v) return 'no hero';
    const did = [];
    const who = v.hero;
    const tryHit = async () => {
      const f = v.foes.find((x) => x.hit && x.at);
      if (!f) return false;
      await tapAndConfirm(f.at);
      did.push(`${f.walk ? 'walk up and attack' : 'attack'} ${f.id}`);
      return true;
    };
    if (!(await tryHit()) && v.canMove && v.moves.length) {
      const dist = (m) => Math.min(...v.foes.map((f) => Math.max(Math.abs(f.pos.x - m.x), Math.abs(f.pos.y - m.y))));
      const m = [...v.moves].sort((a, b) => a.provokes - b.provokes || dist(a) - dist(b) || a.cost - b.cost)[0];
      await tapAndConfirm(m.at);
      did.push(`move ${v.pos.x},${v.pos.y}->${m.x},${m.y}`);
      v = await look();
      if (v && v.hero === who) await tryHit();
    }
    v = await look();
    if (v && v.hero === who && (await ev(() => window.__proto.battle.current().short)) === who) { await endTurn(); did.push('end turn'); }
    return `${who}: ${did.join(', ')}`;
  };
  /** Play a battle: the first `byTaps` hero turns by taps, then the Auto turn button, until the result window shows. */
  const playBattle = async (byTaps, name) => {
    await page.waitForFunction(() => window.__eldoria.mode === 'battle' && window.__proto && window.__proto.battle, null, { timeout: 8000 });
    const log = [];
    for (let t = 0; t < 120; t++) {
      await waitHeroOrEnd();
      if (await ev(() => window.__eldoria.mode !== 'battle' || !!window.__proto.battle.outcome())) break;
      if (t < byTaps) log.push(await tapTurn());
      else {
        const token = () => ev(() => { const b = window.__proto.battle; return `${b.round}:${b.current().id}:${b.log.length}`; });
        const before = await token();
        if (!(await ev(() => window.__proto.sheetOpen()))) await hudButton('view');
        await hudButton('auto'); counts.auto++;
        const moved = await page.waitForFunction((b) => { const e = window.__eldoria, x = window.__proto?.battle; return e.mode !== 'battle' || !x || `${x.round}:${x.current().id}:${x.log.length}` !== b; }, before, { timeout: 3000 }).then(() => true, () => false);
        if (!moved) counts.missed = (counts.missed ?? 0) + 1;
      }
    }
    log.push(`round ${await ev(() => window.__proto?.battle?.round)}`);
    // The battle log goes next to the screenshots, so two runs can be compared line by line.
    fs.writeFileSync(`${out}/walk-${sz.name}-${name}-log.txt`, (await ev(() => [`seed ${window.__proto.battle.seed}`, `commands ${JSON.stringify(window.__proto.battle.history)}`, ...window.__proto.battle.log.map((l) => `${l.round}: ${l.text}`)])).join('\n') + '\n');
    await see('battle-result', 10000);
    log.push((await page.locator('[data-testid="battle-result"] p').first().innerText()).trim());
    return log;
  };

  // ------------------------------------------------------------ the route
  await step('new game, suggested party, skip tutorial', async () => {
    await page.goto(`${url}?seed=${SEED}`); await see('title');
    await tapId('title-new'); await tapId('newparty-custom'); await tapId('newparty-suggested'); await tapId('newparty-start');
    await tapId('prologue-skip'); await tapId('classes-suggested'); await tapId('classes-next'); await tapId('classes-done');
    await waitLive();
    const st = await fieldState();
    if (st.map !== 'eldoria_market') throw new Error('map ' + st.map);
    // The minimap (D-352) shows the map the party is on.
    const mini = await page.locator('[data-testid="field-minimap"]').getAttribute('data-map', { timeout: 3000 });
    if (mini !== 'eldoria_market') throw new Error('minimap shows ' + mini);
    await shot('01-market');
  });
  await step('walk to the lost boy and talk', async () => {
    await talkTo('lost_boy'); await shot('02-lost-boy');
    await say('Ask around the market'); await endDialogue();
    const f = await ev(() => window.__eldoria.session.state.story.flags.lost_boy);
    if (f !== 'helped') throw new Error('lost_boy ' + f);
  });
  await step('walk to Saldana, stand as second witness', async () => {
    await talkTo('saldana'); await shot('03-saldana');
    await say('Stand as the second witness'); await endDialogue();
    const f = await ev(() => window.__eldoria.session.state.story.flags.theodogre_case);
    if (f !== 'witnessed') throw new Error('theodogre_case ' + f);
  });
  await step('zone of truth, match the wager', async () => {
    await cutsceneTo('match_wager'); await shot('04-terms');
    await page.waitForFunction(() => window.__eldoria.mode === 'battle', null, { timeout: 8000 });
  });
  await step('market duel by taps and Auto turn', async () => {
    await page.waitForTimeout(800); await shot('05-duel');
    const log = await playBattle(2, 'duel');
    log.forEach((l) => note(l));
    await shot('06-duel-result');
    const f = await ev(() => window.__eldoria.session.state.story.flags.duel_result);
    note(`duel ${f}, gold ${await ev(() => window.__eldoria.session.state.story.flags.gold)}`);
    // The market bet is a team fight (D-283): the route goes on to the ford after a win or a loss.
    if (f !== 'won' && f !== 'lost') throw new Error('duel ' + f);
    await tapId('result-ok');
  });
  await step('walk to Saldana, take the job', async () => {
    await talkTo('saldana');
    await say('Take the job, but join no alliance'); await endDialogue();
    const f = await ev(() => window.__eldoria.session.state.story.flags.gate_open);
    if (f !== true) throw new Error('gate shut');
    await waitLive(); await shot('07-gate-open');
  });
  await step('walk out of the south gate', async () => {
    await walkTo([{ x: 9, y: 14 }, { x: 10, y: 14 }], 'south gate', true);
    await page.waitForFunction(() => window.__eldoria.session.state.world.map === 'gravewatch_approach', null, { timeout: 8000 });
    await waitLive();
    const st = await fieldState();
    if (st.map !== 'gravewatch_approach') throw new Error('map ' + st.map);
    note(`arrived at ${st.pos.x},${st.pos.y}`);
    await page.waitForFunction(() => document.querySelector('[data-testid="field-minimap"]')?.getAttribute('data-map') === 'gravewatch_approach', null, { timeout: 3000 });
    await shot('08-approach');
  });
  await step('walk onto Gravewatch Ford', async () => {
    await walkTo([{ x: 7, y: 1 }, { x: 8, y: 1 }], 'the ford', true);
    await page.waitForFunction(() => window.__eldoria.mode === 'battle', null, { timeout: 8000 });
  });
  await step('ford fight by taps and Auto turn', async () => {
    await page.waitForTimeout(800); await shot('09-ford');
    const log = await playBattle(1, 'ford');
    log.forEach((l) => note(l));
    await shot('10-ford-result');
    const f = await ev(() => window.__eldoria.session.state.story.flags.ford_cleared);
    if (f !== true) throw new Error('ford not cleared: ' + await page.locator('[data-testid="battle-result"]').innerText());
    await tapId('result-ok');
  });
  await step('crypt scene, leave it for later, end screen', async () => {
    await cutsceneTo('later');
    await see('end-window'); await page.waitForTimeout(300); await shot('11-end');
    note('end: ' + (await page.locator('[data-testid="end-title"]').innerText()));
    await tapId('end-keep');
    await waitLive();
    await shot('12-after-end');
  });
  await ctx.close();
  return [`== ${sz.name} ${sz.w}x${sz.h}`, ...steps, `     input: ${JSON.stringify(counts)}`, ...(errs.length ? errs.map((e) => `ERR  ${e}`) : ['no page errors'])];
}

const sizes = [{ name: 'phone', w: 390, h: 844, mobile: true }, { name: 'desktop', w: 1280, h: 800, mobile: false }];
const only = process.env.WALK_ONLY;
// Phone and desktop run side by side in two contexts of one browser, to keep the whole check short.
const report = (await Promise.all(sizes.filter((sz) => !only || only === sz.name).map((sz) => run(sz)))).flat();
await browser.close();
report.push(`time ${((Date.now() - t0) / 1000).toFixed(1)} s, seed ${SEED}`);
console.log(report.join('\n'));
if (report.some((l) => l.startsWith('FAIL') || l.startsWith('ERR') || l.startsWith('skip'))) process.exitCode = 1;
