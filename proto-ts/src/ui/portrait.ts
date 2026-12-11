import type { Look } from '../rpg/types';
import { lookFigure } from '../rpg/castSprites';
import { spriteSvg } from '../rpg/sprites';
import { h } from './dom';

const sheetFiles = (): string[] => (typeof __SPRITE_FILES__ === 'undefined' ? [] : __SPRITE_FILES__);

/** A figure's face for HTML: public/sprites/<id>-portrait.png when this build has it, else the pixel figure's head. */
export function portraitUrl(id: string): string {
  if (sheetFiles().includes(`${id}-portrait.png`)) return `sprites/${id}-portrait.png`;
  return spriteSvg(id, true);
}

const initials = (name: string): string =>
  name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

/** The speaker's face in a dialogue or cutscene: their figure when they have one, else the old coloured shape with initials. */
export function face(look: Look | undefined, name: string): HTMLElement {
  const fig = lookFigure(look);
  const url = fig ? portraitUrl(fig) : '';
  if (url) return h('span.dlg-face.has-art', { style: `--npc:${look?.color ?? '#888'}`, 'aria-hidden': 'true' }, h('img', { src: url, alt: '' }));
  return h(`span.dlg-face.shape-${look?.shape ?? 'circle'}`, { style: `--npc:${look?.color ?? '#888'}`, 'aria-hidden': 'true' }, initials(name));
}
