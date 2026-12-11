/**
 * World map window (menu > Map): the places the party knows as a small drawing, roads between them, a ring on
 * the place where the party stands, and "?" for a place one road away. Under the drawing, one card per known
 * place: what is done there, how many people have news, and a button to its Encyclopedia entry.
 * The model is src/rpg/worldMap.ts.
 */
import { entry, isOpen, placeEntryId } from '../rpg/codex';
import type { Session } from '../rpg/session';
import { worldMapView, type MapNode, type WorldMapView } from '../rpg/worldMap';
import type { Story } from '../story/types';
import type { World } from '../world/types';
import { h, openWindow, type Host } from './dom';

export interface MapOpts {
  world: World;
  story: Story;
  /** Open an Encyclopedia entry (the "About" button on a place). */
  onCodex?: (id: string) => void;
  onClose?: () => void;
}

const CELL_W = 150;
const CELL_H = 104;
const NODE_W = 124;
const NODE_H = 52;

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cx = (n: Pick<MapNode, 'x'>, minX: number): number => (n.x - minX) * CELL_W + CELL_W / 2;
const cy = (n: Pick<MapNode, 'y'>, minY: number): number => (n.y - minY) * CELL_H + CELL_H / 2;

/** The drawing as SVG markup. Text is escaped. */
export function mapSvg(v: WorldMapView): string {
  if (!v.nodes.length) return '';
  const minX = Math.min(...v.nodes.map((n) => n.x));
  const minY = Math.min(...v.nodes.map((n) => n.y));
  const w = (Math.max(...v.nodes.map((n) => n.x)) - minX + 1) * CELL_W;
  const ht = (Math.max(...v.nodes.map((n) => n.y)) - minY + 1) * CELL_H;
  const at = new Map(v.nodes.map((n) => [n.id, n]));
  const roads = v.links
    .map((l) => {
      const a = at.get(l.a)!;
      const b = at.get(l.b)!;
      const [x1, y1, x2, y2] = [cx(a, minX), cy(a, minY), cx(b, minX), cy(b, minY)];
      // Two places in one column with a third between them (the guild road from the market's south gate round the
      // walls): the road leaves the southern place from its bottom edge, swings west and comes up to the northern one,
      // so it reads as a road out of the south gate and not as a second road north.
      const between = a.x === b.x && Math.abs(a.y - b.y) > 1;
      if (!between) return `<path class="wm-road${l.known ? '' : ' is-unknown'}" d="M${x1},${y1} L${x2},${y2}"/>`;
      const [sx, sy, nx, ny] = y1 > y2 ? [x1, y1, x2, y2] : [x2, y2, x1, y1];
      const bottom = sy + NODE_H / 2;
      const d = `M${sx},${bottom} C${sx},${bottom + 34} ${sx - CELL_W * 0.8},${bottom + 34} ${sx - CELL_W * 0.8},${sy} S${nx - CELL_W * 0.6},${ny} ${nx - NODE_W / 2},${ny}`;
      return `<path class="wm-road${l.known ? '' : ' is-unknown'}" data-road="${esc(l.a)}-${esc(l.b)}" d="${d}"/><text class="wm-road-label" x="${sx + 8}" y="${bottom + 30}">south gate</text>`;
    })
    .join('');
  const places = v.nodes
    .map((n) => {
      const x = cx(n, minX) - NODE_W / 2;
      const y = cy(n, minY) - NODE_H / 2;
      const cls = ['wm-place', n.known ? 'is-known' : 'is-unknown', n.here ? 'is-here' : '', n.sites.length && n.sites.every((s) => s.done) ? 'is-done' : ''].filter(Boolean).join(' ');
      const badge = n.news ? `<circle class="wm-news" cx="${x + NODE_W - 4}" cy="${y + 4}" r="11"/><text class="wm-news-text" x="${x + NODE_W - 4}" y="${y + 8}" text-anchor="middle">!</text>` : '';
      const ring = n.here ? `<rect class="wm-ring" x="${x - 6}" y="${y - 6}" width="${NODE_W + 12}" height="${NODE_H + 12}" rx="16"/>` : '';
      const lines = n.title.length > 14 && n.title.includes(' ') ? [n.title.slice(0, n.title.lastIndexOf(' ', 14) > 0 ? n.title.lastIndexOf(' ', 14) : n.title.indexOf(' ')), ''] : [n.title];
      if (lines.length === 2) lines[1] = n.title.slice(lines[0].length + 1);
      const ty = y + NODE_H / 2 + (lines.length === 2 ? -3 : 5);
      const text = lines.map((t, i) => `<tspan x="${x + NODE_W / 2}" dy="${i ? 16 : 0}">${esc(t)}</tspan>`).join('');
      return `<g class="${cls}" data-place="${esc(n.id)}">${ring}<rect class="wm-box" x="${x}" y="${y}" width="${NODE_W}" height="${NODE_H}" rx="10"/><text class="wm-name" x="${x + NODE_W / 2}" y="${ty}" text-anchor="middle">${text}</text>${badge}</g>`;
    })
    .join('');
  // A bent road swings about 45 px left of its column and 35 px under the southern place: make room for it.
  const bent = v.links.some((l) => at.get(l.a)!.x === at.get(l.b)!.x && Math.abs(at.get(l.a)!.y - at.get(l.b)!.y) > 1);
  const left = bent ? 50 : 8;
  const under = bent ? 30 : 0;
  return `<svg class="wm-svg" viewBox="${-left} -8 ${w + left + 8} ${ht + 16 + under}" role="img" aria-label="Map of the places the party knows" xmlns="http://www.w3.org/2000/svg">${roads}${places}</svg>`;
}

export function openWorldMap(host: Host, session: Session, opts: MapOpts): () => void {
  const v = worldMapView(opts.world, opts.story, session.state);
  const { body, close, win } = openWindow(host, { title: 'Map', id: 'map', wide: true, onClose: opts.onClose });
  win.classList.add('map-win');
  const draw = h('div.wm-draw', { 'data-testid': 'map-drawing' });
  draw.innerHTML = mapSvg(v);
  const known = v.nodes.filter((n) => n.known).sort((a, b) => Number(b.here) - Number(a.here) || a.y - b.y || a.x - b.x);
  const unknown = v.nodes.filter((n) => !n.known).length;
  const card = (n: MapNode): HTMLElement => {
    const codexId = placeEntryId(n.id);
    const e = entry(codexId);
    const canRead = !!e && isOpen(e, session.state.codex) && !!opts.onCodex;
    return h(
      `li.wm-card${n.here ? '.is-here' : ''}`,
      { 'data-testid': `map-place-${n.id}` },
      h('div.wm-card-head', {}, h('strong', {}, n.title), n.here ? h('span.wm-here', {}, 'You are here') : null),
      n.sites.length
        ? h('ul.wm-sites', {}, ...n.sites.map((s) => h(`li.wm-site${s.done ? '.is-done' : ''}`, {}, h('span.wm-mark', { 'aria-hidden': 'true' }, s.done ? '✓' : '•'), h('span', {}, `${s.label}: ${s.status}`))))
        : null,
      h('p.wm-people', {}, n.news ? `${n.news} ${n.news === 1 ? 'person has' : 'people have'} something new to say.` : 'Nobody here has news.'),
      canRead ? h('button.wm-about', { onclick: () => opts.onCodex!(codexId), 'data-testid': `map-about-${n.id}` }, 'About this place') : null,
    );
  };
  body.append(
    h(
      'div.wm',
      {},
      draw,
      h('p.wm-key', {}, unknown ? `"?" marks a road to a place you have not been yet. "!" means someone there has news.` : '"!" means someone there has news.'),
      h('ul.wm-cards', {}, ...known.map(card)),
    ),
  );
  return close;
}
