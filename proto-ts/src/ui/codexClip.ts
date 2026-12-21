/**
 * The fight clip player on an Encyclopedia page: a small looping map that replays a clip from
 * src/data/codex/clips.ts beat by beat, with labels on the map and a caption under it.
 * The beats come from the real rules engine (src/rpg/codexClips.ts). Styles in src/ui/codex.css.
 * Light, crisp pixel look: 16-unit squares in an SVG, so it stays sharp at any size.
 */
import type { TerrainId } from '../rules/terrain';
import type { Pos } from '../rules/grid';
import { Beat, ClipSpec, FrameView, Mark, playClip, Tag, UnitView } from '../rpg/codexClips';
import { spriteSvg } from '../rpg/sprites';
import { h } from './dom';

const T = 16;
const NS = 'http://www.w3.org/2000/svg';

const svg = (tag: string, attrs: Record<string, string | number> = {}, text?: string): SVGElement => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text !== undefined) el.textContent = text;
  return el;
};

/** One square of terrain as SVG markup (pixel art from rectangles). */
function tile(id: TerrainId, x: number, y: number): string {
  const r = (rx: number, ry: number, w: number, hh: number, fill: string): string =>
    `<rect x="${x * T + rx}" y="${y * T + ry}" width="${w}" height="${hh}" fill="${fill}"/>`;
  const grass = (): string => r(0, 0, T, T, (x + y) % 2 ? '#a3d968' : '#9ad25e') + r(3, 4, 1, 2, '#74b04a') + r(11, 10, 1, 2, '#74b04a') + r(7, 13, 1, 1, '#74b04a');
  const floor = (): string => r(0, 0, T, T, '#d8b27a') + r(0, 5, T, 1, '#b88e58') + r(0, 11, T, 1, '#b88e58');
  switch (id) {
    case 'grass': return grass();
    case 'road': return r(0, 0, T, T, '#e2cc94') + r(4, 3, 2, 1, '#c8ae72') + r(10, 9, 2, 1, '#c8ae72') + r(6, 13, 1, 1, '#c8ae72');
    case 'bridge': return r(0, 0, T, T, '#c9955a') + [3, 7, 11, 15].map((py) => r(0, py, T, 1, '#8f6232')).join('');
    case 'charredBridge': return r(0, 0, T, T, '#6a4a32') + [3, 7, 11, 15].map((py) => r(0, py, T, 1, '#3e2a1c')).join('');
    case 'forest': return grass() + r(1, 6, 7, 7, '#3f8f3a') + r(7, 2, 7, 8, '#3f8f3a') + r(2, 7, 2, 2, '#62b24c') + r(8, 3, 2, 2, '#62b24c')
      + r(1, 12, 7, 1, '#24592a') + r(7, 9, 7, 1, '#24592a') + r(9, 10, 6, 4, '#3f8f3a') + r(9, 13, 6, 1, '#24592a');
    case 'ash': return r(0, 0, T, T, '#8c8a7a') + r(3, 5, 2, 1, '#6e6c60') + r(10, 11, 2, 1, '#6e6c60') + r(12, 3, 1, 1, '#6e6c60');
    case 'rubble': return r(0, 0, T, T, '#c4b48e') + r(2, 3, 5, 4, '#8a8a96') + r(2, 6, 5, 1, '#5e5e6a') + r(9, 8, 5, 5, '#9a9aa6') + r(9, 12, 5, 1, '#5e5e6a') + r(5, 11, 3, 2, '#8a8a96');
    case 'hill': return r(0, 0, T, T, '#c2d878') + r(2, 5, 12, 1, '#94ae52') + r(4, 10, 9, 1, '#94ae52') + r(6, 14, 4, 1, '#94ae52');
    case 'grave': return grass() + r(3, 8, 10, 6, '#8a6a44') + r(3, 8, 10, 1, '#a8845a') + r(6, 2, 4, 6, '#c8c8d0') + r(6, 7, 4, 1, '#8a8a96');
    case 'water': return r(0, 0, T, T, '#4f9be0') + r(2, 4, 5, 1, '#8ccaff') + r(9, 10, 5, 1, '#8ccaff');
    case 'wall': return r(0, 0, T, T, '#a8a8b8') + [4, 9, 14].map((py) => r(0, py, T, 1, '#6c6c7e')).join('')
      + r(6, 0, 1, 4, '#6c6c7e') + r(11, 5, 1, 4, '#6c6c7e') + r(3, 10, 1, 4, '#6c6c7e');
    case 'woodwall': return r(0, 0, T, T, '#b07a3e') + [0, 4, 8, 12].map((px) => r(px, 0, 1, T, '#6e4420')).join('') + r(0, 0, T, 1, '#e0a860');
    case 'doorClosed': return r(0, 0, T, T, '#6c6c7e') + r(2, 1, 12, 15, '#9a6330') + r(5, 1, 1, 15, '#6e4420') + r(10, 1, 1, 15, '#6e4420') + r(11, 8, 2, 2, '#f2d35e');
    case 'doorOpen': return floor() + r(0, 0, 3, T, '#9a6330') + r(2, 0, 1, T, '#6e4420');
    case 'doorway': return floor() + r(1, 2, 2, 3, '#9a6330') + r(12, 10, 3, 2, '#9a6330');
    default: return grass();
  }
}

const FIELD_ART = {
  grease: (x: number, y: number): string =>
    `<rect x="${x * T + 1}" y="${y * T + 1}" width="14" height="14" rx="3" fill="#e2c84a" opacity=".6"/><rect x="${x * T + 4}" y="${y * T + 4}" width="4" height="2" fill="#fff6c8" opacity=".9"/>`,
  plants: (x: number, y: number): string =>
    `<path d="M${x * T + 3} ${y * T + 15}q2 -8 -1 -12M${x * T + 8} ${y * T + 15}q-2 -9 2 -13M${x * T + 13} ${y * T + 15}q1 -7 -2 -11" stroke="#5fae4a" stroke-width="1.4" fill="none" opacity=".9"/>`,
  fire: (x: number, y: number): string => {
    const r = (rx: number, ry: number, w: number, hh: number, fill: string): string => `<rect x="${x * T + rx}" y="${y * T + ry}" width="${w}" height="${hh}" fill="${fill}"/>`;
    return r(2, 8, 12, 7, '#e8402a') + r(4, 4, 8, 9, '#ff8a1e') + r(6, 2, 4, 9, '#ffd23a') + r(7, 1, 2, 3, '#fff2a0');
  },
};

const TONE: Record<Tag['tone'], string> = { hit: '#c0282d', miss: '#56606e', warn: '#b45200', good: '#23802a', info: '#2452a8' };

const reducedMotion = (): boolean =>
  document.body.classList.contains('reduced-motion') || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

/** A clip on an Encyclopedia page. Starts playing at once and loops; the buttons pause and step. */
export function clipPlayer(spec: ClipSpec, title: string): HTMLElement {
  const { beats } = playClip(spec);
  const w = spec.rows[0].length;
  const hgt = spec.rows.length;

  const root = svg('svg', { viewBox: `0 0 ${w * T} ${hgt * T}`, class: 'clip-map', role: 'img', 'aria-label': `Fight example: ${title}`, 'shape-rendering': 'crispEdges' });
  const gTerrain = svg('g');
  const gFields = svg('g');
  const gMarks = svg('g', { 'shape-rendering': 'auto' });
  const gUnits = svg('g');
  const shot = svg('circle', { r: 2.2, fill: '#fff4b0', stroke: '#2b2b40', 'stroke-width': 0.8, visibility: 'hidden', 'shape-rendering': 'auto' });
  const gTags = svg('g', { 'shape-rendering': 'auto' });
  root.append(gTerrain, gFields, gMarks, gUnits, shot, gTags);

  const caption = h('p.clip-caption', { 'data-testid': 'codex-clip-caption' });
  const count = h('span.clip-count', { 'aria-hidden': 'true' });
  const playBtn = h('button.clip-btn', { 'data-testid': 'codex-clip-play', 'aria-label': 'Pause' }, '❚❚');
  const prevBtn = h('button.clip-btn', { 'aria-label': 'Previous step' }, '‹');
  const nextBtn = h('button.clip-btn', { 'data-testid': 'codex-clip-next', 'aria-label': 'Next step' }, '›');
  const steps = h('details.clip-steps', {},
    h('summary', {}, 'All steps'),
    h('ol', {}, ...beats.filter((b) => b.kind !== 'step').map((b) => h('li', {}, b.text))));
  const stage = h('div.clip-stage', { 'data-testid': 'codex-clip-stage' });
  stage.append(root);
  const fig = h('figure.clip', { 'data-testid': 'codex-clip', 'data-clip': spec.id, style: `--clip-aspect: ${w / hgt}` },
    h('div.clip-head', {}, h('span.clip-label', {}, 'In a fight'), count),
    stage, caption,
    h('div.clip-bar', {}, prevBtn, playBtn, nextBtn, steps));

  // ---------------------------------------------------------------- drawing
  let cellsDrawn = '';
  let fieldsDrawn = '';
  const drawTerrain = (f: FrameView): void => {
    const cells = f.cells.join(',');
    if (cells !== cellsDrawn) {
      cellsDrawn = cells;
      gTerrain.innerHTML = f.cells.map((id, i) => tile(id, i % w, Math.floor(i / w))).join('');
    }
    const fields = JSON.stringify(f.fields);
    if (fields !== fieldsDrawn) {
      fieldsDrawn = fields;
      gFields.innerHTML = f.fields.map((fl) => (fl.grease ? FIELD_ART.grease(fl.at.x, fl.at.y) : '') + (fl.plants ? FIELD_ART.plants(fl.at.x, fl.at.y) : '')
        + (fl.fire ? FIELD_ART.fire(fl.at.x, fl.at.y) : '')).join('');
    }
  };

  const center = (p: Pos): [number, number] => [p.x * T + T / 2, p.y * T + T / 2];

  type Box = { x: number; y: number; w: number; h: number };
  const hits = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let markBoxes: Box[] = [];
  /**
   * A text label in a light box, at the first of the spots `at` (centre points) where it does not cover a label
   * already in `placed`. Each spot is also tried shifted left and right, so labels never sit on top of each other.
   */
  const pill = (g: SVGElement, at: [number, number][], text: string, color: string, size: number, placed: Box[]): void => {
    const tw = text.length * size * 0.56 + 4;
    const hh = size + 3.2;
    const box = ([cx, cy]: [number, number]): Box => ({
      x: Math.max(0.5, Math.min(w * T - tw - 0.5, cx - tw / 2)),
      y: Math.max(0.5, Math.min(hgt * T - hh - 0.5, cy - hh / 2)),
      w: tw, h: hh,
    });
    const spots = at.flatMap(([cx, cy]) => [[cx, cy], [cx - tw / 2 - 5, cy], [cx + tw / 2 + 5, cy]] as [number, number][]);
    const b = spots.map(box).find((c) => !placed.some((p) => hits(p, c))) ?? box(at[0]);
    placed.push(b);
    g.append(
      svg('rect', { x: b.x, y: b.y, width: tw, height: hh, rx: 2, fill: '#fffbe8', stroke: '#2b2b40', 'stroke-width': 0.6 }),
      svg('text', { x: b.x + tw / 2, y: b.y + hh / 2 + size * 0.36, 'font-size': size, 'text-anchor': 'middle', fill: color, class: 'clip-text' }, text),
    );
  };

  const drawMarks = (marks: Mark[]): void => {
    gMarks.replaceChildren();
    markBoxes = [];
    for (const m of marks) {
      for (const p of m.squares ?? []) {
        const x = p.x * T, y = p.y * T;
        if (m.kind === 'threat') gMarks.append(svg('rect', { x: x + 0.8, y: y + 0.8, width: T - 1.6, height: T - 1.6, fill: '#e8323c', 'fill-opacity': 0.16, stroke: '#d4202a', 'stroke-width': 1.2 }));
        else if (m.kind === 'good') gMarks.append(svg('rect', { x: x + 0.8, y: y + 0.8, width: T - 1.6, height: T - 1.6, fill: '#3ac24a', 'fill-opacity': 0.25, stroke: '#23802a', 'stroke-width': 0.8 }));
        else if (m.kind === 'area') gMarks.append(svg('rect', { x: x + 0.6, y: y + 0.6, width: T - 1.2, height: T - 1.2, fill: '#8a5ad8', 'fill-opacity': 0.2, stroke: '#6a3ab8', 'stroke-width': 0.8, 'stroke-dasharray': '2 1' }));
        else if (m.kind === 'path') gMarks.append(svg('rect', { x: x + 5, y: y + 5, width: 6, height: 6, rx: 3, fill: '#2452a8', 'fill-opacity': 0.6 }));
        else if (m.kind === 'num' && m.label) pill(gMarks, [[x + T / 2, y + T - 4]], m.label, '#2452a8', 5.5, markBoxes);
      }
      if (m.kind === 'line' && m.from && m.to) {
        const [x1, y1] = center(m.from);
        const [x2, y2] = center(m.to);
        gMarks.append(svg('line', { x1, y1, x2, y2, stroke: '#2b2b40', 'stroke-width': 1, 'stroke-dasharray': '2.5 1.5' }));
        if (m.label) pill(gMarks, [[(x1 + x2) / 2, (y1 + y2) / 2 + T / 2 + 5], [(x1 + x2) / 2, (y1 + y2) / 2 - T / 2 - 3]], m.label, '#2b2b40', 5.5, markBoxes);
      }
    }
  };

  const unitEls = new Map<string, { g: SVGElement; img: SVGElement; bar: SVGElement; zz: SVGElement; held: SVGElement }>();
  const ensureUnit = (u: UnitView): void => {
    if (unitEls.has(u.id)) return;
    const g = svg('g', { class: `clip-unit ${u.side}`, 'data-unit': u.id });
    const img = svg('image', { href: spriteSvg(u.figure), x: 0, y: -1, width: T, height: T });
    const bar = svg('rect', { x: 2, y: 15, width: 12, height: 1.6, fill: '#3ac24a' });
    const zz = svg('text', { x: 12, y: 3.5, 'font-size': 4.5, fill: '#2452a8', class: 'clip-text', visibility: 'hidden' }, 'zz');
    const held = svg('path', { d: 'M1 1l14 14M15 1L1 15M8 0v16', stroke: '#fff', 'stroke-width': 0.6, visibility: 'hidden' });
    g.append(
      svg('ellipse', { cx: 8, cy: 14, rx: 6, ry: 2, fill: u.side === 'haterades' ? '#2f6fd6' : '#d6302f', 'fill-opacity': 0.5 }),
      img,
      svg('rect', { x: 2, y: 15, width: 12, height: 1.6, fill: '#2b2b40' }),
      bar, zz, held,
    );
    gUnits.append(g);
    unitEls.set(u.id, { g, img, bar, zz, held });
  };

  const drawUnits = (f: FrameView, pos: (u: UnitView) => [number, number]): void => {
    for (const u of f.units) {
      ensureUnit(u);
      const el = unitEls.get(u.id)!;
      const [x, y] = pos(u);
      el.g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
      el.g.setAttribute('opacity', u.down ? '0.25' : '1');
      el.img.setAttribute('transform', u.prone ? 'rotate(90 8 9)' : '');
      const frac = u.maxHp ? Math.max(0, u.hp / u.maxHp) : 0;
      el.bar.setAttribute('width', (12 * frac).toFixed(2));
      el.bar.setAttribute('fill', frac > 0.5 ? '#3ac24a' : frac > 0.25 ? '#e8a23a' : '#e8323c');
      el.zz.setAttribute('visibility', u.paralyzed && !u.down ? 'visible' : 'hidden');
      el.held.setAttribute('visibility', u.stuck && !u.down ? 'visible' : 'hidden');
    }
  };

  const drawTags = (tags: Tag[], units: UnitView[]): void => {
    gTags.replaceChildren();
    const placed = [...markBoxes];
    const taken = new Set(units.filter((u) => !u.down).map((u) => `${u.pos.x},${u.pos.y}`));
    for (const t of tags) {
      const [cx, cy] = center(t.at);
      // Above the square. Below it on the top row, or when a unit stands above and the square below is free,
      // so a label does not cover the neighbour.
      const below = t.at.y + 1 < hgt && !taken.has(`${t.at.x},${t.at.y + 1}`);
      const down = t.at.y === 0 || (taken.has(`${t.at.x},${t.at.y - 1}`) && below);
      const up = cy - T / 2 - 3, low = cy + T / 2 + 5, gap = 10;
      const spots: [number, number][] = (down ? [low, up, low + gap, up - gap] : [up, low, up - gap, low + gap]).map((y) => [cx, y]);
      pill(gTags, spots, t.text, TONE[t.tone], 6, placed);
    }
  };

  // ---------------------------------------------------------------- playback
  let i = 0;
  let started = performance.now();
  let paused = false;
  let shown = -1;
  let raf = 0;

  const showBeat = (b: Beat): void => {
    drawTerrain(b.frame);
    drawMarks(b.marks);
    caption.textContent = b.text;
    count.textContent = `${beats.filter((x, j) => j <= i && x.kind !== 'step').length || 1}/${beats.filter((x) => x.kind !== 'step').length}`;
  };

  const tick = (now: number): void => {
    if (!fig.isConnected) {
      raf = 0;
      return;
    }
    const still = reducedMotion();
    const b = beats[i];
    const ms = b.ms * (still ? 1.3 : 1);
    if (!paused && now - started >= ms) {
      i = (i + 1) % beats.length;
      started = now;
    }
    const beat = beats[i];
    if (shown !== i) {
      shown = i;
      showBeat(beat);
    }
    const p = paused || still ? 1 : Math.min(1, (now - started) / (beat.ms || 1));
    const impact = beat.shot || beat.kind === 'attack' ? 0.4 : 0;
    const prev = i > 0 ? beats[i - 1].frame : beat.frame;
    const frame = p >= impact ? beat.frame : { ...beat.frame, units: beat.frame.units.map((u) => ({ ...u, ...pick(prev, u.id) })) };
    drawUnits(frame, (u) => {
      let x = u.pos.x * T, y = u.pos.y * T;
      if (beat.actor === u.id && beat.from && beat.to) {
        if (beat.kind === 'step') {
          const q = Math.min(1, p / 0.8);
          x = (beat.from.x + (beat.to.x - beat.from.x) * q) * T;
          y = (beat.from.y + (beat.to.y - beat.from.y) * q) * T;
        } else if (beat.kind === 'attack' && !beat.shot) {
          const lunge = Math.sin(Math.PI * Math.min(1, p / impact)) * 0.35;
          x += (beat.to.x - beat.from.x) * lunge * T;
          y += (beat.to.y - beat.from.y) * lunge * T;
        }
      }
      return [x, y];
    });
    if (beat.shot && p > 0.05 && p < impact) {
      const q = (p - 0.05) / (impact - 0.05);
      const [x1, y1] = center(beat.shot.from);
      const [x2, y2] = center(beat.shot.to);
      shot.setAttribute('cx', (x1 + (x2 - x1) * q).toFixed(2));
      shot.setAttribute('cy', (y1 + (y2 - y1) * q - Math.sin(Math.PI * q) * 6).toFixed(2));
      shot.setAttribute('visibility', 'visible');
    } else shot.setAttribute('visibility', 'hidden');
    drawTags(p >= impact ? beat.tags : [], frame.units);
    raf = requestAnimationFrame(tick);
  };

  const setPaused = (v: boolean): void => {
    paused = v;
    playBtn.textContent = v ? '▶' : '❚❚';
    playBtn.setAttribute('aria-label', v ? 'Play' : 'Pause');
    fig.classList.toggle('paused', v);
    if (!v) started = performance.now();
    if (!raf && fig.isConnected) raf = requestAnimationFrame(tick);
  };
  /** Step to the next or previous beat that is not a single square of walking. */
  const jump = (dir: 1 | -1): void => {
    let j = i;
    do j = (j + dir + beats.length) % beats.length; while (beats[j].kind === 'step' && j !== i);
    i = j;
    shown = -1;
    setPaused(true);
  };
  playBtn.addEventListener('click', () => setPaused(!paused));
  nextBtn.addEventListener('click', () => jump(1));
  prevBtn.addEventListener('click', () => jump(-1));
  stage.addEventListener('click', () => setPaused(!paused));

  // Start when the clip is on the page.
  requestAnimationFrame(() => {
    started = performance.now();
    if (fig.isConnected) raf = requestAnimationFrame(tick);
  });
  return fig;
}

/** The hit points and conditions of one unit in an earlier frame (before a blow lands). */
function pick(f: FrameView, id: string): Partial<UnitView> {
  const u = f.units.find((x) => x.id === id);
  return u ? { hp: u.hp, down: u.down, prone: u.prone, stuck: u.stuck, paralyzed: u.paralyzed } : {};
}
