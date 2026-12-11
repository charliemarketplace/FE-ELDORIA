/**
 * Tiny DOM helpers for the menu layer. Menus, windows and dialogue are HTML over the Phaser canvas
 * (decision D-003): text wraps, scrolls and scales, screen readers can read it, and tests can query it.
 * Every view module exports `open<Name>(host: Host, ...)` and returns a close function.
 */

type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | EventListener | undefined>;

/** Build an element. h('button.big', { onclick: fn, 'data-id': 'x' }, 'Label') */
export function h(tag: string, attrs: Attrs = {}, ...children: Child[]): HTMLElement {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className += ` ${v}`;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'object' ? c : String(c));
  }
  return el;
}

/** The layer that holds menu windows over the game canvas. */
export interface Host {
  root: HTMLElement;
}

export interface WindowOpts {
  title: string;
  /** data-testid for headless tests. */
  id: string;
  onClose?: () => void;
  /** Wide windows use the full screen width on desktop too. */
  wide?: boolean;
  /** No close button (title screen, forced choices). */
  modal?: boolean;
}

/** A scrollable window with a title bar and a close button. Returns the body element and a close function. */
export function openWindow(host: Host, opts: WindowOpts): { body: HTMLElement; close: () => void; win: HTMLElement } {
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    scrim.remove();
    opts.onClose?.();
  };
  /** Escape closes the top window only (not a modal one, and not while a dialogue box is on top). */
  const onKey = (e: KeyboardEvent): void => {
    if (!scrim.isConnected) {
      document.removeEventListener('keydown', onKey, true);
      return;
    }
    if (e.key !== 'Escape' || opts.modal) return;
    const top = host.root.lastElementChild;
    const scrims = host.root.querySelectorAll(':scope > .scrim');
    if (scrims[scrims.length - 1] !== scrim || (top && top !== scrim && top.matches('.dlg'))) return;
    e.stopPropagation();
    e.preventDefault();
    close();
  };
  document.addEventListener('keydown', onKey, true);
  const body = h('div.win-body');
  const win = h(
    `section.win${opts.wide ? '.wide' : ''}`,
    { role: 'dialog', 'aria-label': opts.title, 'data-testid': opts.id },
    h('header.win-title', {}, h('h2', {}, opts.title), opts.modal ? null : h('button.win-close', { onclick: close, 'aria-label': 'Close', 'data-testid': `${opts.id}-close` }, '✕')),
    body,
  );
  const scrim = h('div.scrim', {}, win);
  host.root.append(scrim);
  return { body, close, win };
}

export function clear(el: HTMLElement): void {
  while (el.firstChild) el.firstChild.remove();
}

/** Short toast line at the top of the screen. */
export function toast(host: Host, text: string, ms = 2200): void {
  const t = h('div.toast', { role: 'status' }, text);
  host.root.append(t);
  setTimeout(() => t.remove(), ms);
}
