/**
 * "The story so far" window: shown after Gravewatch Ford (crypt left for later), after the crypt, and at rank D,
 * the end of this build (src/rpg/ending.ts decides when). A short summary from the story flags, each hero's level, and two buttons.
 */
import { endReached, endSummary, type EndKey } from '../rpg/ending';
import type { Session } from '../rpg/session';
import { h, openWindow, type Host } from './dom';
import './end.css';

export interface EndOpts {
  /** Which end this marks; stored in the end_shown flag so the window shows once for it. */
  key: EndKey;
  /** Back to the title screen (the game autosaves first in main.ts). */
  onTitle(): void;
  /** The window closed with Keep exploring (or the close button). */
  onClose?(): void;
}

export function openEnd(host: Host, session: Session, opts: EndOpts): () => void {
  session.update((s) => endReached(session.story, s, opts.key, () => session.d20()));
  session.logLine(`The end of the story so far (${opts.key}).`);
  const sum = endSummary(session.state);
  // A battle tip toast (tutorialView, 9 s) can outlive a quick fight and sit over this window's header.
  host.root.querySelector('[data-testid="tut-tip"]')?.remove();
  let toTitle = false;
  const { body, close, win } = openWindow(host, {
    title: 'The story so far',
    id: 'end-window',
    onClose: () => (toTitle ? opts.onTitle() : opts.onClose?.()),
  });
  win.classList.add('end-win');
  body.append(
    h('p.end-kicker', {}, opts.key === 'fortress' ? 'Thank you for playing' : opts.key === 'trials' ? 'The end of Act 1' : 'The story so far'),
    h('h3.end-title', { 'data-testid': 'end-title' }, sum.title),
    h('p', {}, opts.key === 'fortress'
      ? 'This is the end of the story so far. Here is what your party did:'
      : opts.key === 'trials'
        ? 'Here is what your party did in Act 1. Act 2 is next: Lyra Keswick, by the guild door, has a rank C job for the old fortress.'
        : 'Here is what your party did so far. The guild trials are next: talk to Lyra Keswick by the guild door in the market.'),
    h('ul.end-lines', { 'data-testid': 'end-summary' }, ...sum.lines.map((l) => h('li', {}, l))),
    h(
      'table.end-heroes',
      { 'data-testid': 'end-heroes' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Hero'), h('th.num', {}, 'Level'), h('th.num', {}, 'XP'))),
      h('tbody', {}, ...sum.heroes.map((m) => h('tr', {}, h('td', {}, m.name), h('td.num', {}, m.levelUp ? h('span.end-levelup', { 'data-testid': 'end-levelup' }, `${m.level} → ${m.level + 1}`) : String(m.level)), h('td.num', {}, m.xp.toLocaleString('en-US'))))),
    ),
    // The XP for a new level arrives with the last fight, before the hero can take it: say so, so "Level 3, 6,000 XP" does not read like a bug.
    sum.heroes.some((m) => m.levelUp)
      ? h('p.end-levelup-note', { 'data-testid': 'end-levelup-note' }, 'A gold arrow means the hero has the XP for the next level. Keep exploring, then open Menu > Party to take it.')
      : '',
    h('p.dim', {}, `Gold: ${sum.gold} gp. You can keep exploring: the game keeps saving as you go.`),
    h(
      'div.row.end-actions',
      {},
      h('button', { 'data-testid': 'end-title-button', onclick: () => ((toTitle = true), close()) }, 'Title screen'),
      h('button.primary', { 'data-testid': 'end-keep', onclick: () => close() }, 'Keep exploring'),
    ),
  );
  return close;
}
