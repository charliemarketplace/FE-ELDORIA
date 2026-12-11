/// <reference types="vite/client" />
/**
 * Camp window: every pair of heroes with its support rank and a progress bar, a Talk button when a camp talk
 * is ready, and the talk itself as dialogue lines (tap or press Next to go on). Seeing the last line marks the
 * talk seen and adds 1 bond (src/rpg/camp.ts). Redraws when the session changes.
 */
import { campPairs, parseCampTalks, RANK_AT, RANK_BONUS, talkLines, seeTalk, type CampPair, type SupportRank, type TalkSet } from '../rpg/camp';
import { lookFigure } from '../rpg/castSprites';
import { portraitUrl } from './portrait';
import type { Session } from '../rpg/session';
import type { Character } from '../rpg/types';
import { clear, h, openWindow, type Host } from './dom';

let loaded: TalkSet[] | null = null;
/** The talks in story/camp/*.yaml, parsed once. */
export function campTalks(): TalkSet[] {
  if (!loaded) loaded = parseCampTalks(import.meta.glob('../../story/camp/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>);
  return loaded;
}

export interface CampOpts {
  /** Talks to use instead of story/camp (tests). */
  talks?: TalkSet[];
  onClose?: () => void;
}

const HEX = /^#[0-9a-fA-F]{3,8}$/;
const SHAPES = ['circle', 'diamond', 'square', 'hex'];

/** A small token: the hero's face, or for an old custom hero their colour and shape with their initial. */
function token(c: Character, name: string): HTMLElement {
  const color = HEX.test(c.look.color) ? c.look.color : '#888888';
  const shape = SHAPES.includes(c.look.shape) ? c.look.shape : 'circle';
  const fig = lookFigure(c.look);
  if (fig) return h('span.camp-token.has-art', { style: `--hero:${color}`, 'aria-hidden': 'true' }, h('img', { src: portraitUrl(fig), alt: '' }));
  return h(`span.camp-token.shape-${shape}`, { style: `--hero:${color}`, 'aria-hidden': 'true' }, name.slice(0, 1));
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The line under the bar: what the pair has, and what comes next. */
function caption(p: CampPair): string {
  if (p.ready) return `A rank ${p.ready} talk is ready.`;
  const now = p.rank ? `Side by side: +${RANK_BONUS[p.rank]} on attacks.` : '';
  if (!p.next) return `${now} Their bond is as strong as it gets.`.trim();
  const more = p.next.at - p.bond;
  return `${now} ${plural(more, 'more shared win')} to reach rank ${p.next.rank}.`.trim();
}

export function openCamp(host: Host, session: Session, opts: CampOpts = {}): () => void {
  const talks = opts.talks ?? campTalks();
  let off: (() => void) | null = null;
  /** The talk being shown, or null for the list. */
  let talk: { key: string; rank: SupportRank } | null = null;
  const { body, close, win } = openWindow(host, {
    title: 'Camp',
    id: 'camp',
    wide: true,
    onClose: () => {
      off?.();
      opts.onClose?.();
    },
  });
  win.classList.add('camp-win');
  body.classList.add('camp');

  const pairRow = (p: CampPair): HTMLElement => {
    const pct = Math.round(p.progress * 100);
    const label = `${p.aName} and ${p.bName}`;
    return h(
      `li.camp-pair${p.ready ? '.is-ready' : ''}`,
      { 'data-testid': `camp-pair-${p.key}` },
      h(
        'div.camp-pair-head',
        {},
        h('span.camp-faces', {}, token(p.a, p.aName), token(p.b, p.bName)),
        h('span.camp-names', {}, label),
        h(`span.camp-rank.rank-${p.rank ?? 'none'}`, { 'data-testid': `camp-rank-${p.key}`, 'aria-label': p.rank ? `Support rank ${p.rank}` : 'No support rank yet' }, p.rank ?? '–'),
      ),
      h(
        'div.camp-bar',
        {
          role: 'progressbar',
          'aria-label': `Bond toward rank A${p.next ? `, next rank ${p.next.rank}` : ''}`,
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          'aria-valuenow': pct,
          'data-testid': `camp-bar-${p.key}`,
        },
        h('span.camp-bar-fill', { style: `width:${pct}%` }),
        // Marks where ranks C and B start on the road to A.
        ...(['C', 'B'] as const).map((r) => h(`span.camp-bar-mark${p.bond >= RANK_AT[r] ? '.is-reached' : ''}`, { style: `left:${Math.round((RANK_AT[r] / RANK_AT.A) * 100)}%`, 'aria-hidden': 'true' })),
      ),
      h('div.camp-pair-foot', {}, h('p.camp-caption', {}, caption(p)), p.ready
        ? h('button.primary.camp-talk', { 'data-testid': `camp-talk-${p.key}`, 'aria-label': `Talk: ${label}, rank ${p.ready}`, onclick: () => startTalk(p.key, p.ready!) }, 'Talk')
        : null),
      p.set ? null : h('p.camp-none.dim', {}, 'No camp talks for these two yet. Fighting side by side still helps.'),
    );
  };

  const drawList = (): void => {
    win.querySelector('.camp-talk-foot')?.remove();
    clear(body);
    const pairs = campPairs(session.state, talks);
    body.append(h('p.camp-intro', { 'data-testid': 'camp-intro' }, 'Heroes who win a battle together grow closer. Talk at camp to grow closer still. Close friends fight better side by side.'));
    if (!pairs.length) {
      body.append(h('p.empty-note', { 'data-testid': 'camp-empty' }, 'Supports need two heroes. Your party has one.'));
      return;
    }
    body.append(h('ul.camp-list', { 'data-testid': 'camp-list' }, ...pairs.map(pairRow)));
  };

  const drawTalk = (key: string, rank: SupportRank): void => {
    win.querySelector('.camp-talk-foot')?.remove();
    clear(body);
    const pair = campPairs(session.state, talks).find((p) => p.key === key);
    const lines = pair ? talkLines(pair, rank) : [];
    if (!pair || !lines.length) {
      talk = null;
      drawList();
      return;
    }
    let shown = 0;
    const log = h('ol.camp-lines', { 'data-testid': 'camp-lines', 'aria-live': 'polite' });
    const next = h('button.primary.camp-next', { 'data-testid': 'camp-next' }, 'Next ▸');
    const leave = h('button.camp-leave', { 'data-testid': 'camp-leave', onclick: () => backToList() }, 'Later');
    const foot = h('div.camp-talk-foot', { 'data-testid': 'camp-talk-foot' }, leave, next);
    const stage = h(
      'section.camp-dialogue',
      { 'data-testid': 'camp-dialogue', 'aria-label': `${pair.aName} and ${pair.bName}, support ${rank}` },
      h('h3.camp-talk-title', {}, h('span.camp-faces', {}, token(pair.a, pair.aName), token(pair.b, pair.bName)), `${pair.aName} and ${pair.bName}`, h('span.camp-rank.rank-' + rank, {}, rank)),
      log,
    );
    const finish = (): void => {
      session.update((s) => seeTalk(s, key, rank));
      const after = campPairs(session.state, talks).find((p) => p.key === key);
      const nowRank = after?.rank ?? rank;
      const more = after?.ready ? ' Another talk is ready.' : '';
      const end = h('li.camp-end', { 'data-testid': 'camp-end' }, `Bond +1. ${pair.aName} and ${pair.bName} are at support ${nowRank}.${more}`);
      log.append(end);
      leave.remove();
      next.replaceWith(h('button.primary.camp-back', { 'data-testid': 'camp-back', onclick: () => backToList() }, 'Back to camp'));
      (foot.querySelector('.camp-back') as HTMLElement | null)?.focus({ preventScroll: true });
      end.scrollIntoView?.({ block: 'nearest' });
    };
    const advance = (): void => {
      if (shown >= lines.length) return;
      const l = lines[shown];
      const hero = l.side === 'a' ? pair.a : pair.b;
      log.querySelector('.is-new')?.classList.remove('is-new');
      log.append(
        h(`li.camp-line.side-${l.side}.is-new`, { 'data-testid': `camp-line-${shown}` }, h('span.camp-speaker', {}, token(hero, l.name), h('b', {}, l.name)), h('p', {}, l.text)),
      );
      shown += 1;
      log.lastElementChild?.scrollIntoView?.({ block: 'nearest' });
      if (shown >= lines.length) finish();
    };
    next.addEventListener('click', advance);
    // Tap anywhere on the talk to go on, like a dialogue box.
    stage.addEventListener('click', advance);
    body.append(stage);
    // The Next bar sits under the scrolling lines, so it never covers them.
    body.after(foot);
    advance();
    next.focus();
  };

  const startTalk = (key: string, rank: SupportRank): void => {
    talk = { key, rank };
    drawTalk(key, rank);
  };
  const backToList = (): void => {
    talk = null;
    drawList();
  };

  off = session.on(() => {
    if (!talk) drawList();
  });
  drawList();
  return close;
}
