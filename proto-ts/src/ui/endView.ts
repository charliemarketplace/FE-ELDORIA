/**
 * "End of this build" window: shown after the last fight the player chooses to take past Gravewatch Ford
 * (src/rpg/ending.ts decides when). A short summary from the story flags, each hero's level, and two buttons.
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
  session.logLine(`End of this build reached (${opts.key}).`);
  const sum = endSummary(session.state);
  // A battle tip toast (tutorialView, 9 s) can outlive a quick fight and sit over this window's header.
  host.root.querySelector('[data-testid="tut-tip"]')?.remove();
  let toTitle = false;
  const { body, close, win } = openWindow(host, {
    title: 'End of this build',
    id: 'end-window',
    onClose: () => (toTitle ? opts.onTitle() : opts.onClose?.()),
  });
  win.classList.add('end-win');
  body.append(
    h('p.end-kicker', {}, 'Thank you for playing'),
    h('h3.end-title', { 'data-testid': 'end-title' }, sum.title),
    h('p', {}, 'This is as far as the story goes in this build. Here is what your party did:'),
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
