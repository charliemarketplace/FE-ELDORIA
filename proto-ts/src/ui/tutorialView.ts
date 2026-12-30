/**
 * Tutorial views: the start question, the hint banner and one-time tips. Styles in src/ui/tutorial.css.
 * The step logic is pure, in src/rpg/tutorial.ts. Most callers only need tutorialEvent().
 */
import { entry, isOpen } from '../rpg/codex';
import type { Session } from '../rpg/session';
import { declineTutorial, Hint, hintFor, hintGoneIn, hintText, onEvent, ScreenMode, skipTutorial, startTutorial, tipFor, TUTORIAL_DONE, TutorialEvent } from '../rpg/tutorial';
import { h, Host, openWindow } from './dom';
import { padKind } from './gbaPad';
import { openCodex } from './codexView';

const HINT_ID = 'tut-hint';
const TIP_ID = 'tut-tip';

const find = (host: Host, id: string): HTMLElement | null => host.root.querySelector(`[data-testid="${id}"]`);

const watched = new WeakSet<HTMLElement>();
/**
 * Close tips that do not belong to the new screen mode when main.ts changes #ui[data-mode]: a battle tip must not
 * sit over the field map or the battle result. On the title screen every tip and hint goes (a load shows them again).
 * Hints for a tutorial step stay: they wait, hidden by tutorial.css, until their mode comes back.
 */
function watchMode(host: Host): void {
  const root = host.root;
  if (watched.has(root) || typeof MutationObserver === 'undefined') return;
  watched.add(root);
  new MutationObserver(() => {
    const mode = root.dataset.mode as ScreenMode | undefined;
    if (!mode) return;
    const tip = find(host, TIP_ID);
    if (tip && hintGoneIn({ where: tip.dataset.where as Hint['where'] }, mode)) tip.remove();
    if (mode === 'title') find(host, HINT_ID)?.remove();
  }).observe(root, { attributes: true, attributeFilter: ['data-mode'] });
}

/** The new-game question: "Show me" starts the tutorial, "I know d20 games" turns it off. Modal. */
export function askTutorial(host: Host, session: Session, onDone: () => void): () => void {
  const { body, close } = openWindow(host, { title: 'New to d20 games?', id: 'tutorial-ask', modal: true });
  const answer = (yes: boolean): void => {
    let hint: Hint | null = null;
    session.update((s) => {
      if (yes) hint = startTutorial(s.tutorial);
      else declineTutorial(s.tutorial);
    });
    close();
    if (hint) showHintFor(host, session, hint);
    onDone();
  };
  body.append(
    h('div.col.tut-ask', {},
      h('p', {}, 'This game uses the d20 rules of D&D 3.5e: move and attack on a grid, roll a d20 to hit, and watch out for attacks of opportunity.'),
      h('p', {}, 'The tutorial shows you the basics with short hints as you play. You can skip it at any time, and the Encyclopedia in the menu explains every rule.'),
      h('div.col.tut-ask-buttons', {},
        h('button.primary', { 'data-testid': 'tutorial-yes', onclick: () => answer(true) }, 'Show me'),
        h('button', { 'data-testid': 'tutorial-no', onclick: () => answer(false) }, 'I know d20 games'),
      ),
    ),
  );
  (body.querySelector('[data-testid="tutorial-yes"]') as HTMLElement | null)?.focus();
  return close;
}

export interface HintOpts {
  onSkip: () => void;
  /** Codex entry for "Learn more". */
  codexId?: string;
  /** Opens the codex entry. Default: openCodex with `session` when one is given. */
  onLearnMore?: (codexId: string) => void;
  session?: Session;
  /** The closing hint has no Skip button. */
  final?: boolean;
  /** Tutorial step id, kept on the banner (data-hint). */
  hintId?: string;
  /** Show only in this mode (#ui[data-mode]); in the other mode the hint waits, hidden (tutorial.css). */
  where?: 'field' | 'battle';
  /** Hide by itself after this many ms. */
  fadeMs?: number;
}

/**
 * The hint banner. One at a time: a new hint replaces the old. Returns a close function.
 * In a battle it is one compact line at the top; tapping it shows the whole hint and its buttons.
 */
export function showHint(host: Host, text: string, opts: HintOpts): () => void {
  watchMode(host);
  find(host, HINT_ID)?.remove();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const close = (): void => {
    clearTimeout(timer);
    banner.remove();
  };
  const learn = opts.codexId ? learnMore(host, opts.codexId, opts) : null;
  const toggle = (): void => {
    const open = banner.classList.toggle('open');
    expand.setAttribute('aria-expanded', open ? 'true' : 'false');
    expand.textContent = open ? '▴' : '▾';
  };
  const expand = h('button.tut-expand', { 'aria-label': 'Show the whole hint', 'aria-expanded': 'false', 'data-testid': 'tut-expand', onclick: toggle }, '▾');
  const banner = h(
    'div.tut-hint',
    { role: 'status', 'aria-live': 'polite', 'data-testid': HINT_ID, 'data-hint': opts.hintId ?? '', ...(opts.where ? { 'data-where': opts.where } : {}) },
    h('p.tut-text', { onclick: toggle }, text),
    expand,
    h('div.tut-actions', {},
      learn ? h('button', { 'data-testid': 'tut-learn', onclick: learn }, 'Learn more') : null,
      opts.final
        ? h('button.primary', { 'data-testid': 'tut-ok', onclick: close }, 'Got it')
        : h('button', { 'data-testid': 'tut-skip', onclick: () => { close(); opts.onSkip(); } }, 'Skip tutorial'),
      opts.final ? null : h('button.tut-hide', { 'aria-label': 'Hide this hint', 'data-testid': 'tut-hide', onclick: close }, '✕'),
    ),
  );
  if (opts.fadeMs) {
    banner.dataset.fade = '1';
    timer = setTimeout(close, opts.fadeMs);
  }
  host.root.append(banner);
  return close;
}

/**
 * A one-line tip near the top that the player can dismiss. It also goes away by itself after a few seconds,
 * and when the screen leaves the tip's mode (`where`).
 */
export function showTip(
  host: Host,
  text: string,
  opts: { codexId?: string; session?: Session; onLearnMore?: (id: string) => void; ms?: number; where?: Hint['where'] } = {},
): () => void {
  watchMode(host);
  find(host, TIP_ID)?.remove();
  const close = (): void => {
    clearTimeout(timer);
    tip.remove();
  };
  const learn = opts.codexId ? learnMore(host, opts.codexId, opts) : null;
  const tip = h(
    'div.tut-tip',
    { role: 'status', 'aria-live': 'polite', 'data-testid': TIP_ID, ...(opts.where ? { 'data-where': opts.where } : {}) },
    h('span.tut-tip-label', {}, 'Tip'),
    h('span.tut-text', {}, text),
    learn ? h('button.tut-tip-more', { 'data-testid': 'tut-tip-learn', onclick: () => { close(); learn(); } }, 'More') : null,
    h('button.tut-tip-close', { 'aria-label': 'Dismiss tip', 'data-testid': 'tut-tip-close', onclick: () => close() }, '✕'),
  );
  host.root.append(tip);
  const timer = setTimeout(close, opts.ms ?? 9000);
  return close;
}

/** "Learn more" handler, or null when the entry is locked (a tip must not spoil it). */
function learnMore(host: Host, id: string, opts: { session?: Session; onLearnMore?: (id: string) => void }): (() => void) | null {
  if (opts.onLearnMore) return () => opts.onLearnMore!(id);
  const s = opts.session;
  const e = entry(id);
  if (!s || !e || !isOpen(e, s.state.codex)) return null;
  return () => openCodex(host, s, id);
}

/** True on a desktop with a mouse: hints then say "click", not "tap". */
const finePointer = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;

/** True while the game pad is on screen (D-360): hints then name the buttons. The desk layout has no pad. */
const padOn = (): boolean => {
  const k = padKind();
  return !!k && k !== 'desk';
};

function showHintFor(host: Host, session: Session, hint: Hint): void {
  showHint(host, hintText(hint, finePointer(), padOn()), {
    codexId: hint.codex,
    session,
    final: hint.id === TUTORIAL_DONE.id,
    hintId: hint.id,
    where: hint.where,
    fadeMs: hint.fadeMs,
    onSkip: () => session.update((s) => skipTutorial(s.tutorial)),
  });
}

/**
 * Report a game event: advances the tutorial and shows its next hint, or shows a one-time tip.
 * Call it from the world, menu and battle code, for example tutorialEvent(host, session, 'battle:moved').
 */
export function tutorialEvent(host: Host, session: Session, event: TutorialEvent): void {
  // Work on a copy, and touch the session only when something changed, so frequent events
  // (every move preview) do not wake every listener.
  const before = session.state.tutorial;
  const next = { ...before, tipsShown: [...before.tipsShown] };
  const hint = onEvent(next, event);
  const tip = tipFor({ tutorial: next, settings: session.state.settings }, event);
  const extra = (t: object): string => JSON.stringify([(t as { resume?: number }).resume, (t as { fought?: boolean }).fought]);
  if (next.status !== before.status || next.step !== before.step || next.tipsShown.length !== before.tipsShown.length || extra(next) !== extra(before)) {
    session.update((s) => {
      s.tutorial = next;
    });
  }
  if (hint) showHintFor(host, session, hint);
  // A hint that fades by itself ("defeat every foe") also goes when the next turn ends.
  else if (event === 'battle:turn-ended') host.root.querySelector(`[data-testid="${HINT_ID}"][data-fade]`)?.remove();
  if (tip) showTip(host, hintText(tip, finePointer(), padOn()), { codexId: tip.codex, session, where: tip.where });
}

/** After loading a save: show the hint the tutorial is waiting on in this mode, if it is running. */
export function restoreHint(host: Host, session: Session, where: 'field' | 'battle' = 'field'): void {
  const hint = hintFor(session.state.tutorial, where);
  if (hint) showHintFor(host, session, hint);
}
