/**
 * The Stillwater Font window: pick a hero, rebuild it in the creator, then confirm with the cost and the gold left.
 * The first rebuild of each hero is free; later ones cost 50 gp a level.
 * Styles in src/ui/characters.css.
 */
import { derive, labelOf } from '../rpg/character';
import { COST_PER_LEVEL, previewRespec, priceText, PRICE_RULE, respec, respecCost, SHRINE, toBagLine, type Build } from '../rpg/respec';
import type { Session } from '../rpg/session';
import type { Character } from '../rpg/types';
import { clear, h, openWindow, toast, type Host } from './dom';
import { openCreator } from './creatorView';
import { token } from './partyView';

export interface RespecOpts {
  /** Start with this hero picked. */
  heroId?: string;
  onClose?: () => void;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const COST_TEXT = `${COST_PER_LEVEL} gp a level`;

/** Open the shrine. Returns a close function. */
export function openRespec(host: Host, session: Session, opts: RespecOpts = {}): () => void {
  const { body, close } = openWindow(host, { title: cap(SHRINE.name), id: 'respec', onClose: opts.onClose });
  body.classList.add('ch-body');

  const showList = (): void => {
    clear(body);
    body.append(
      h('p', {}, SHRINE.about),
      h('p', { 'data-testid': 'respec-price-rule' }, h('b', {}, 'Price: '), PRICE_RULE),
      h('p.dim', {}, `${SHRINE.keeper} keeps the font. Name, level, XP and gear stay. Race, class, scores, skills and feats change.`),
      h('p.gold', { 'data-testid': 'respec-gold' }, `Party gold: ${session.gold} gp`),
    );
    const list = h('div.col.list', { 'data-testid': 'respec-list' });
    for (const c of session.state.party.members) {
      const cost = respecCost(c);
      list.append(h('button.ch-member', { 'data-testid': `respec-hero-${c.id}`, disabled: session.gold < cost, onclick: () => rebuild(c) },
        token(c), h('span.ch-member-text', {}, h('b', {}, c.name), h('span.dim', {}, labelOf(c))),
        h(`span.tag${session.gold < cost ? '.bad' : cost === 0 ? '.good' : '.gold'}`, { 'data-testid': `respec-price-${c.id}` }, cost === 0 ? 'Free' : `${cost} gp`)));
    }
    body.append(list);
    if (session.state.party.members.every((c) => session.gold < respecCost(c))) body.append(h('p.bad', {}, `The party does not have enough gold for another rebuild yet. Each costs ${COST_TEXT}.`));
  };

  const rebuild = (c: Character): void => {
    openCreator(host, session, {
      existing: c,
      title: `Rebuild ${c.name}`,
      onDone: (_hero, build) => confirm(c, build),
    });
  };

  const confirm = (c: Character, build: Build): void => {
    clear(body);
    let preview: ReturnType<typeof previewRespec>;
    try {
      preview = previewRespec(c, build);
    } catch (e) {
      body.append(h('p.bad', { role: 'alert' }, (e as Error).message), h('button', { onclick: showList, 'data-testid': 'respec-back' }, 'Back'));
      return;
    }
    const cost = respecCost(c);
    const left = session.gold - cost;
    const after = preview.hero;
    const s = derive(after);
    const parts: Array<HTMLElement | null> = [
      h('h3', {}, `Rebuild ${c.name}?`),
      h('p', { 'data-testid': 'respec-summary' }, `${labelOf(c)} becomes ${labelOf(after)}. HP ${after.hp} / ${s.hpMax}, AC ${s.ac.total}.`),
      h('div.ch-grid', {},
        h('div.ch-stat', {}, h('span.ch-stat-label', {}, 'Cost'), h(`span.ch-stat-value${cost ? '.gold' : '.good'}`, { 'data-testid': 'respec-cost' }, priceText(c))),
        h('div.ch-stat', {}, h('span.ch-stat-label', {}, 'Gold left'), h(`span.ch-stat-value${left < 0 ? '.bad' : ''}`, { 'data-testid': 'respec-left' }, `${left} gp`)),
      ),
      preview.toBag.length ? h('p.ch-note', { 'data-testid': 'respec-to-bag' }, `As a ${labelOf(after).replace(/ \d+$/, '').toLowerCase()}, ${after.name.split(' ')[0]} cannot use some gear. ${toBagLine(preview.toBag)}`) : null,
      cost === 0 ? h('p.dim', {}, `Later rebuilds of ${after.name.split(' ')[0]} cost ${COST_TEXT} (${COST_PER_LEVEL * c.level} gp now).`) : null,
      left < 0 ? h('p.bad', {}, `Not enough gold: the party has ${session.gold} gp.`) : null,
      h('div.row', {},
        h('button.primary', { 'data-testid': 'respec-confirm', disabled: left < 0, onclick: () => {
          try {
            const hero = respec(session, c.id, build);
            toast(host, `${hero.name} wakes as a ${labelOf(hero)}.`);
            showList();
          } catch (e) {
            toast(host, (e as Error).message);
          }
        } }, cost ? `Pay ${cost} gp and rebuild` : 'Rebuild for free'),
        h('button', { 'data-testid': 'respec-cancel', onclick: showList }, 'Cancel'),
      ),
    ];
    body.append(...parts.filter((x): x is HTMLElement => !!x));
  };

  showList();
  const start = opts.heroId ? session.state.party.members.find((m) => m.id === opts.heroId) : undefined;
  if (start && session.gold >= respecCost(start)) rebuild(start);
  return close;
}
