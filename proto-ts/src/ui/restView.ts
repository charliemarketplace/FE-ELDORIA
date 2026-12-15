/**
 * The rest window: opened at a campfire or at the Lantern Inn. It shows each hero's hit points, each caster's spell
 * uses left, and the ways to rest that this place offers, with what each costs (src/rpg/rest.ts). After a rest it
 * shows the roll and what each hero got back. "Break camp" (data-testid camp-ok) closes it.
 */
import {
  campBlocked,
  campHealer,
  campRest,
  CAMP_HEAL_DC,
  coinRest,
  innCost,
  innRest,
  partyHp,
  partyHurt,
  partyNeedsRest,
  partySpells,
  restCoins,
  spellCountText,
  type RestResult,
} from '../rpg/rest';
import { scribeChoices, scribeScroll } from '../rpg/feats';
import type { Session } from '../rpg/session';
import { h, openWindow, type Host } from './dom';
import { hpBar } from './partyView';
import './rest.css';

export type RestPlace = 'camp' | 'inn';

const first = (n: string): string => n.split(' ')[0];

export function openRest(host: Host, session: Session, place: RestPlace, onClose?: () => void): () => void {
  const { body, close } = openWindow(host, { title: place === 'inn' ? 'The Lantern Inn' : 'Campfire', id: 'rest', onClose });
  body.classList.add('rest');

  const render = (result?: RestResult): void => {
    body.replaceChildren();
    const party = session.state.party;
    const hurt = partyHurt(party);
    // A rest also prepares spells again, so it is worth taking when only spells are spent.
    const needed = partyNeedsRest(party);
    const casters = partySpells(party);
    body.append(
      h('p.rest-intro', {}, place === 'inn'
        ? 'Soft beds, a hot meal, and the temple healer looks in on every room.'
        : 'A ring of stones and dry wood. Wounds and spent spells stay until the party rests.'),
      h('ul.rest-party', { 'data-testid': 'rest-party' },
        ...partyHp(party).map((x) => h('li', {}, h('b', {}, first(x.name)), hpBar(x.hp, x.max)))),
    );
    if (casters.length) {
      body.append(h('ul.rest-spells', { 'data-testid': 'rest-spells' },
        ...casters.map((x) => h('li', {}, h('b', {}, first(x.name)), h('span', {}, spellCountText(x.spells))))));
    }
    if (result) {
      body.append(h('div.rest-result', { 'data-testid': 'rest-result' }, ...result.lines.map((l) => h('p', {}, l))));
      body.append(h('button.primary', { onclick: () => close(), 'data-testid': 'camp-ok' }, place === 'inn' ? 'Leave the inn' : 'Break camp'));
      return;
    }
    if (!needed) body.append(h('p.rest-full', { 'data-testid': 'rest-full' }, 'Everyone is at full hit points and every spell is ready. There is nothing to rest for.'));
    else if (!hurt) body.append(h('p.rest-full', { 'data-testid': 'rest-full' }, 'Everyone is at full hit points. A rest prepares the spent spells again.'));

    const options = h('div.rest-options');
    const run = (fn: () => RestResult): void => {
      const box: { r?: RestResult } = {};
      try {
        session.update(() => {
          box.r = fn();
        });
      } catch (e) {
        options.append(h('p.rest-error', { role: 'alert' }, (e as Error).message));
        return;
      }
      if (!box.r) return;
      for (const l of box.r.lines) session.logLine(l);
      render(box.r);
    };

    if (place === 'camp') {
      const blocked = campBlocked(session.state);
      const healer = campHealer(party);
      const sign = healer.mod >= 0 ? `+${healer.mod}` : `${healer.mod}`;
      options.append(
        h('section.rest-option', {},
          h('h3', {}, 'Make camp', h('span.rest-cost', {}, 'Free')),
          h('p', {}, `${first(healer.name)} rolls a Heal check (${sign}) against DC ${CAMP_HEAL_DC}. Success: everyone back to full. Miss: each hero gets back half of what they lost. Spells are prepared again either way. You can camp once between fights.`),
          blocked ? h('p.rest-why', {}, blocked) : null,
          h('button.primary', {
            'data-testid': 'rest-camp',
            disabled: !!blocked || !needed,
            onclick: () => run(() => campRest(session.state, () => session.d20())),
          }, 'Make camp')),
      );
    } else {
      const cost = innCost(party);
      const gold = session.gold;
      options.append(
        h('section.rest-option', {},
          h('h3', {}, 'Stay the night', h('span.rest-cost', {}, `${cost} gp`)),
          h('p', {}, `Full hit points and spells for every hero, no roll. 10 gp a hero. The party has ${gold} gp.`),
          gold < cost ? h('p.rest-why', {}, 'Not enough gold. Campfires are free.') : null,
          h('button.primary', {
            'data-testid': 'rest-inn',
            disabled: gold < cost || !needed,
            onclick: () => run(() => innRest(session.state)),
          }, `Pay ${cost} gp`)),
      );
    }
    const coins = restCoins(session.state);
    if (coins > 0) {
      options.append(
        h('section.rest-option', {},
          h('h3', {}, 'Spend a rest coin', h('span.rest-cost', {}, `${coins} left`)),
          h('p', {}, 'Full hit points and spells for every hero, no roll. A rare coin: keep it for a hard fight.'),
          h('button', { 'data-testid': 'rest-coin', disabled: !needed, onclick: () => run(() => coinRest(session.state)) }, 'Spend a coin')),
      );
    }
    // Scribe Scroll (D-309): a hero with the feat writes scrolls of the battle spells they cast. It does not rest the party.
    const scribes = scribeChoices(session.state);
    if (scribes.length) {
      const sec = h('section.rest-option', { 'data-testid': 'rest-scribe' },
        h('h3', {}, 'Scribe a scroll', h('span.rest-cost', {}, `${session.gold} gp`)),
        h('p', {}, 'Scribe Scroll: write a scroll of a spell you cast. It costs half the scroll\'s price in gold and a little XP. The scroll goes in the bag.'));
      for (const x of scribes) {
        sec.append(h('div.row', {},
          h('button', {
            'data-testid': `rest-scribe-${x.heroId}-${x.spell}`,
            disabled: !!x.problem,
            onclick: () => {
              const box: { lines?: string[] } = {};
              try {
                session.update((st) => {
                  box.lines = scribeScroll(st, x.heroId, x.spell);
                });
              } catch (e) {
                sec.append(h('p.rest-error', { role: 'alert' }, (e as Error).message));
                return;
              }
              for (const l of box.lines ?? []) session.logLine(l);
              render();
              body.querySelector('[data-testid="rest-scribe"]')?.append(h('p', { 'data-testid': 'rest-scribe-done' }, (box.lines ?? []).join(' ')));
            },
          }, `${first(x.hero)}: ${x.item} (${x.gold} gp, ${x.xp} XP)`),
          x.problem ? h('span.rest-why', {}, x.problem) : null));
      }
      options.append(sec);
    }
    const potions = party.bag.potionCureLight ?? 0;
    if (potions > 0) options.append(h('p.rest-note', {}, `You also carry ${potions} healing potion${potions > 1 ? 's' : ''}. Drink one from Party in the menu.`));
    body.append(options, h('button', { onclick: () => close(), 'data-testid': 'rest-leave' }, 'Not now'));
  };

  render();
  return close;
}
