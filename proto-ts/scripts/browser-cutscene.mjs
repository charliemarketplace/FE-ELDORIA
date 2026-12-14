// Headless check of cutscenes with the game pad at phone size (390x844, touch), decision D-287.
// A always goes on to the next line (the plain panel and the staged scene on the market); Skip is a small corner
// button that A and the d-pad never land on; Start skips; the scene, its bubbles and Skip stay out of the pad's room.
// Build, run 'npx vite preview', then: node scripts/browser-cutscene.mjs http://localhost:4173/ shots/cutscene
// Set CHROMIUM_PATH to use a Chromium binary instead of Playwright's own download.
import { chromium } from 'playwright';
import { prepareContext } from './browser-ci.mjs';
import fs from 'node:fs';
const [url = 'http://localhost:4173/', out = 'shots/cutscene'] = process.argv.slice(2);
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
const padPress = async (id) => {
  const b = await page.locator(`.gba-pad [data-testid="${id}"]`).first().boundingBox();
  if (!b) throw new Error(`no pad button ${id}`);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(220);
};
/** What the open cutscene shows: its line, whether answers show, where the skip and the pad are, and what has focus. */
const look = () => ev(() => {
  const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width && r.height ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom) } : null; };
  const vis = (el) => !!el && !el.closest('.hidden') && getComputedStyle(el).display !== 'none' && !!rect(el);
  const scene = document.querySelector('[data-testid="cutscene"]');
  const shown = (sel) => [...(scene?.querySelectorAll(sel) ?? [])].filter((e) => vis(e) && (e.classList.contains('shown') || !e.matches('.stage-bubble, .stage-caption, .stage-panel')));
  const bubble = shown('.stage-bubble')[0];
  const caption = shown('.stage-caption')[0];
  const panel = scene?.querySelector('.stage-panel.shown .dlg-text') ?? (scene && !scene.classList.contains('staged') ? scene.querySelector('[data-testid="cutscene-text"]') : null);
  const line = [bubble?.innerText, caption?.innerText, panel?.innerText].filter(Boolean).join(' / ').trim();
  const skip = scene?.querySelector('[data-testid="cutscene-skip"]');
  const pad = document.querySelector('.gba-pad');
  const a = document.querySelector('.gba-pad [data-testid="btn-a"]');
  const cross = document.querySelector('.gba-pad .pad-cross');
  const active = document.activeElement;
  return {
    open: !!scene, staged: !!scene?.classList.contains('staged'), line,
    choices: [...(scene?.querySelectorAll('[data-testid^="cutscene-choice-"]') ?? [])].filter(vis).map((e) => e.dataset.testid),
    skip: vis(skip) ? rect(skip) : null, skipIsAnswer: !!skip?.matches('.dlg-opt'),
    focus: active && active !== document.body ? active.getAttribute('data-testid') ?? active.className : null,
    padKind: pad?.className ?? '', padTop: Math.min(...[rect(a)?.y, rect(cross)?.y].filter((v) => v != null)),
    scene: rect(scene), box: rect(scene?.querySelector('.dlg-box')), text: rect(scene?.querySelector('[data-testid="cutscene-text"]')),
    bubble: rect(bubble), caption: rect(caption), vh: innerHeight, vw: innerWidth,
  };
});
const inView = (what, r, s) => {
  if (!r) return;
  if (r.x < 0 || r.y < 0 || r.x + r.w > s.vw + 1) throw new Error(`${what} goes off the screen: ${JSON.stringify(r)}`);
  if (s.padKind.includes('deck') && r.b > s.padTop + 1) throw new Error(`${what} reaches under the pad (bottom ${r.b}, pad top ${s.padTop})`);
};

await step('title', async () => { await page.goto(`${url}?seed=7`); await ev('localStorage.clear()'); await page.reload(); await see('title'); });
await step('new game with the default squad, in the market', async () => {
  await tap('title-new'); await see('newparty-default'); await tap('newparty-default'); await page.waitForTimeout(1200);
  const m = await ev('window.__eldoria.mode'); if (m !== 'field') throw new Error('mode ' + m);
  await see('btn-a');
});

// The plain panel: every A press shows the next line, and the last one closes the scene.
await step('plain cutscene: A goes on one line at a time, Skip is never an answer', async () => {
  await ev(`window.__eldoria.cutscene('arcane_eye_callin')`); await see('cutscene'); await page.waitForTimeout(200);
  let s = await look();
  if (s.staged) throw new Error('arcane_eye_callin played staged');
  steps.push(`     pad: ${s.padKind}, pad top ${s.padTop} of ${s.vh}; box ${JSON.stringify(s.box)}; skip ${JSON.stringify(s.skip)}`);
  if (s.skipIsAnswer) throw new Error('Skip is an answer (.dlg-opt)');
  if (s.choices.length) throw new Error('answers show on a spoken line: ' + s.choices.join(','));
  if (!s.skip) throw new Error('no Skip in the corner');
  if (s.skip.b > s.text.y + 1) throw new Error(`Skip sits over the line (skip bottom ${s.skip.b}, line top ${s.text.y})`);
  inView('the cutscene box', s.box, s);
  await shot('01-plain');
  const seen = [s.line];
  for (let n = 0; n < 12 && s.open; n++) {
    await padPress('btn-a');
    const t = await look();
    if (t.open) {
      if (t.line === s.line) throw new Error(`A did not go on (line ${seen.length}: "${t.line.slice(0, 40)}")`);
      if (/cutscene-skip/.test(t.focus ?? '')) throw new Error('A put the cursor on Skip');
      seen.push(t.line);
    }
    s = t;
  }
  if (s.open) throw new Error('the scene did not end after 12 presses of A');
  if (seen.length !== 8) throw new Error(`A showed ${seen.length} lines, want 8`);
  steps.push(`     A showed all ${seen.length} lines, one per press, then closed the scene`);
  await page.waitForTimeout(600);
  const m = await ev('window.__eldoria.mode'); if (m !== 'field') throw new Error('mode after the scene ' + m);
});

// The d-pad never puts the cursor on Skip; Start skips to the choice.
await step('plain cutscene: the d-pad leaves Skip alone and Start skips to the choice', async () => {
  await ev(`window.__eldoria.cutscene('crypt_door')`); await see('cutscene'); await page.waitForTimeout(200);
  for (const d of ['pad-down', 'pad-right', 'pad-up']) await padPress(d);
  let s = await look();
  if (/cutscene-skip/.test(s.focus ?? '')) throw new Error('the d-pad put the cursor on Skip');
  const before = s.line;
  await padPress('btn-menu');
  s = await look();
  if (s.open && !s.choices.length) throw new Error(`Start did not skip (line "${s.line.slice(0, 40)}", was "${before.slice(0, 40)}")`);
  steps.push(`     Start skipped to ${s.open ? 'the choice: ' + s.choices.join(', ') : 'the end'}`);
  if (s.open) {
    inView('the choice', s.box, s);
    await shot('02-plain-choice');
    await padPress('btn-a');
    s = await look();
    if (!/cutscene-choice-/.test(s.focus ?? '')) throw new Error('the first A did not put the cursor on the first answer: ' + s.focus);
    if (!s.open) throw new Error('the first A picked an answer');
    // Leave the scene the quiet way: the "later" answer, by tap.
    const later = s.choices.find((c) => /later/.test(c)) ?? s.choices[s.choices.length - 1];
    await tap(later); await page.waitForTimeout(800);
  }
  const m = await ev('window.__eldoria.mode'); if (m !== 'field' && m !== 'battle') throw new Error('mode after the scene ' + m);
  if (m === 'battle') { await ev('window.__eldoria.finishBattle()').catch(() => {}); await page.waitForTimeout(400); const ok = page.locator('[data-testid="result-ok"]'); if (await ok.count()) await ok.click(); await page.waitForTimeout(600); }
});

// The staged scene on the market: A shows each bubble and caption in turn, up to the choice.
await step('staged cutscene: A goes on through the bubbles to the choice, all above the pad', async () => {
  const map = await ev('window.__eldoria.session.state.world.map');
  if (map !== 'eldoria_market') throw new Error('not in the market: ' + map);
  // The bet at the end is offered once the party saw the case (as scripts/browser-duel-reload.mjs sets up).
  await ev(`(() => { const f = window.__eldoria.session.state.story.flags; f.theodogre_case = 'witnessed'; f.gold = 150; window.__eldoria.cutscene('zone_of_truth'); })()`);
  await see('cutscene'); await page.waitForTimeout(400);
  let s = await look();
  if (!s.staged) throw new Error('zone_of_truth did not play staged');
  steps.push(`     staged scene ${JSON.stringify(s.scene)}; skip ${JSON.stringify(s.skip)}; pad top ${s.padTop}`);
  inView('the staged scene', s.scene, s);
  inView('Skip', s.skip, s);
  const lines = [];
  let shotBubble = false;
  for (let n = 0; n < 80 && s.open && !s.choices.length; n++) {
    if (s.line && lines[lines.length - 1] !== s.line) lines.push(s.line);
    inView('a bubble', s.bubble, s);
    inView('the caption', s.caption, s);
    if (s.bubble && !shotBubble) { shotBubble = true; await shot('03-staged-bubble'); }
    if (/cutscene-skip/.test(s.focus ?? '')) throw new Error('the cursor is on Skip');
    await padPress('btn-a');
    s = await look();
  }
  if (!s.open) throw new Error(`the scene closed before its choice (lines seen: ${lines.length})`);
  if (!s.choices.length) throw new Error(`no choice after 80 presses of A (lines seen: ${lines.length})`);
  if (lines.length < 6) throw new Error(`A showed only ${lines.length} lines before the choice`);
  steps.push(`     A showed ${lines.length} lines in bubbles and captions, then the choice: ${s.choices.join(', ')}`);
  if (s.skip) throw new Error('Skip shows during the choice');
  await shot('04-staged-choice');
});

steps.push(...errors.slice(0, 5).map((e) => `     ${e}`));
console.log(steps.join('\n'));
await browser.close();
if (failed) process.exit(1);
