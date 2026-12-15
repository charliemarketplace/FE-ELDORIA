/**
 * The Tutorial Arena's break window (src/rpg/tutorialArena.ts): shown before wave 1 and after each wave beaten.
 * It shows the result of the last wave, each hero's hit points and the next wave's creatures, with buttons to fight it,
 * open Party (potions, gear, level up), buy from the two arena merchants, read the battle log, or leave the arena.
 * The window has no close button: Leave is the only way out, so the run always ends through main.ts.
 * Styles: the rest window's (src/ui/rest.css), which this window looks like.
 */
import { partyHp } from '../rpg/rest';
import type { Session } from '../rpg/session';
import type { Shop } from '../rpg/shop';
import { ARENA_MERCHANTS, ARENA_TITLE, ARENA_XP_PER_WAVE, waveLine, type ArenaAftermath, type ArenaRun } from '../rpg/tutorialArena';
import { h, openWindow, type Host } from './dom';
import { hpBar } from './partyView';
import './rest.css';

export interface ArenaBreakOpts {
  run: ArenaRun;
  /** The wave just beaten, or null before wave 1. */
  result: ArenaAftermath | null;
  onFight(): void;
  onParty(): void;
  onShop(shop: Shop): void;
  onLog(): void;
  onLeave(): void;
}

const first = (n: string): string => n.split(' ')[0];

export function openArenaBreak(host: Host, session: Session, opts: ArenaBreakOpts): () => void {
  let off = (): void => {};
  const { run, result } = opts;
  const { body, close } = openWindow(host, {
    title: result ? `${ARENA_TITLE}: wave ${run.wave - 1} beaten` : ARENA_TITLE,
    id: 'arena',
    modal: true,
    onClose: () => off(),
  });
  body.classList.add('rest');

  const head = h('div.col');
  if (result) {
    head.append(h('div.rest-result', { 'data-testid': 'arena-result' }, h('p.good', {}, result.headline), ...result.lines.map((l) => h('p', {}, l))));
  } else {
    head.append(
      h('p.rest-intro', { 'data-testid': 'arena-intro' },
        `An empty ring of sand to practice in. Fight waves of creatures and try your weapons, spells and items. Each wave you beat gives every hero ${ARENA_XP_PER_WAVE} XP.`),
      h('p.rest-intro', {}, 'Between waves you can drink potions, change gear and buy from the arena merchants. Hit points carry over from wave to wave. You can leave after any wave.'),
    );
  }
  const party = h('ul.rest-party', { 'data-testid': 'arena-hp' });
  const gold = h('p.rest-note', { 'data-testid': 'arena-gold' });
  const drawParty = (): void => {
    party.replaceChildren(...partyHp(session.state.party).map((x) => h('li', {}, h('b', {}, first(x.name)), hpBar(x.hp, x.max))));
    gold.textContent = `Party gold: ${session.gold} gp.`;
  };
  drawParty();
  off = session.on(drawParty);

  const size = session.state.party.members.length;
  const next = h('section.rest-option', { 'data-testid': 'arena-next' },
    h('h3', {}, `Wave ${run.wave}`),
    h('p', {}, waveLine(run.wave, size, session.state.settings.difficulty, run.seed)),
    h('button.primary', { 'data-testid': 'arena-fight', onclick: () => opts.onFight() }, `Fight wave ${run.wave}`));

  const prep = h('section.rest-option', {},
    h('h3', {}, 'Get ready'),
    h('button', { 'data-testid': 'arena-open-party', onclick: () => opts.onParty() }, 'Party: potions and gear'),
    ...ARENA_MERCHANTS.map((shop) => h('button', { 'data-testid': `arena-shop-${shop.id}`, onclick: () => opts.onShop(shop) }, shop.name)),
    gold);

  const leaveText = result ? `Leave the arena (${run.cleared} wave${run.cleared === 1 ? '' : 's'}, ${run.xpEach} XP each)` : 'Not now';
  body.append(head, party, next, prep,
    h('div.row', {},
      result ? h('button', { 'data-testid': 'arena-log', onclick: () => opts.onLog() }, 'Battle log') : null,
      h('button', { 'data-testid': 'arena-leave', onclick: () => opts.onLeave() }, leaveText)));
  (body.querySelector('[data-testid="arena-fight"]') as HTMLElement | null)?.focus();
  return close;
}
