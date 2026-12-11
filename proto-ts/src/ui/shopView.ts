/**
 * A shop window: tabs for weapons, armor, shields and items, plus a Sell tab for the bag.
 * Each row shows the price (with Veras's discount when it applies) and who in the party can use it.
 * Styles in src/ui/characters.css.
 */
import { proficiencyProblem } from '../rpg/character';
import { item, type ItemDef } from '../rpg/items';
import type { Session } from '../rpg/session';
import { buy, buyPrice, sell, sellPrice, shopDiscount, type Shop } from '../rpg/shop';
import { clear, h, openWindow, toast, type Host } from './dom';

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
  let tab: Tab = 'weapon';
  let off = (): void => {};
  const { body, close } = openWindow(host, { title: shop.name, id: 'shop', wide: true, onClose: () => off() });
  body.classList.add('ch-body');
  const head = h('div.ch-shop-head');
  const tabs = h('div.row.ch-tabs', { role: 'tablist', 'data-testid': 'shop-tabs' });
  const list = h('div.ch-shop-list', { role: 'list', 'data-testid': 'shop-list' });
  body.append(head, tabs, list);

  const users = (it: ItemDef): string => {
    if (it.kind === 'consumable') return '';
    const names = session.state.party.members.filter((m) => !m.premadeId && !proficiencyProblem(m, it)).map((m) => m.name.split(' ')[0]);
    return names.length ? `Can use: ${names.join(', ')}` : 'Nobody in the party is trained with it.';
  };

  const render = (): void => {
    const disc = shopDiscount(session, shop);
    clear(head);
    head.append(h('p', {}, `${shop.keeper} runs this shop.`), h('p.gold', { 'data-testid': 'shop-gold' }, `Party gold: ${session.gold} gp`));
    if (disc) head.append(h('p.good', { 'data-testid': 'shop-discount' }, `${shop.keeper} likes you: ${Math.round(disc * 100)}% off.`));
    clear(tabs);
    for (const t of TABS) {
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
    const stock = shop.stock.map((id) => item(id)).filter((it) => it.kind === tab);
    for (const it of stock) {
      const price = buyPrice(it, disc);
      const owned = session.state.party.bag[it.id] ?? 0;
      list.append(h('div.ch-shop-row', { role: 'listitem' },
        h('div.col', {}, h('b', {}, it.name, owned ? h('span.tag', {}, `${owned} in bag`) : null), h('span', {}, itemStats(it)), h('span.dim', {}, it.text),
          h('span.dim.ch-users', {}, users(it))),
        h('button', { 'data-testid': `shop-buy-${it.id}`, disabled: session.gold < price, 'aria-label': `Buy ${it.name} for ${price} gp`, onclick: () => {
          try {
            buy(session, it.id, shop);
            toast(host, `Bought ${it.name} for ${price} gp. It is in the bag.`);
          } catch (e) {
            toast(host, (e as Error).message);
          }
        } }, `${price} gp`)));
    }
  };
  off = session.on(() => render());
  render();
  return close;
}
