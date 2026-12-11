/**
 * Combat-and-roll log: the battle log (when given) and the out-of-battle log, newest first.
 * Lines with a d20 roll are highlighted; "Dice only" hides the rest.
 */
import { logEntries, type LogRow } from '../rpg/journal';
import type { Session } from '../rpg/session';
import { h, openWindow, type Host } from './dom';

type Filter = 'all' | 'battle' | 'journey';

export function openLog(host: Host, session: Session, battleLog?: string[], onClose?: () => void): () => void {
  let filter: Filter = 'all';
  let diceOnly = false;
  let off: (() => void) | null = null;
  const { body, close, win } = openWindow(host, {
    title: 'Log',
    id: 'log',
    wide: true,
    onClose: () => {
      off?.();
      onClose?.();
    },
  });
  win.classList.add('log-win');
  body.classList.add('log-body');
  const bar = h('div.tabs.log-tools');
  body.before(bar);
  const listEl = h('ol.log-list', { 'data-testid': 'log-list', 'aria-live': 'off' });

  const line = (r: LogRow, i: number): HTMLElement =>
    h(
      `li.log-line.src-${r.source}${r.dice ? '.dice' : ''}`,
      { 'data-testid': `log-line-${i}` },
      r.dice ? h('span.die', { 'aria-label': 'dice roll' }, '⚄') : null,
      h('span.log-text', {}, r.text),
    );

  const render = (): void => {
    const filters: [Filter, string][] = battleLog
      ? [
          ['all', 'All'],
          ['battle', 'Battle'],
          ['journey', 'Journey'],
        ]
      : [];
    bar.replaceChildren(
      ...filters.map(([id, label]) =>
        h(`button.tab${filter === id ? '.on' : ''}`, { 'data-testid': `log-tab-${id}`, 'aria-pressed': filter === id ? 'true' : 'false', onclick: () => ((filter = id), render()) }, label),
      ),
      h(`button.tab.dice-only${diceOnly ? '.on' : ''}`, { 'data-testid': 'log-dice-only', 'aria-pressed': diceOnly ? 'true' : 'false', onclick: () => ((diceOnly = !diceOnly), render()) }, '⚄ Dice only'),
    );
    const rows = logEntries(session.state.log, battleLog).filter((r) => (filter === 'all' || r.source === filter) && (!diceOnly || r.dice));
    listEl.replaceChildren(...rows.map(line));
    if (!rows.length) listEl.append(h('li.empty-note', {}, diceOnly ? 'No dice rolls yet.' : 'Nothing has happened yet.'));
  };

  body.append(listEl);
  render();
  off = session.on(() => render());
  return close;
}
