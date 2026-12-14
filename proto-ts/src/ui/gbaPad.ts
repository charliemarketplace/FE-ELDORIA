/**
 * The on-screen game pad on the field, in the style of a handheld emulator: a cross d-pad, A and B, and Start.
 * It is HTML over the canvas (sharp at any pixel density) and replaces the buttons the field drew in the canvas.
 *
 * Layouts (WorldScene picks one from src/world/camera.ts controlsLayout):
 * - deck:  split screen, like a DS. The map is on top; the pad has the bottom of the screen to itself.
 * - wings: split screen on a phone held sideways. The map is in the middle; the pad has a column each side.
 * - side:  the pad floats over the map in the bottom corners.
 * - desk:  keyboard play. Only a Menu button, in the top right corner.
 *
 * What a press does:
 * - A dialogue, cutscene, note or menu is open: A presses the answer or button that has the cursor, or moves the
 *   story on (the same as Enter). The d-pad moves the cursor between answers and buttons. B and Start close a menu
 *   or a talk (the same as Esc). In a cutscene A always goes on to the next line, and Start skips (D-287).
 * - Otherwise the field gets the press: the d-pad walks, A talks or opens, B held makes the party walk faster,
 *   Start opens the menu. In a fight the L and R shoulder buttons show: L turns the action, R picks a target (D-270).
 */
import { spatialNext } from './padNav';
import type { Facing } from '../rpg/types';
import { h } from './dom';
import { DECK_CSS, WING_CSS } from '../world/camera';

export type PadKind = 'deck' | 'wings' | 'side' | 'desk';

/** What the field does with a press while no window is open. */
export interface PadField {
  dir(d: Facing | null): void;
  a(): void;
  b(down: boolean): void;
  start(): void;
  /** L and R shoulder buttons: only a field that has them shows them (a fight, D-270). */
  l?(): void;
  r?(): void;
  /**
   * Hold L or R (D-286: the spellbook). With these, a tap on L or R runs on release, and a hold of SHOULDER_HOLD_MS
   * runs the hold instead. A hold that returns false counts as a tap.
   */
  lHold?(): boolean;
  rHold?(): boolean;
  /**
   * Shortcut buttons in a short column beside the cross (a fight on a portrait phone, D-275). A shortcut with
   * `confirm` asks once: the first press shows that text, a second press within a few seconds runs it.
   */
  shortcuts?: PadShortcut[];
  shortcut?(id: string): void;
}

export interface PadShortcut {
  id: string;
  label: string;
  /** Keyboard and assistive clicks: the first press shows this text, a second press within a few seconds runs it. */
  confirm?: string;
  /**
   * Hold to run (D-278): a finger must stay on the button for HOLD_MS while it fills. A short tap runs nothing and
   * shows this text for a moment, so a thumb that brushes the button does not end the turn.
   */
  hold?: string;
}

/** How long an armed shortcut (End turn) waits for its second press. */
const CONFIRM_MS = 2600;
/** How long a finger holds a hold shortcut (End turn) before it runs. */
export const HOLD_MS = 700;


/** How long L or R is held for its hold action (D-286). */
export const SHOULDER_HOLD_MS = 350;

const REPEAT_FIRST_MS = 340;
const REPEAT_MS = 150;

interface PadState {
  root: HTMLElement;
  el: HTMLElement;
  /** The context line (what A, B, L and R do now) and the shortcut column. */
  hint?: HTMLElement;
  short?: HTMLElement;
  kind: PadKind;
  field: PadField | null;
  dir: Facing | null;
  repeat: number;
}

let pad: PadState | null = null;
/** Answers the cursor has already rested on, and when A was last pressed: see pressA. */
const seen = new WeakSet<HTMLElement>();
let lastA = 0;

/** Windows and talks that sit over the field: the last one in #ui is on top. */
function overlay(root: HTMLElement): HTMLElement | null {
  const all = root.querySelectorAll<HTMLElement>(':scope > .dlg, :scope > .scrim');
  return all.length ? all[all.length - 1] : null;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function visible(el: HTMLElement): boolean {
  if (el.closest('.hidden')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
}

/** The things the cursor can rest on: answers first when the window has them, else every button. */
function stops(win: HTMLElement): HTMLElement[] {
  const answers = Array.from(win.querySelectorAll<HTMLElement>('.dlg-opt, [data-testid^="cutscene-choice-"]')).filter(visible);
  if (answers.length) return answers;
  return Array.from(win.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((e) => visible(e) && !e.closest('.gba-pad') && !e.matches(OFF_PAD));
}

/** Tap-only controls the pad's cursor never rests on, such as a cutscene's Skip (D-287). */
const OFF_PAD = '[data-pad="off"]';

function key(k: string): void {
  const target = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : document;
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
}

/**
 * Put the pad's cursor on a control: focus it and mark it with .pad-cur, so the highlight shows even after a touch
 * (a browser hides its own focus ring after a tap). The mark goes when the control loses focus (D-256).
 */
let marked: HTMLElement | null = null;
function markCursor(el: HTMLElement): void {
  if (marked === el) return;
  marked?.classList.remove('pad-cur');
  marked = el;
  el.classList.add('pad-cur');
  el.addEventListener('blur', () => {
    el.classList.remove('pad-cur');
    if (marked === el) marked = null;
  }, { once: true });
}

function putCursor(el: HTMLElement): void {
  el.focus({ preventScroll: false });
  markCursor(el);
  el.scrollIntoView?.({ block: 'nearest' });
}

/**
 * A window that opens puts focus on its first button, and A presses the focused button. With the pad on screen,
 * show that cursor at once, so the player sees what A will press before touching the d-pad.
 */
function onFocusIn(e: FocusEvent): void {
  const p = pad;
  const el = e.target;
  if (!p || p.kind === 'desk' || !(el instanceof HTMLElement) || el.closest('.gba-pad')) return;
  const win = overlay(p.root);
  if (win && win.contains(el) && el.matches(FOCUSABLE)) markCursor(el);
}

function moveCursor(win: HTMLElement, d: Facing): void {
  const list = stops(win);
  if (!list.length) return;
  const step = d === 'up' || d === 'left' ? -1 : 1;
  const i = list.indexOf(document.activeElement as HTMLElement);
  // The control that lies that way on screen (D-260); at an edge, the next one in order, as before.
  const boxes = list.map((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  const near = i < 0 ? -1 : spatialNext(boxes, i, d);
  const next = near >= 0 ? near : i < 0 ? (step > 0 ? 0 : list.length - 1) : (i + step + list.length) % list.length;
  seen.add(list[next]);
  putCursor(list[next]);
}

function pressA(p: PadState): void {
  const win = overlay(p.root);
  if (!win) {
    p.field?.a();
    return;
  }
  const focused = document.activeElement as HTMLElement | null;
  const now = performance.now();
  const quick = now - lastA < 600;
  lastA = now;
  if (focused && win.contains(focused) && focused.matches('button, [href], [role="button"]') && !focused.matches(OFF_PAD)) {
    // Answers can appear under a thumb that is still pressing A to move the talk on. The first quick press on new
    // answers only shows the cursor; the next press picks.
    const fresh = !seen.has(focused);
    seen.add(focused);
    if (fresh && quick && focused.matches('.dlg-opt, [data-testid^="cutscene-choice-"]')) return;
    focused.click();
    return;
  }
  const list = stops(win);
  const answers = list.filter((e) => e.matches('.dlg-opt, [data-testid^="cutscene-choice-"]'));
  if (answers.length) {
    // An answer is showing but has no cursor yet: put the cursor on the first one (a second A picks it).
    putCursor(answers[0]);
    seen.add(answers[0]);
    return;
  }
  if (win.classList.contains('dlg')) key('Enter');
  else if (list.length) putCursor(list[0]);
}

function pressB(p: PadState, down: boolean): void {
  const win = overlay(p.root);
  if (win) {
    if (down) key('Escape');
    return;
  }
  p.field?.b(down);
}

function pressShoulder(p: PadState, side: 'l' | 'r'): void {
  if (overlay(p.root)) return;
  p.field?.[side]?.();
}

/** L or R with a hold action (D-286): tap on release, hold after SHOULDER_HOLD_MS. Without one, the press acts at once. */
function shoulderButton(p: PadState, side: 'l' | 'r'): { down: () => void; up: () => void } {
  let timer = 0;
  let held = false;
  let field: PadField | null = null;
  return {
    down: () => {
      const hold = side === 'l' ? p.field?.lHold : p.field?.rHold;
      if (!hold || overlay(p.root)) return pressShoulder(p, side);
      field = p.field;
      held = false;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = 0;
        held = !overlay(p.root) && p.field === field && !!hold.call(field);
        if (!held) {
          held = true;
          if (p.field === field) pressShoulder(p, side);
        }
      }, SHOULDER_HOLD_MS);
    },
    up: () => {
      if (!field) return;
      const was = timer;
      clearTimeout(timer);
      timer = 0;
      if (was && !held && p.field === field) pressShoulder(p, side);
      field = null;
    },
  };
}

function pressStart(p: PadState): void {
  const win = overlay(p.root);
  if (win) {
    if (win.classList.contains('scrim')) key('Escape');
    // Start skips a cutscene to its next choice or its end, as the corner Skip does (D-287).
    else if (win.classList.contains('cutscene')) {
      const skip = win.querySelector<HTMLElement>('[data-testid="cutscene-skip"]');
      if (skip && visible(skip)) skip.click();
    }
    return;
  }
  p.field?.start();
}

function setDir(p: PadState, d: Facing | null): void {
  if (d === p.dir) return;
  p.dir = d;
  clearTimeout(p.repeat);
  p.el.querySelectorAll('.pad-arm').forEach((arm) => arm.classList.toggle('on', arm.getAttribute('data-dir') === d));
  const win = overlay(p.root);
  if (win) {
    if (!d) return;
    moveCursor(win, d);
    const again = (): void => {
      if (p.dir !== d || !overlay(p.root)) return;
      moveCursor(overlay(p.root)!, d);
      p.repeat = window.setTimeout(again, REPEAT_MS);
    };
    p.repeat = window.setTimeout(again, REPEAT_FIRST_MS);
    return;
  }
  p.field?.dir(d);
}

/** The direction for a point on the cross: the arm the finger is nearest, none in the middle. */
function dirAt(cross: HTMLElement, x: number, y: number): Facing | null {
  const r = cross.getBoundingClientRect();
  const dx = x - (r.left + r.width / 2);
  const dy = y - (r.top + r.height / 2);
  if (Math.hypot(dx, dy) < r.width * 0.12) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

function build(p: Omit<PadState, 'el'>): HTMLElement {
  const arm = (d: Facing): HTMLElement => h(`span.pad-arm.arm-${d}`, { 'data-dir': d, 'data-testid': `pad-${d}`, 'aria-hidden': 'true' }, h('i.pad-tri'));
  const cross = h('div.pad-cross', { role: 'group', 'aria-label': 'Direction pad' }, arm('up'), arm('left'), h('span.pad-hub'), arm('right'), arm('down'));
  const st = p as PadState;
  // One finger on the cross: it may slide from arm to arm without lifting.
  let finger: number | null = null;
  cross.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    finger = e.pointerId;
    cross.setPointerCapture?.(e.pointerId);
    setDir(st, dirAt(cross, e.clientX, e.clientY));
  });
  cross.addEventListener('pointermove', (e) => {
    if (e.pointerId === finger) setDir(st, dirAt(cross, e.clientX, e.clientY));
  });
  const lift = (e: PointerEvent): void => {
    if (e.pointerId !== finger) return;
    finger = null;
    setDir(st, null);
  };
  cross.addEventListener('pointerup', lift);
  cross.addEventListener('pointercancel', lift);
  cross.addEventListener('lostpointercapture', lift);

  const button = (cls: string, id: string, label: string, aria: string, down: () => void, up?: () => void): HTMLElement => {
    const b = h(`button.${cls}`, { type: 'button', tabindex: '-1', 'data-testid': id, 'aria-label': aria }, label);
    let lastPointer = -1e9;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      lastPointer = performance.now();
      b.classList.add('on');
      b.setPointerCapture?.(e.pointerId);
      down();
    });
    const release = (): void => {
      if (!b.classList.contains('on')) return;
      b.classList.remove('on');
      up?.();
    };
    b.addEventListener('pointerup', release);
    // A long press (hold L or R, D-286) must not open the browser's own menu.
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);
    // Keyboard and assistive clicks (no pointer): press and let go at once.
    // A touch tap also ends in a click, sometimes with detail 0, so skip a
    // click that follows a pointer press on this button.
    b.addEventListener('click', (e) => {
      if (performance.now() - lastPointer < 1000) return;
      if ((e as MouseEvent).detail === 0) {
        down();
        up?.();
      }
    });
    return b;
  };
  const a = button('pad-a', 'btn-a', 'A', 'A: talk, open, go on, pick', () => pressA(st));
  const b = button('pad-b', 'btn-b', 'B', 'B: back; hold to walk faster', () => pressB(st, true), () => pressB(st, false));
  const start = button('pad-start', 'btn-menu', '', 'Start: menu', () => pressStart(st));
  const menu = button('pad-menu', 'btn-menu-desk', 'Menu', 'Menu (Esc)', () => pressStart(st));
  const ls = shoulderButton(st, 'l');
  const rs = shoulderButton(st, 'r');
  const l = button('pad-l', 'btn-l', 'L', 'L: next action; hold for spells', ls.down, ls.up);
  const r = button('pad-r', 'btn-r', 'R', 'R: next target; hold for spells', rs.down, rs.up);
  st.hint = h('div.pad-hint', { 'data-testid': 'pad-hint', 'aria-live': 'polite' });
  st.short = h('div.pad-short', { role: 'group', 'aria-label': 'Shortcuts' });
  return h(
    'div.gba-pad',
    { 'data-testid': 'gba-pad' },
    st.hint,
    h('div.pad-left', {}, l, cross),
    h('div.pad-right', {}, r, h('div.pad-ab', {}, b, a)),
    h('div.pad-mid', {}, st.short, h('div.pad-start-wrap', {}, start, h('span.pad-cap', {}, 'START'))),
    menu,
  );
}

function ensure(): PadState | null {
  if (pad && pad.root.isConnected) return pad;
  const root = document.getElementById('ui');
  if (!root) return null;
  const base = { root, kind: 'desk' as PadKind, field: null, dir: null, repeat: 0 } as Omit<PadState, 'el'>;
  const el = build(base);
  pad = Object.assign(base, { el }) as PadState;
  root.append(el);
  document.removeEventListener('focusin', onFocusIn);
  document.addEventListener('focusin', onFocusIn);
  return pad;
}

/** Show the pad in a layout and tell the menus layer how much room the pad takes. Returns the pad's CSS size. */
export function setPadLayout(kind: PadKind): { deck: number; wing: number } {
  const p = ensure();
  if (!p) return { deck: 0, wing: 0 };
  p.kind = kind;
  p.el.className = `gba-pad ${kind}`;
  p.el.classList.toggle('has-lr', !!(p.field?.l || p.field?.r));
  const deck = kind === 'deck' ? p.el.getBoundingClientRect().height || DECK_CSS : 0;
  const wing = kind === 'wings' || kind === 'side' ? WING_CSS - 10 : 0;
  p.root.style.setProperty('--pad-b', `${Math.round(deck)}px`);
  p.root.style.setProperty('--pad-x', `${wing}px`);
  return { deck, wing };
}

/** The field that gets presses while no window is open (null: none, for example during a map change). */
export function setPadField(field: PadField | null): void {
  const p = ensure();
  if (!p) return;
  if (p.field && p.field !== field) p.field.dir(null);
  p.field = field;
  p.el.classList.toggle('has-lr', !!(field?.l || field?.r));
  renderShortcuts(p);
  if (!field?.shortcuts) setPadHint(null);
}

/** Fill the shortcut column from the field's shortcuts (none: the column is empty and hidden). */
function renderShortcuts(p: PadState): void {
  const box = p.short;
  if (!box) return;
  const list = p.field?.shortcuts ?? [];
  p.el.classList.toggle('has-short', list.length > 0);
  box.replaceChildren(...list.map((sc) => {
    const b = h('button.pad-sc', { type: 'button', tabindex: '-1', 'data-testid': `pad-sc-${sc.id}` }, sc.label);
    let armed = 0;
    const disarm = (): void => {
      clearTimeout(armed);
      armed = 0;
      b.classList.remove('armed');
      b.textContent = sc.label;
    };
    if (sc.hold) {
      b.style.setProperty('--hold-ms', `${HOLD_MS}ms`);
      b.dataset.hold = '1';
    }
    let lastPointer = -1e9;
    let holding = 0;
    let told = 0;
    const tell = (): void => {
      clearTimeout(told);
      b.classList.add('told');
      b.textContent = sc.hold!;
      told = window.setTimeout(() => { b.classList.remove('told'); b.textContent = sc.label; }, 1400);
    };
    const stopHold = (early: boolean): void => {
      if (!holding) return;
      clearTimeout(holding);
      holding = 0;
      b.classList.remove('holding');
      if (early) tell();
    };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      lastPointer = performance.now();
      if (!sc.hold || overlay(p.root) || !p.field) return;
      b.setPointerCapture?.(e.pointerId);
      clearTimeout(told);
      b.classList.remove('told');
      b.textContent = sc.label;
      b.classList.add('holding');
      holding = window.setTimeout(() => {
        holding = 0;
        b.classList.remove('holding');
        if (!overlay(p.root) && p.field) p.field.shortcut?.(sc.id);
      }, HOLD_MS);
    });
    b.addEventListener('pointerup', () => stopHold(true));
    b.addEventListener('pointercancel', () => stopHold(false));
    b.addEventListener('lostpointercapture', () => stopHold(true));
    b.addEventListener('click', (e) => {
      if (overlay(p.root) || !p.field) return;
      // A hold shortcut runs only from the hold; a click after a touch or mouse press is that same press.
      if (sc.hold && (performance.now() - lastPointer < 1500 || (e as MouseEvent).detail > 0)) return;
      if (sc.confirm && !armed) {
        b.classList.add('armed');
        b.textContent = sc.confirm;
        armed = window.setTimeout(disarm, CONFIRM_MS);
        return;
      }
      disarm();
      p.field.shortcut?.(sc.id);
    });
    return b;
  }));
}

/**
 * The context line over the pad deck in a fight (D-275): what each button does now, as [button, what] pairs,
 * for example [['A', 'Attack'], ['B', 'Back']]. null clears it.
 */
export function setPadHint(parts: Array<[string, string]> | null): void {
  const el = pad?.hint;
  if (!el) return;
  if (!parts || !parts.length) {
    el.replaceChildren();
    return;
  }
  el.replaceChildren(...parts.map(([k, what]) => h('span.pad-hint-part', {}, h('b', {}, k), ` ${what}`)));
}

/** Change a shortcut's label (the weapon name on the Weapon shortcut). */
export function setPadShortcutLabel(id: string, label: string): void {
  const sc = pad?.field?.shortcuts?.find((x) => x.id === id);
  if (!sc || sc.label === label) return;
  sc.label = label;
  const b = pad?.short?.querySelector<HTMLElement>(`[data-testid="pad-sc-${id}"]`);
  if (b && !b.classList.contains('armed')) b.textContent = label;
}

/** The pad's layout now (null before the pad exists). */
export function padKind(): PadKind | null {
  return pad && pad.root.isConnected ? pad.kind : null;
}

/**
 * Height in css px of the pad deck in a fight on a portrait phone (D-275), or 0 when the pad is not a deck there.
 * #ui must already be in battle mode, because the deck's battle height comes from the stylesheet.
 */
export function battleDeckCss(): number {
  const p = pad;
  if (!p || !p.root.isConnected || p.kind !== 'deck' || p.root.dataset.mode !== 'battle') return 0;
  return Math.round(p.el.getBoundingClientRect().height);
}

/**
 * A scene that takes the pad for a while (a battle over the sleeping field). Returns a function that gives the pad
 * back to whatever had it before, unless something else took it since.
 */
export function pushPadField(field: PadField): () => void {
  const p = ensure();
  if (!p) return () => {};
  const before = p.field;
  setPadField(field);
  return () => {
    if (pad && pad.field === field) setPadField(before);
  };
}

/** Screen centre of a pad control, for tests. */
export function padPoint(id: string): { x: number; y: number } | null {
  const el = document.querySelector<HTMLElement>(`.gba-pad [data-testid="${id}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
