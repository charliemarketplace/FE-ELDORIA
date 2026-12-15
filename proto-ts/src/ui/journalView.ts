/**
 * Quest journal: tabs Quests, Choices made, People. Redraws when the session changes.
 */
import { choicesForJournal, mainQuests, questLine, questsByStatus, standingRows, type ShownStatus, type StandingWord } from '../rpg/journal';
import { placeName } from '../rpg/save';
import type { Session } from '../rpg/session';
import { h, openWindow, type Host } from './dom';

export interface JournalOpts {
  /** NPC id -> display name. Falls back to the id made readable. */
  npcName?: (id: string) => string | undefined;
  /** Map id -> place name. */
  placeName?: (mapId: string) => string;
  tab?: Tab;
  onClose?: () => void;
}

type Tab = 'quests' | 'choices' | 'people';

const STATUS_HEAD: Record<ShownStatus, string> = { active: 'Active', available: 'Available', done: 'Done', failed: 'Failed', later: 'Not in this build yet' };
const STATUS_ICON: Record<ShownStatus, string> = { active: '✦', available: '❖', done: '✔', failed: '✖', later: '…' };
const WORD_POS: Record<StandingWord, number> = { hostile: 0, cold: 1, neutral: 2, warm: 3, friendly: 4, devoted: 5 };

export function openJournal(host: Host, session: Session, opts: JournalOpts = {}): () => void {
  let tab: Tab = opts.tab ?? 'quests';
  let off: (() => void) | null = null;
  const { body, close, win } = openWindow(host, {
    title: 'Journal',
    id: 'journal',
    wide: true,
    onClose: () => {
      off?.();
      opts.onClose?.();
    },
  });
  win.classList.add('journal-win');
  body.classList.add('journal');
  const tabs = h('div.tabs', { role: 'tablist', 'aria-label': 'Journal sections' });
  const panel = h('div.tab-panel', { role: 'tabpanel', 'data-testid': 'journal-panel' });
  body.before(tabs);

  /** The main story on top: title, current goal, then the summary and notes. */
  const mainSection = (): HTMLElement | null => {
    const mains = mainQuests(session.story, session.state);
    if (!mains.length) return null;
    return h(
      'section.quest-group.main-story',
      { 'data-testid': 'journal-main' },
      h('h3', {}, 'Main story'),
      ...mains.map((q) => {
        const line = questLine(q, session.state);
        const open = line.status === 'active' || line.status === 'available';
        const done = line.status === 'done';
        return h(
          `article.quest.q-main.q-${line.status}`,
          { 'data-testid': `quest-${q.id}`, 'data-status': line.status },
          h('h4', {}, h('span.q-icon', { 'aria-hidden': 'true' }, done ? STATUS_ICON.done : '★'), ' ', line.title, done ? ` (${STATUS_HEAD.done})` : ''),
          line.goal ? h('p.q-goal', { 'data-testid': 'main-goal' }, h('strong', {}, 'Goal: '), line.goal) : null,
          h('p.q-summary', {}, line.summary),
          line.notes.length && open ? h('ul.q-notes', {}, ...line.notes.map((n) => h('li', {}, n))) : null,
        );
      }),
    );
  };

  const quests = (): HTMLElement => {
    const groups = questsByStatus(session.story, session.state);
    const all = Object.values(groups).flat();
    const main = mainSection();
    if (!all.length && !main) return h('p.empty-note', {}, 'No quests yet. Talk to people and read the guild board.');
    return h(
      'div.quest-groups',
      {},
      main,
      ...(Object.keys(groups) as ShownStatus[])
        .filter((st) => groups[st].length)
        .map((st) =>
          h(
            'section.quest-group',
            { 'data-testid': `journal-${st}` },
            h('h3', {}, `${STATUS_HEAD[st]} (${groups[st].length})`),
            ...groups[st].map((q) => {
              const line = questLine(q, session.state);
              return h(
                `article.quest.q-${st}`,
                { 'data-testid': `quest-${q.id}` },
                h('h4', {}, h('span.q-icon', { 'aria-hidden': 'true' }, STATUS_ICON[st]), ' ', line.title),
                // The quest's current goal (its next step, or how it ended), as the main story shows it.
                line.goal && st !== 'later' ? h('p.q-goal', { 'data-testid': `quest-goal-${q.id}` }, h('strong', {}, st === 'done' || st === 'failed' ? 'Outcome: ' : 'Goal: '), line.goal) : null,
                h('p', {}, line.summary),
                st === 'later' ? h('p.dim', { 'data-testid': `quest-later-${q.id}` }, 'This story is not in this build yet. The journal keeps your promise for later.') : null,
                line.notes.length && st !== 'done' && st !== 'failed' ? h('ul.q-notes', {}, ...line.notes.map((n) => h('li', {}, n))) : null,
              );
            }),
          ),
        ),
    );
  };

  const choices = (): HTMLElement => {
    const rows = choicesForJournal(session.state, session.story);
    if (!rows.length) return h('p.empty-note', {}, 'No big choices made yet.');
    return h(
      'ol.choice-list',
      {},
      ...rows.map((r, i) => h('li', { 'data-testid': `choice-${i}` }, h('div.choice-title', {}, r.title), h('div.choice-pick', {}, `→ ${r.text}`))),
    );
  };

  const people = (): HTMLElement => {
    const rows = standingRows(session.state, opts.npcName);
    if (!rows.length) return h('p.empty-note', {}, 'You have not met anyone who remembers you yet.');
    const place = opts.placeName ?? placeName;
    return h(
      'ul.people',
      {},
      ...rows.map((r) =>
        h(
          `li.person.w-${r.word}`,
          { 'data-testid': `person-${r.id}` },
          h('div.person-name', {}, r.name),
          h(
            'div.standing',
            { 'aria-label': `Standing: ${r.word}` },
            h('span.standing-meter', { 'aria-hidden': 'true' }, ...[0, 1, 2, 3, 4, 5].map((i) => h(`span.pip${i <= WORD_POS[r.word] ? '.lit' : ''}`))),
            h('span.standing-word', {}, r.word),
          ),
          h('div.person-meta.dim', {}, `Met ${r.met} ${r.met === 1 ? 'time' : 'times'}`, r.lastPlace ? ` · last at ${place(r.lastPlace)}` : ''),
        ),
      ),
    );
  };

  const render = (): void => {
    const defs: [Tab, string][] = [
      ['quests', 'Quests'],
      ['choices', 'Choices made'],
      ['people', 'People'],
    ];
    tabs.replaceChildren(
      ...defs.map(([id, label]) =>
        h(
          `button.tab${tab === id ? '.on' : ''}`,
          { role: 'tab', 'aria-selected': tab === id ? 'true' : 'false', 'data-testid': `journal-tab-${id}`, onclick: () => ((tab = id), render()) },
          label,
        ),
      ),
    );
    panel.replaceChildren(tab === 'quests' ? quests() : tab === 'choices' ? choices() : people());
  };

  body.append(panel);
  render();
  off = session.on(() => render());
  return close;
}
