/**
 * Tutorial views: the start question, the hint banner and one-time tips. Styles in src/ui/tutorial.css.
 * The step logic is pure, in src/rpg/tutorial.ts. Most callers only need tutorialEvent().
 */
import { entry, isOpen } from '../rpg/codex';
import type { Session } from '../rpg/session';
import { currentHint, declineTutorial, Hint, onEvent, skipTutorial, startTutorial, tipFor, TUTORIAL_DONE, TutorialEvent } from '../rpg/tutorial';
import { h, Host, openWindow } from './dom';
import { openCodex } from './codexView';

const HINT_ID = 'tut-hint';
const TIP_ID = 'tut-tip';

const find = (host: Host, id: string): HTMLElement | null => host.root.querySelector(`[data-testid="${id}"]`);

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
}

/** A small banner at the bottom, above the battle controls. One at a time: a new hint replaces the old. Returns a close function. */
export function showHint(host: Host, text: string, opts: HintOpts): () => void {
  find(host, HINT_ID)?.remove();
  const close = (): void => banner.remove();
  const learn = opts.codexId ? learnMore(host, opts.codexId, opts) : null;
  const banner = h(
    'div.tut-hint',
    { role: 'status', 'aria-live': 'polite', 'data-testid': HINT_ID },
    h('p.tut-text', {}, text),
    h('div.tut-actions', {},
      learn ? h('button', { 'data-testid': 'tut-learn', onclick: learn }, 'Learn more') : null,
      opts.final
        ? h('button.primary', { 'data-testid': 'tut-ok', onclick: close }, 'Got it')
        : h('button', { 'data-testid': 'tut-skip', onclick: () => { close(); opts.onSkip(); } }, 'Skip tutorial'),
      opts.final ? null : h('button.tut-hide', { 'aria-label': 'Hide this hint', 'data-testid': 'tut-hide', onclick: close }, '✕'),
    ),
  );
  host.root.append(banner);
  return close;
}

/** A one-line tip near the top that the player can dismiss. It also goes away by itself after a few seconds. */
export function showTip(host: Host, text: string, opts: { codexId?: string; session?: Session; onLearnMore?: (id: string) => void; ms?: number } = {}): () => void {
  find(host, TIP_ID)?.remove();
  const close = (): void => {
    clearTimeout(timer);
    tip.remove();
  };
  const learn = opts.codexId ? learnMore(host, opts.codexId, opts) : null;
  const tip = h(
    'div.tut-tip',
    { role: 'status', 'aria-live': 'polite', 'data-testid': TIP_ID },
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

function showHintFor(host: Host, session: Session, hint: Hint): void {
  showHint(host, hint.text, {
    codexId: hint.codex,
    session,
    final: hint.id === TUTORIAL_DONE.id,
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
  if (next.status !== before.status || next.step !== before.step || next.tipsShown.length !== before.tipsShown.length) {
    session.update((s) => {
      s.tutorial = next;
    });
  }
  if (hint) showHintFor(host, session, hint);
  if (tip) showTip(host, tip.text, { codexId: tip.codex, session });
}

/** After loading a save: show the hint the tutorial is waiting on, if it is running. */
export function restoreHint(host: Host, session: Session): void {
  const hint = currentHint(session.state.tutorial);
  if (hint) showHintFor(host, session, hint);
}
