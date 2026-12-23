/**
 * The Map window (menu > Map): the region map (D-351). The land is drawn in code (rivers, woods, hills) with roads
 * between the places the party knows, a ring on the place where it stands, "?" for a place one road away, "!" where
 * someone has news and a red mark where a bandit band waits. Under the drawing, one card per known place: what is
 * done there, who has news, a button to its Encyclopedia entry, and "Travel here" (fast travel) for any other known
 * place. The model is src/rpg/worldMap.ts; the land is world/region.yaml.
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
  /** Fast travel to a known place. Left out where the party cannot travel (the Map opened outside the field). */
  onTravel?: (id: string) => void;
  onClose?: () => void;
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const r1 = (n: number): string => String(Math.round(n * 10) / 10);
const line = (pts: Array<[number, number]>): string => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(x)},${r1(y)}`).join(' ');

/** Small fixed offsets, so a wood or a range of hills looks the same every time it is drawn. */
const SPOTS: Array<[number, number, number]> = [[0, 0, 1], [-0.55, 0.25, 0.8], [0.5, 0.3, 0.75], [-0.2, -0.5, 0.7], [0.35, -0.45, 0.65], [0.05, 0.6, 0.6]];

function featureSvg(f: WorldMapView['features'][number]): string {
  const x = f.x ?? 0;
  const y = f.y ?? 0;
  const r = f.r ?? 20;
  switch (f.kind) {
    case 'river':
      return `<path class="wm-river" d="${line(f.points ?? [])}"/>`;
    case 'stream':
      return `<path class="wm-stream" d="${line(f.points ?? [])}"/>`;
    case 'forest':
      return `<g class="wm-forest">${SPOTS.map(([dx, dy, k]) => `<circle cx="${r1(x + dx * r)}" cy="${r1(y + dy * r)}" r="${r1(r * 0.42 * k)}"/>`).join('')}</g>`;
    case 'hills':
      return `<g class="wm-hills">${SPOTS.slice(0, 4)
        .map(([dx, dy, k]) => {
          const cx = x + dx * r;
          const cy = y + dy * r * 0.6;
          const s = r * 0.45 * k;
          return `<path d="M${r1(cx - s)},${r1(cy + s * 0.6)} L${r1(cx)},${r1(cy - s * 0.7)} L${r1(cx + s)},${r1(cy + s * 0.6)} Z"/>`;
        })
        .join('')}</g>`;
    case 'marsh':
      return `<g class="wm-marsh"><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r1(r * 0.6)}"/>${SPOTS.slice(0, 4).map(([dx, dy]) => `<path d="M${r1(x + dx * r - 6)},${r1(y + dy * r * 0.5)} h12"/>`).join('')}</g>`;
    case 'town':
      return `<rect class="wm-walls" x="${r1(x - r)}" y="${r1(y - r)}" width="${r1(2 * r)}" height="${r1(2 * r)}" rx="6"/>`;
    default:
      return '';
  }
}

function iconSvg(n: MapNode): string {
  const { x, y } = n;
  if (!n.known) return `<circle class="wm-icon" cx="${x}" cy="${y}" r="10"/><text class="wm-q" x="${x}" y="${y + 5}" text-anchor="middle">?</text>`;
  switch (n.kind) {
    case 'town':
      return `<path class="wm-icon" d="M${x - 11},${y + 9} V${y - 3} L${x},${y - 12} L${x + 11},${y - 3} V${y + 9} Z"/>`;
    case 'fork':
      return `<path class="wm-icon" d="M${x},${y - 9} L${x + 9},${y} L${x},${y + 9} L${x - 9},${y} Z"/>`;
    case 'wild':
      return `<path class="wm-icon" d="M${x - 10},${y + 8} L${x},${y - 10} L${x + 10},${y + 8} Z"/>`;
    default:
      return `<circle class="wm-icon" cx="${x}" cy="${y}" r="9"/>`;
  }
}

/** The drawing as SVG markup. Text is escaped. */
export function mapSvg(v: WorldMapView): string {
  if (!v.nodes.length) return '';
  const at = new Map(v.nodes.map((n) => [n.id, n]));
  const land = v.features.map(featureSvg).join('');
  const roads = v.links
    .map((l) => {
      const a = at.get(l.a)!;
      const b = at.get(l.b)!;
      const pts: Array<[number, number]> = [[a.x, a.y], ...l.via, [b.x, b.y]];
      const path = `<path class="wm-road${l.known ? '' : ' is-unknown'}" data-road="${esc(l.a)}-${esc(l.b)}" d="${line(pts)}"/>`;
      if (!l.label || !l.known) return path;
      // The label sits by the middle of the road: on its middle bend, or halfway along a straight road.
      const mid = pts.length > 2 ? pts[Math.floor(pts.length / 2)] : ([(a.x + b.x) / 2, (a.y + b.y) / 2] as [number, number]);
      return `${path}<text class="wm-road-label" x="${r1(mid[0] + 6)}" y="${r1(mid[1] - 6)}">${esc(l.label)}</text>`;
    })
    .join('');
  const places = v.nodes
    .map((n) => {
      const cls = ['wm-place', `is-${n.kind}`, n.known ? 'is-known' : 'is-unknown', n.here ? 'is-here' : '', n.sites.length && n.sites.every((s) => s.done) ? 'is-done' : '']
        .filter(Boolean)
        .join(' ');
      const ring = n.here ? `<circle class="wm-ring" cx="${n.x}" cy="${n.y}" r="17"/>` : '';
      const news = n.news ? `<circle class="wm-news" cx="${n.x + 12}" cy="${n.y - 12}" r="8"/><text class="wm-news-text" x="${n.x + 12}" y="${n.y - 8}" text-anchor="middle">!</text>` : '';
      const band = n.band
        ? `<g class="wm-band" aria-label="Bandits"><circle cx="${n.x - 13}" cy="${n.y - 12}" r="7"/><path d="M${n.x - 17},${n.y - 16} l8,8 M${n.x - 9},${n.y - 16} l-8,8"/></g>`
        : '';
      const name = n.known ? `<text class="wm-name" x="${n.x}" y="${n.y + 24}" text-anchor="middle">${esc(n.title)}</text>` : '';
      return `<g class="${cls}" data-place="${esc(n.id)}">${ring}${iconSvg(n)}${news}${band}${name}</g>`;
    })
    .join('');
  return `<svg class="wm-svg" viewBox="0 0 ${v.w} ${v.h}" role="img" aria-label="Map of the land and the places the party knows" xmlns="http://www.w3.org/2000/svg"><rect class="wm-land" width="${v.w}" height="${v.h}" rx="10"/>${land}${roads}${places}</svg>`;
}

export function openWorldMap(host: Host, session: Session, opts: MapOpts): () => void {
  const v = worldMapView(opts.world, opts.story, session.state);
  const { body, close, win } = openWindow(host, { title: 'Map', id: 'map', wide: true, onClose: opts.onClose });
  win.classList.add('map-win');
  const draw = h('div.wm-draw', { 'data-testid': 'map-drawing' });
  draw.innerHTML = mapSvg(v);
  const known = v.nodes.filter((n) => n.known).sort((a, b) => Number(b.here) - Number(a.here) || a.y - b.y || a.x - b.x);
  // A tap on a known place in the drawing brings its card into view.
  draw.addEventListener('click', (e) => {
    const id = (e.target as Element).closest?.('[data-place]')?.getAttribute('data-place');
    if (id) body.querySelector(`[data-testid="map-place-${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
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
      h(
        'div.wm-actions',
        {},
        n.travel && opts.onTravel ? h('button.primary.wm-travel', { onclick: () => opts.onTravel!(n.id), 'data-testid': `map-travel-${n.id}` }, 'Travel here') : null,
        canRead ? h('button.wm-about', { onclick: () => opts.onCodex!(codexId), 'data-testid': `map-about-${n.id}` }, 'About this place') : null,
      ),
    );
  };
  body.append(
    h(
      'div.wm',
      {},
      draw,
      h(
        'p.wm-key',
        {},
        `${unknown ? '"?" marks a road to a place you have not been yet. ' : ''}"!" means someone there has news. A red mark is a bandit band.${opts.onTravel ? ' "Travel here" takes the party to any place it has been.' : ''}`,
      ),
      h('ul.wm-cards', {}, ...known.map(card)),
    ),
  );
  return close;
}
