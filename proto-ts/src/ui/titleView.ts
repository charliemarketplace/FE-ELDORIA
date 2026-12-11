/**
 * Title screen: a CSS-only night scene (starry sky, moon, the walled city in silhouette,
 * drifting embers that stop under reduced motion) with the game name and big buttons.
 * No images or web fonts.
 */
import { h, type Host } from './dom';

export interface TitleOpts {
  /** Show Continue (loads the newest save). */
  hasSaves: boolean;
  onContinue(): void;
  onNewGame(): void;
  onLoad(): void;
  onCodex(): void;
  onSettings(): void;
}

export const GAME_TITLE = 'FE-ELDORIA';
export const GAME_SUBTITLE = 'Steel, dice and the walled city';

/** A fixed, even spread of embers so screenshots match from run to run. */
function embers(n: number): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (let i = 0; i < n; i++) {
    const x = (i * 37 + 11) % 100;
    const delay = ((i * 7) % 13) * 0.9;
    const dur = 9 + ((i * 5) % 7);
    const size = 2 + (i % 3);
    const drift = ((i * 23) % 41) - 20;
    out.push(h('span.ember', { style: `--x:${x}%;--delay:-${delay}s;--dur:${dur}s;--size:${size}px;--drift:${drift}px` }));
  }
  return out;
}

function city(): HTMLElement {
  const windows = (n: number, cls: string): HTMLElement[] => Array.from({ length: n }, (_, i) => h(`span.win-light.${cls}`, { style: `--i:${i}` }));
  return h(
    'div.ts-city',
    { 'aria-hidden': 'true' },
    h('div.ts-hills'),
    h('div.ts-spire.sp1'),
    h('div.ts-spire.sp2'),
    h('div.ts-spire.sp3'),
    h('div.ts-roofs'),
    h('div.ts-tower.tw1', {}, h('span.roof'), ...windows(2, 'wl')),
    h('div.ts-tower.tw2', {}, h('span.roof'), ...windows(2, 'wl')),
    h('div.ts-tower.tw3', {}, h('span.roof'), ...windows(1, 'wl')),
    h('div.ts-tower.tw4', {}, h('span.roof'), ...windows(1, 'wl')),
    h('div.ts-wall', {}, h('span.ts-gate'), h('span.ts-torch.left'), h('span.ts-torch.right')),
    h('div.ts-ground'),
  );
}

/** Show the title screen. Returns a close function that removes it. */
export function openTitle(host: Host, opts: TitleOpts): () => void {
  const btn = (id: string, label: string, sub: string, fn: () => void, primary = false): HTMLElement =>
    h(`button.ts-btn${primary ? '.primary' : ''}`, { 'data-testid': `title-${id}`, onclick: fn }, h('span.ts-btn-label', {}, label), h('span.ts-btn-sub', {}, sub));

  const el = h(
    'div.title-screen',
    { 'data-testid': 'title', role: 'main' },
    h('div.ts-sky', { 'aria-hidden': 'true' }, h('div.ts-stars'), h('div.ts-stars.far'), h('div.ts-moon')),
    city(),
    h('div.ts-embers', { 'aria-hidden': 'true' }, ...embers(22)),
    h(
      'div.ts-content',
      {},
      h(
        'header.ts-logo',
        {},
        h('h1.ts-name', { 'data-testid': 'title-name' }, GAME_TITLE),
        h('p.ts-sub', {}, GAME_SUBTITLE),
      ),
      h(
        'nav.ts-menu',
        { 'aria-label': 'Main menu' },
        opts.hasSaves ? btn('continue', 'Continue', 'Pick up from your newest save', opts.onContinue, true) : null,
        btn('new', 'New game', 'Make your party and set out', opts.onNewGame, !opts.hasSaves),
        btn('load', 'Load', 'Open a save slot or a save file', opts.onLoad),
        h(
          'div.ts-row',
          {},
          btn('codex', 'Encyclopedia', 'Rules and lore', opts.onCodex),
          btn('settings', 'Settings', 'Text, contrast, difficulty', opts.onSettings),
        ),
      ),
      h('footer.ts-foot', {}, 'Prototype · d20 rules from the 3.5e SRD'),
    ),
  );
  host.root.append(el);
  (el.querySelector('.ts-btn') as HTMLElement | null)?.focus();
  return () => el.remove();
}
