/**
 * The minimap on the field (D-352): a small plan of the current map in the top-left corner, with the exits, the
 * party, people with news and chests. A small button above it shows or hides it; the choice is kept on this device.
 * The model is src/world/minimap.ts. It shows only while the field is on (minimap.css hides it in other modes).
 */
import type { Session } from '../rpg/session';
import type { Story } from '../story/types';
import { minimapModel, minimapScale, type MinimapMarkKind } from '../world/minimap';
import type { Terrain, World } from '../world/types';
import { h, type Host } from './dom';

const KEY = 'eldoria.minimap';

export const TERRAIN_COLOR: Record<Terrain, string> = {
  grass: '#86ad5f',
  road: '#d2ad74',
  floor: '#c2bba9',
  wall: '#4d4b55',
  water: '#4f86b8',
  tree: '#3e6b34',
  building: '#8a6a4a',
  door: '#e2c07a',
  bridge: '#a47c4c',
  shrub: '#63904a',
};

const MARK_COLOR: Record<MinimapMarkKind, string> = {
  exit: '#ffe27a',
  news: '#f4d35e',
  chest: '#e0a72e',
  chestOpen: '#8f8a80',
  camp: '#ff8a3d',
  shop: '#7ad1ff',
  rest: '#c9a0ff',
  shrine: '#ffffff',
  foe: '#e5533d',
  party: '#ffffff',
};

function readOpen(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

function storeOpen(open: boolean): void {
  try {
    localStorage.setItem(KEY, open ? 'on' : 'off');
  } catch {
    // Private mode: the choice lasts until the game closes.
  }
}

export interface Minimap {
  /** Draw again from the save (after a step, a map change or a story change). */
  update(): void;
  destroy(): void;
}

export function mountMinimap(host: Host, getSession: () => Session | null, world: World, story: Story): Minimap {
  let open = readOpen();
  const canvas = h('canvas.minimap-canvas', { 'data-testid': 'field-minimap', 'aria-label': 'Minimap' }) as HTMLCanvasElement;
  const toggle = h('button.minimap-toggle', { 'data-testid': 'field-minimap-toggle', 'aria-pressed': String(open), title: 'Show or hide the minimap' }, open ? 'Hide minimap' : 'Show minimap');
  const box = h('div.minimap', { 'data-open': String(open) }, toggle, canvas);
  let last = '';
  const draw = (): void => {
    const s = getSession();
    const m = s ? minimapModel(world, story, s.state) : null;
    if (!open || !m) return;
    const k = minimapScale(m.w, m.h);
    const sig = `${m.map}|${k}|${m.marks.map((x) => `${x.kind}${x.x},${x.y}`).join(';')}`;
    if (sig === last) return;
    last = sig;
    canvas.width = m.w * k;
    canvas.height = m.h * k;
    canvas.dataset.map = m.map;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return;
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        const t = m.cells[y * m.w + x];
        ctx.fillStyle = t ? TERRAIN_COLOR[t] : '#222';
        ctx.fillRect(x * k, y * k, k, k);
      }
    }
    for (const mk of m.marks) {
      const cx = mk.x * k + k / 2;
      const cy = mk.y * k + k / 2;
      ctx.fillStyle = MARK_COLOR[mk.kind];
      ctx.strokeStyle = '#1d1f2b';
      ctx.lineWidth = 1;
      if (mk.kind === 'exit') {
        ctx.strokeStyle = MARK_COLOR.exit;
        ctx.lineWidth = Math.max(1, k / 3);
        ctx.strokeRect(mk.x * k + 0.5, mk.y * k + 0.5, k - 1, k - 1);
      } else if (mk.kind === 'party') {
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(2.5, k * 0.7), 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        const r = Math.max(2, k * 0.55);
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);
      }
    }
  };
  toggle.addEventListener('click', () => {
    open = !open;
    storeOpen(open);
    box.dataset.open = String(open);
    toggle.setAttribute('aria-pressed', String(open));
    toggle.textContent = open ? 'Hide minimap' : 'Show minimap';
    last = '';
    draw();
  });
  host.root.append(box);
  draw();
  return {
    update: draw,
    destroy: () => box.remove(),
  };
}
