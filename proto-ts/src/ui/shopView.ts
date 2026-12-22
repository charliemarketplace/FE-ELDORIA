/**
 * A shop window: tabs for weapons, armor, shields and items, plus a Sell tab for the bag.
 * Each row shows the price (with Veras's discount when it applies) and, for each hero who can use it, what it would
 * change (AC, attack, speed, check penalty; worse in red). A purchase can be undone for a few seconds (full refund).
 * Styles in src/ui/characters.css.
 */
import { proficiencyProblem } from '../rpg/character';
import { item, type ItemDef } from '../rpg/items';
import type { Session } from '../rpg/session';
import { buy, buyPrice, equipChanges, equipProblem, formatChange, sell, sellPrice, shopDiscount, stockFor, undoBuy, type Shop, type StatChange } from '../rpg/shop';
import type { Character } from '../rpg/types';
import { clear, h, openWindow, toast, type Host } from './dom';
import { buyLabel } from './uiText';

/** How long the Undo button stays after a purchase. */
export const UNDO_MS = 6000;

/** The stat changes as a line of spans: worse ones red, better ones green. "No change" when nothing moves. */
export function changeLine(changes: StatChange[]): HTMLElement {
  if (!changes.length) return h('span.dim', {}, 'no change');
  const out = h('span.ch-changes');
  changes.forEach((ch, i) => {
    if (i) out.append(' · ');
    out.append(h(`span.${ch.worse ? 'bad' : 'good'}`, { 'data-worse': ch.worse ? 'true' : 'false' }, `${formatChange(ch)}${ch.worse ? ' (worse)' : ''}`));
  });
  return out;
}

/** Per hero: what wearing the item would change. Heroes who cannot use it say why in one short line. */
export function heroChanges(members: Character[], it: ItemDef, testid: string): HTMLElement {
  const box = h('div.ch-hero-changes', { 'data-testid': testid });
  const usable = members.filter((m) => !m.premadeId && !proficiencyProblem(m, it));
  if (!usable.length) {
    box.append(h('span.dim', {}, members.some((m) => m.premadeId) ? 'Nobody here can use it (premade heroes keep their gear).' : 'Nobody in the party is trained with it.'));
    return box;
  }
  for (const m of usable) {
    const first = m.name.split(' ')[0];
    const worn = Object.values(m.equipment).includes(it.id);
    const why = equipProblem(m, it);
    box.append(h('div.ch-hero-change', {}, h('b', {}, `${first}: `),
      worn ? h('span.dim', {}, 'already uses one') : why ? h('span.dim', {}, why) : changeLine(equipChanges(m, it.id))));
  }
  return box;
}

/** A toast with an Undo button. Returns a function that removes it. */
export function undoToast(host: Host, text: string, onUndo: () => void, ms = UNDO_MS): () => void {
  host.root.querySelectorAll('.ch-undo').forEach((el) => el.remove());
  let timer: ReturnType<typeof setTimeout> | undefined;
  const t = h('div.toast.ch-undo', { role: 'status', 'data-testid': 'undo-toast' }, h('span', {}, text),
    h('button', { 'data-testid': 'undo-button', onclick: () => { done(); onUndo(); } }, 'Undo'));
  const done = (): void => {
    if (timer) clearTimeout(timer);
    t.remove();
  };
  timer = setTimeout(done, ms);
  host.root.append(t);
  return done;
}

type Tab = 'weapon' | 'armor' | 'shield' | 'consumable' | 'sell';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'weapon', label: 'Weapons' }, { id: 'armor', label: 'Armor' }, { id: 'shield', label: 'Shields' }, { id: 'consumable', label: 'Items' }, { id: 'sell', label: 'Sell' },
];

/** One line of numbers for an item. */
export function itemStats(it: ItemDef): string {
  switch (it.kind) {
    case 'weapon':
      return `${it.dmg}, crit ${it.crit}${it.range ? `, ${it.range} ft.` : ''} · ${it.hand === 'two' ? 'two-handed' : it.hand === 'ranged' ? 'ranged' : it.hand === 'light' ? 'light' : 'one-handed'} · ${it.category}`;
    case 'armor':
      return `AC +${it.ac}, max Dex +${it.maxDex}, check ${it.checkPenalty} · ${it.armor}`;
    case 'shield':
      return `AC +${it.ac}, check ${it.checkPenalty}`;
    default:
      return '';
  }
}

/** Open a shop. Returns a close function. */
export function openShop(host: Host, session: Session, shop: Shop): () => void {
  // Only the tabs this shop has stock for (the arena alchemist sells no weapons), and Sell. It opens on the first.
  const shown = TABS.filter((t) => t.id === 'sell' || stockFor(session, shop).some((id) => item(id).kind === t.id));
  let tab: Tab = shown[0].id;
  let off = (): void => {};
  const { body, close } = openWindow(host, { title: shop.name, id: 'shop', wide: true, onClose: () => {
    off();
    // The purchase stays; the chance to undo ends with the shop.
    host.root.querySelectorAll('.ch-undo').forEach((el) => el.remove());
  } });
  body.classList.add('ch-body');
  const head = h('div.ch-shop-head');
  const tabs = h('div.row.ch-tabs', { role: 'tablist', 'data-testid': 'shop-tabs' });
  const list = h('div.ch-shop-list', { role: 'list', 'data-testid': 'shop-list' });
  body.append(head, tabs, list);

  const render = (): void => {
    const disc = shopDiscount(session, shop);
    clear(head);
    head.append(h('p', {}, `${shop.keeper} runs this shop.`), h('p.gold', { 'data-testid': 'shop-gold' }, `Party gold: ${session.gold} gp`));
    if (disc) head.append(h('p.good', { 'data-testid': 'shop-discount' }, `${shop.keeper} likes you: ${Math.round(disc * 100)}% off.`));
    clear(tabs);
    for (const t of shown) {
      tabs.append(h(`button${t.id === tab ? '.on' : ''}`, { role: 'tab', 'aria-selected': t.id === tab ? 'true' : 'false', 'data-testid': `shop-tab-${t.id}`,
        onclick: () => { tab = t.id; render(); } }, t.label));
    }
    clear(list);
    if (tab === 'sell') {
      const owned = Object.entries(session.state.party.bag).filter(([, n]) => n > 0);
      if (!owned.length) list.append(h('p.dim', {}, 'The bag is empty. Take gear off a hero in the Party window to sell it.'));
      for (const [id, n] of owned) {
        const it = item(id);
        list.append(h('div.ch-shop-row', { role: 'listitem' },
          h('div.col', {}, h('b', {}, `${it.name}${n > 1 ? ` x${n}` : ''}`), h('span.dim', {}, itemStats(it) || it.text)),
          h('button', { 'data-testid': `shop-sell-${id}`, onclick: () => {
            try {
              toast(host, `Sold ${it.name} for ${sell(session, id)} gp.`);
            } catch (e) {
              toast(host, (e as Error).message);
            }
          } }, `Sell ${sellPrice(it)} gp`)));
      }
      return;
    }
    const stock = stockFor(session, shop).map((id) => item(id)).filter((it) => it.kind === tab);
    for (const it of stock) {
      const price = buyPrice(it, disc);
      const owned = session.state.party.bag[it.id] ?? 0;
      list.append(h('div.ch-shop-row', { role: 'listitem' },
        h('div.col', {}, h('b', {}, it.name, owned ? h('span.tag', {}, `${owned} in bag`) : null), h('span', {}, itemStats(it)), h('span.dim', {}, it.text),
          it.kind === 'consumable' ? null : heroChanges(session.state.party.members, it, `shop-changes-${it.id}`)),
        h('button', { 'data-testid': `shop-buy-${it.id}`, disabled: session.gold < price, 'aria-label': price > 0 ? `Buy ${it.name} for ${price} gp` : `Take ${it.name}, free`, onclick: () => {
          try {
            const paid = buy(session, it.id, shop);
            undoToast(host, paid > 0 ? `Bought ${it.name} for ${paid} gp. It is in the bag.` : `Took ${it.name}. It is in the bag.`, () => {
              try {
                undoBuy(session, it.id, paid);
                toast(host, paid > 0 ? `Returned ${it.name}. ${paid} gp back.` : `Returned ${it.name}.`);
              } catch (e) {
                toast(host, (e as Error).message);
              }
            });
          } catch (e) {
            toast(host, (e as Error).message);
          }
        } }, buyLabel(price))));
    }
  };
  off = session.on(() => render());
  render();
  return close;
}
