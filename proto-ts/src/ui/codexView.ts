/**
 * The Encyclopedia window: category tabs, a search box, the entry list and the entry page.
 * Phone (narrow): one column, tap an entry to open it, Back returns to the list.
 * Desktop: list and entry side by side. Styles in src/ui/codex.css.
 */
import { allEntries, CATEGORIES, CodexCategory, CodexEntry, entry as getEntry, isOpen, linkify, search } from '../rpg/codex';
import type { Session } from '../rpg/session';
import { clipFor } from '../data/codex/clips';
import { clipPlayer } from './codexClip';
import { clear, h, Host, openWindow } from './dom';
import { tutorialEvent } from './tutorialView';

type Tab = CodexCategory | 'all';

const categoryLabel = (c: CodexCategory): string => CATEGORIES.find((x) => x.id === c)?.label ?? c;

/** Open the Encyclopedia, optionally at one entry. Returns a close function. */
export function openCodex(host: Host, session: Session, startId?: string): () => void {
  const unlocked = (): string[] => session.state.codex;
  const start = startId ? getEntry(startId) : undefined;
  let tab: Tab = start ? start.category : 'all';
  let query = '';
  let selected: string | null = start && isOpen(start, unlocked()) ? start.id : null;

  const tabs = h('div.codex-tabs', { role: 'tablist', 'aria-label': 'Categories', 'data-testid': 'codex-tabs' });
  const searchBox = h('input.codex-search', {
    type: 'search',
    placeholder: 'Search rules, people, places…',
    'aria-label': 'Search the Encyclopedia',
    'data-testid': 'codex-search',
    autocomplete: 'off',
  }) as HTMLInputElement;
  const list = h('div.codex-list.list', { role: 'list', 'data-testid': 'codex-list' });
  const page = h('article.codex-entry', { 'data-testid': 'codex-entry', 'aria-live': 'polite' });
  const root = h('div.codex', {}, tabs, searchBox, h('div.codex-main', {}, list, page));

  let unsubscribe = (): void => {};
  const { body, close } = openWindow(host, { title: 'Encyclopedia', id: 'codex', wide: true, onClose: () => unsubscribe() });
  body.classList.add('codex-body');
  body.append(root);

  const select = (id: string | null): void => {
    selected = id;
    renderList();
    renderPage();
    root.classList.toggle('show-entry', !!id);
    page.scrollTop = 0;
    // On a phone the window body scrolls the single column; bring the page into view.
    if (id) body.scrollTop = 0;
  };

  const renderTabs = (): void => {
    clear(tabs);
    const all: Array<{ id: Tab; label: string }> = [{ id: 'all', label: 'All' }, ...CATEGORIES];
    for (const t of all) {
      const on = t.id === tab && !query;
      const b = h(
        `button.codex-tab${on ? '.on' : ''}`,
        { role: 'tab', 'aria-selected': on ? 'true' : 'false', 'data-testid': `codex-tab-${t.id}`, onclick: () => {
          tab = t.id;
          query = '';
          searchBox.value = '';
          select(null);
          renderTabs();
        } },
        t.label,
      );
      tabs.append(b);
      if (on) requestAnimationFrame(() => b.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }));
    }
  };

  const itemButton = (e: CodexEntry, showCategory: boolean): HTMLElement => {
    if (!isOpen(e, unlocked())) {
      return h('button.codex-item.locked', { disabled: true, role: 'listitem', 'data-testid': `codex-item-${e.id}` },
        h('span.codex-item-title', {}, '???'), h('span.codex-item-sum.dim', {}, '— not met yet'));
    }
    return h(
      `button.codex-item${e.id === selected ? '.on' : ''}`,
      { role: 'listitem', 'aria-current': e.id === selected ? 'true' : undefined, 'data-testid': `codex-item-${e.id}`, onclick: () => select(e.id) },
      h('span.codex-item-title', {}, e.title, e.houseRule ? h('span.tag.codex-house', {}, 'House rule') : null,
        showCategory ? h('span.tag', {}, categoryLabel(e.category)) : null),
      h('span.codex-item-sum.dim', {}, e.summary),
    );
  };

  const renderList = (): void => {
    clear(list);
    if (query.trim()) {
      const found = search(query, unlocked());
      if (!found.length) list.append(h('p.dim.codex-empty', { 'data-testid': 'codex-none' }, `Nothing found for “${query.trim()}”.`));
      for (const e of found) list.append(itemButton(e, true));
      return;
    }
    const shown = (tab === 'all' ? CATEGORIES.map((c) => c.id) : [tab]).flatMap((c) => allOf(c));
    for (const e of shown) list.append(itemButton(e, tab === 'all'));
  };

  const linked = (text: string, self: string, seen: Set<string>): HTMLElement => {
    const p = h('p');
    for (const seg of linkify(text, { unlocked: unlocked(), exclude: self, linked: seen })) {
      if (!seg.id) p.append(seg.text);
      else {
        const id = seg.id;
        p.append(h('button.codex-link', { 'data-testid': `codex-link-${id}`, onclick: () => goTo(id) }, seg.text));
      }
    }
    return p;
  };

  const renderPage = (): void => {
    clear(page);
    const e = selected ? getEntry(selected) : undefined;
    if (!e) {
      page.append(h('p.dim.codex-hint', {}, query ? 'Pick a result to read it.' : 'Pick an entry to read it. Search finds words in titles and text.'));
      return;
    }
    const seen = new Set<string>();
    page.append(
      h('button.codex-back', { 'data-testid': 'codex-back', onclick: () => select(null) }, '‹ Back'),
      h('h3.codex-title', {}, e.title),
      h('div.row.codex-tags', {},
        h('span.tag', {}, categoryLabel(e.category)),
        e.houseRule ? h('span.tag.codex-house', { 'data-testid': 'codex-house-tag', title: `House rule ${e.houseRule}` }, 'House rule') : null),
      h('p.codex-summary', {}, e.summary),
    );
    const clip = clipFor(e.id);
    if (clip) page.append(clipPlayer(clip, e.title));
    page.append(...e.body.map((para) => linked(para, e.id, seen)));
    if (e.srd) page.append(h('p.codex-srd.dim', { 'data-testid': 'codex-srd' }, `SRD: ${e.srd}`));
    if (e.see?.length) {
      const see = h('div.row.codex-see', { 'data-testid': 'codex-see' });
      for (const id of e.see) {
        const target = getEntry(id);
        if (!target) continue;
        see.append(isOpen(target, unlocked())
          ? h('button', { 'data-testid': `codex-see-${id}`, onclick: () => goTo(id) }, target.title)
          : h('button.locked', { disabled: true, 'data-testid': `codex-see-${id}` }, '???'));
      }
      page.append(h('h4.codex-see-head', {}, 'See also'), see);
    }
  };

  /** Follow a link: switch to the target's tab so the list shows where it lives. */
  const goTo = (id: string): void => {
    const target = getEntry(id);
    if (!target || !isOpen(target, unlocked())) return;
    query = '';
    searchBox.value = '';
    tab = target.category;
    renderTabs();
    select(id);
  };

  searchBox.addEventListener('input', () => {
    query = searchBox.value;
    selected = null;
    root.classList.remove('show-entry');
    renderTabs();
    renderList();
    renderPage();
  });
  searchBox.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return;
    const first = search(query, unlocked())[0];
    if (first) select(first.id);
  });

  renderTabs();
  select(selected);
  // Redraw when the player unlocks something while the window is open.
  let known = unlocked().length;
  unsubscribe = session.on((s) => {
    if (s.codex.length === known) return;
    known = s.codex.length;
    renderList();
    renderPage();
  });
  if (selected) root.classList.add('show-entry');
  tutorialEvent(host, session, 'codex:opened');
  return close;
}

/** Every entry of one category, locked ones included (they show as "???"). */
function allOf(c: CodexCategory): CodexEntry[] {
  return allEntries().filter((e) => e.category === c);
}
