/**
 * In-game menu: a panel of large icon-and-label tiles (2 columns on a phone, 4 on desktop)
 * with the party's gold, play time and place on top. The menu stays open under the window a
 * tile opens, so closing that window comes back here. Quit asks first.
 */
import { campPairs } from '../rpg/camp';
import { canLevelUp } from '../rpg/character';
import { formatPlayTime, placeName } from '../rpg/save';
import type { Session } from '../rpg/session';
import { h, openWindow, type Host } from './dom';
import { campTalks } from './campView';
import { askConfirm } from './saveView';
import { menuBadges } from './uiText';

export interface MenuActions {
  party(): void;
  codex(): void;
  journal(): void;
  map(): void;
  camp(): void;
  arena(): void;
  log(): void;
  settings(): void;
  save(): void;
  load(): void;
  quit(): void;
}

export interface MenuOpts {
  placeName?: (mapId: string) => string;
  onClose?: () => void;
}

type TileId = keyof MenuActions;
const TILES: { id: TileId; icon: string; label: string; hint: string }[] = [
  { id: 'party', icon: '♞', label: 'Party', hint: 'Heroes, gear and spells' },
  { id: 'journal', icon: '✎', label: 'Journal', hint: 'Quests, choices, people' },
  { id: 'map', icon: '⌖', label: 'Map', hint: 'Where you have been' },
  { id: 'camp', icon: '♨', label: 'Camp', hint: 'Bonds and talks' },
  { id: 'arena', icon: '⚔︎', label: 'Arena', hint: 'Practice fights in waves' },
  { id: 'codex', icon: '❖', label: 'Encyclopedia', hint: 'Rules and lore' },
  { id: 'log', icon: '☰', label: 'Log', hint: 'Rolls and events' },
  { id: 'save', icon: '⇩', label: 'Save', hint: 'Write a save slot' },
  { id: 'load', icon: '⇧', label: 'Load', hint: 'Open a save slot' },
  { id: 'settings', icon: '⚙︎', label: 'Settings', hint: 'Text, contrast, difficulty' },
  { id: 'quit', icon: '⌂', label: 'Quit', hint: 'Back to the title screen' },
];

export function openMenu(host: Host, session: Session, actions: MenuActions, opts: MenuOpts = {}): () => void {
  let off: (() => void) | null = null;
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && host.root.lastElementChild === scrim) close();
  };
  const { body, close, win } = openWindow(host, {
    title: 'Menu',
    id: 'menu',
    wide: true,
    onClose: () => {
      off?.();
      document.removeEventListener('keydown', onKey);
      opts.onClose?.();
    },
  });
  const scrim = win.parentElement as HTMLElement;
  win.classList.add('menu-win');
  body.classList.add('menu');

  const stats = h('div.menu-stats', { 'data-testid': 'menu-stats' });
  const drawStats = (): void => {
    const s = session.state;
    const names = s.party.members.map((m) => m.name);
    stats.replaceChildren(
      h('div.stat', { 'data-testid': 'menu-gold' }, h('span.stat-icon.coin', { 'aria-hidden': 'true' }), h('span.stat-val.gold', {}, `${session.gold}`), h('span.stat-unit', {}, 'gp')),
      h('div.stat', { 'data-testid': 'menu-time' }, h('span.stat-icon', { 'aria-hidden': 'true' }, '⏱'), h('span.stat-val', {}, formatPlayTime(s.playSeconds)), h('span.stat-unit', {}, 'played')),
      h('div.stat.stat-place', {}, h('span.stat-icon', { 'aria-hidden': 'true' }, '⚑'), h('span.stat-val', {}, (opts.placeName ?? placeName)(s.world.map))),
      ...(names.length ? [h('div.menu-party.dim', {}, names.join(' · '))] : []),
    );
  };

  const run = (id: TileId): void => {
    if (id === 'quit') {
      askConfirm(host, {
        id: 'confirm-quit',
        title: 'Quit to title?',
        text: 'The game saves to the autosave slot first. Pick Continue on the title screen to come back.',
        yes: 'Quit',
        danger: true,
        onYes: () => {
          close();
          actions.quit();
        },
      });
      return;
    }
    actions[id]();
  };

  // Badges: a hero can level up, or a camp talk is ready. Both are easy to miss after the battle result closes.
  const badges: Partial<Record<TileId, string>> = menuBadges({
    levelUps: session.state.party.members.filter((m) => canLevelUp(m)).length,
    talksReady: campPairs(session.state, campTalks()).filter((p) => p.ready).length,
  });
  const grid = h(
    'div.tiles',
    { 'data-testid': 'menu-tiles' },
    ...TILES.map((t) =>
      h(
        `button.tile.t-${t.id}`,
        { 'data-testid': `menu-${t.id}`, onclick: () => run(t.id), 'aria-label': `${t.label}: ${badges[t.id] ? `${badges[t.id]}. ` : ''}${t.hint}` },
        h('span.tile-gem', { 'aria-hidden': 'true' }, h('span.tile-icon', {}, t.icon)),
        h('span.tile-label', {}, t.label),
        badges[t.id] ? h('span.tile-badge', { 'data-testid': `menu-badge-${t.id}`, 'aria-hidden': 'true' }, badges[t.id]) : h('span.tile-hint', {}, t.hint),
      ),
    ),
  );

  body.append(stats, grid);
  drawStats();
  off = session.on(drawStats);
  document.addEventListener('keydown', onKey);
  (grid.firstElementChild as HTMLElement | null)?.focus();
  return close;
}
