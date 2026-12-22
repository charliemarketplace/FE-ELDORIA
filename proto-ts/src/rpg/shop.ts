/**
 * Buying, selling and equipping. Gold is the story flag `gold` (decision D-005), changed only through session.addGold.
 * Pure TypeScript; the view is src/ui/shopView.ts.
 */
import { derive, proficiencyProblem, sgn, type SheetAttack } from './character';
import { item, ITEMS, type ItemDef } from './items';
import { Rng } from '../rules/rng';
import type { Session } from './session';
import type { Character, Equipment } from './types';

export interface Shop {
  id: string;
  name: string;
  keeper: string;
  /** Item ids for sale. */
  stock: string[];
  /** Int story flag: 1 or more gives 10% off. */
  discountFlag?: string;
  /** Guild rank (story flag guild_rank) an item needs before the shop sells it (D-344). Items not listed: any rank. */
  minRank?: Record<string, Rank>;
}

/** Guild ranks, lowest first (story/flags.yaml guild_rank). */
export type Rank = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
export const RANKS: Rank[] = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];

/** The party's guild rank; F when the flag is unset or unknown. */
export function guildRank(session: Session): Rank {
  const r = String(session.state.story.flags.guild_rank ?? 'F') as Rank;
  return RANKS.includes(r) ? r : 'F';
}

/**
 * What the shop sells now: its stock lines whose rank the party has reached (D-344). The scrolls and potions step up
 * with rank: 1st-level scrolls from the start, 2nd-level scrolls and the 300 gp potions at rank E, 3rd-level scrolls
 * and Cure Serious Wounds at rank D.
 */
export function stockFor(session: Session, shop: Shop): string[] {
  const at = RANKS.indexOf(guildRank(session));
  return shop.stock.filter((id) => RANKS.indexOf(shop.minRank?.[id] ?? 'F') <= at);
}

/** Consumables of the rank ladder, and the rank each needs (D-344). Shared by Veras's stall and the arena alchemist. */
export const CONSUMABLE_STOCK: string[] = [
  'potionCureLight', 'potionCureModerate', 'potionCureSerious', 'potionEnlarge', 'alchemistsFire',
  'scrollGrease', 'scrollMagicMissile', 'scrollEnlargePerson', 'scrollCureLight', 'scrollBless', 'scrollEntangle',
  'scrollAcidArrow', 'scrollCureModerate', 'scrollFireball', 'scrollLightningBolt', 'scrollCureSerious', 'scrollSearingLight',
];
export const CONSUMABLE_RANKS: Record<string, Rank> = {
  potionCureModerate: 'E', potionEnlarge: 'E', scrollCureModerate: 'E',
  potionCureSerious: 'D', scrollFireball: 'D', scrollLightningBolt: 'D', scrollCureSerious: 'D', scrollSearingLight: 'D',
};

/** Veras's market stall. The flag veras_relation (story/flags.yaml) is 1 or more when Veras likes the party. */
export const VERAS_STALL: Shop = {
  id: 'veras_stall',
  name: "Veras's Stall",
  keeper: 'Veras',
  stock: [
    'dagger', 'club', 'quarterstaff', 'spear', 'lightMace', 'heavyMace', 'morningstar', 'handaxe', 'shortSword', 'longsword', 'rapier', 'scimitar',
    'greatsword', 'greataxe', 'sling', 'javelin', 'lightCrossbow', 'heavyCrossbow', 'shortbow', 'longbow',
    'padded', 'leather', 'studdedLeather', 'chainShirt', 'hide', 'scaleMail', 'chainmail', 'breastplate', 'bandedMail',
    'buckler', 'lightWoodenShield', 'lightSteelShield', 'heavyWoodenShield', 'heavySteelShield',
    ...CONSUMABLE_STOCK,
  ],
  discountFlag: 'veras_relation',
  minRank: CONSUMABLE_RANKS,
};

export const DISCOUNT = 0.1;

/** Price to buy, rounded up to a whole gp. discount 0.1 = 10% off. */
export const buyPrice = (it: ItemDef, discount = 0): number => Math.ceil(it.price * (1 - discount) - 1e-9);
/** SRD: sell for half the list price, rounded down. */
export const sellPrice = (it: ItemDef): number => Math.floor(it.price / 2);

export function shopDiscount(session: Session, shop?: Shop): number {
  if (!shop?.discountFlag) return 0;
  return Number(session.state.story.flags[shop.discountFlag] ?? 0) >= 1 ? DISCOUNT : 0;
}

/** Buy one item into the party bag. Throws (and changes nothing) when gold is short or the shop does not sell it. */
export function buy(session: Session, itemId: string, shop?: Shop): number {
  const it = item(itemId);
  if (shop && !stockFor(session, shop).includes(itemId)) throw new Error(`${shop.keeper} does not sell ${it.name}.`);
  const price = buyPrice(it, shopDiscount(session, shop));
  if (session.gold < price) throw new Error(`Not enough gold: ${it.name} costs ${price} gp and the party has ${session.gold} gp.`);
  session.addGold(-price, `bought ${it.name}`);
  session.update((s) => {
    s.party.bag[itemId] = (s.party.bag[itemId] ?? 0) + 1;
  });
  return price;
}

/**
 * Take back a purchase: one of the item leaves the bag and the full price comes back. For the Undo button that
 * shows briefly after buying. Throws (and changes nothing) when the item is no longer in the bag.
 */
export function undoBuy(session: Session, itemId: string, price: number): void {
  const it = item(itemId);
  if ((session.state.party.bag[itemId] ?? 0) < 1) throw new Error(`The ${it.name.toLowerCase()} is no longer in the bag, so the purchase cannot be undone.`);
  session.update((s) => {
    const n = (s.party.bag[itemId] ?? 0) - 1;
    if (n > 0) s.party.bag[itemId] = n;
    else delete s.party.bag[itemId];
  });
  session.addGold(price, `returned ${it.name}`);
}

/** Sell one item from the bag (not a worn one) for half price. */
export function sell(session: Session, itemId: string): number {
  const it = item(itemId);
  if ((session.state.party.bag[itemId] ?? 0) < 1) throw new Error(`There is no ${it.name} in the bag. Take it off a hero first.`);
  const price = sellPrice(it);
  session.update((s) => {
    const n = (s.party.bag[itemId] ?? 0) - 1;
    if (n > 0) s.party.bag[itemId] = n;
    else delete s.party.bag[itemId];
  });
  session.addGold(price, `sold ${it.name}`);
  return price;
}

const hero = (session: Session, charId: string): Character => {
  const c = session.state.party.members.find((m) => m.id === charId);
  if (!c) throw new Error(`No hero ${charId} in the party.`);
  return c;
};

/** The slot an item goes in, or null for consumables. */
export function slotFor(it: ItemDef): keyof Equipment | null {
  if (it.kind === 'armor') return 'armor';
  if (it.kind === 'shield') return 'shield';
  if (it.kind === 'weapon') return it.hand === 'ranged' ? 'ranged' : 'weapon';
  return null;
}

/** Why this hero cannot equip the item now, or null. */
export function equipProblem(c: Character, it: ItemDef): string | null {
  if (c.premadeId) return `${c.name} uses a fixed campaign stat block. Rebuild ${c.name} at the Stillwater Font to change gear.`;
  const slot = slotFor(it);
  if (!slot) return `${it.name} is not worn or wielded.`;
  const prof = proficiencyProblem(c, it);
  if (prof) return prof;
  const held = c.equipment.weapon ? ITEMS[c.equipment.weapon] : undefined;
  if (it.kind === 'shield' && held?.kind === 'weapon' && held.hand === 'two') return `${c.name} holds the ${held.name.toLowerCase()} in two hands, so there is no hand free for a shield.`;
  return null;
}

/** The hero as it would be with the item on (the old item in that slot comes off; a two-hander takes the shield off). */
export function withItem(c: Character, itemId: string): Character {
  const it = item(itemId);
  const slot = slotFor(it);
  const equipment = { ...c.equipment };
  if (slot) equipment[slot] = itemId;
  if (it.kind === 'weapon' && it.hand === 'two') delete equipment.shield;
  return { ...c, equipment };
}

/** One number that changes when an item goes on. `worse` marks a change for the worse (shown in red). */
export interface StatChange {
  stat: 'AC' | 'Melee' | 'Ranged' | 'Speed' | 'Check penalty';
  before: number;
  after: number;
  worse: boolean;
  /** For attacks: "+6 1d8+3 → +5 2d6+4". */
  text?: string;
}

const atkText = (a?: SheetAttack): string => (a ? `${sgn(a.bonus)} ${a.dice}${a.dmgMod ? sgn(a.dmgMod) : ''}` : 'none');
/** Average damage of an attack, to compare weapons. */
const avgDmg = (a?: SheetAttack): number => {
  if (!a) return 0;
  const m = /^(\d+)d(\d+)/.exec(a.dice);
  return (m ? (Number(m[1]) * (Number(m[2]) + 1)) / 2 : 0) + a.dmgMod;
};

/**
 * What changes for this hero if it puts the item on: AC, melee and ranged attack, speed and armor check penalty.
 * Only numbers that change are listed. Empty when the hero cannot equip it.
 */
export function equipChanges(c: Character, itemId: string): StatChange[] {
  const it = item(itemId);
  if (equipProblem(c, it)) return [];
  const a = derive(c);
  const b = derive(withItem(c, itemId));
  const out: StatChange[] = [];
  const num = (stat: StatChange['stat'], x: number, y: number, higherIsBetter = true): void => {
    if (x !== y) out.push({ stat, before: x, after: y, worse: higherIsBetter ? y < x : y > x });
  };
  num('AC', a.ac.total, b.ac.total);
  for (const [stat, pick] of [['Melee', (s: typeof a) => s.attacks.find((x) => x.mode === 'melee')], ['Ranged', (s: typeof a) => s.attacks.find((x) => x.mode !== 'melee' && !x.name.endsWith('(thrown)')) ?? s.attacks.find((x) => x.mode !== 'melee')]] as const) {
    const x = pick(a);
    const y = pick(b);
    const tx = atkText(x);
    const ty = atkText(y);
    if (tx === ty && x?.name === y?.name) continue;
    const worse = (y?.bonus ?? -99) < (x?.bonus ?? -99) && avgDmg(y) <= avgDmg(x) ? true : avgDmg(y) < avgDmg(x) && (y?.bonus ?? -99) <= (x?.bonus ?? -99);
    out.push({ stat, before: x?.bonus ?? 0, after: y?.bonus ?? 0, worse, text: `${tx} → ${ty}` });
  }
  num('Speed', a.speed, b.speed);
  num('Check penalty', a.armorCheck, b.armorCheck);
  return out;
}

/** "AC 18 → 14", "Speed 20 → 30 ft.", "Melee +6 1d8+3 → +5 2d6+4". */
export function formatChange(ch: StatChange): string {
  if (ch.text) return `${ch.stat} ${ch.text}`;
  if (ch.stat === 'Speed') return `Speed ${ch.before} → ${ch.after} ft.`;
  if (ch.stat === 'Check penalty') return `Check penalty ${ch.before} → ${ch.after}`;
  return `${ch.stat} ${ch.before} → ${ch.after}`;
}

/**
 * Move an item from the bag to a hero. What the hero wore in that slot goes back to the bag.
 * A two-handed weapon also puts the shield back in the bag. Returns a short line for the player.
 */
export function equip(session: Session, charId: string, itemId: string): string {
  const c = hero(session, charId);
  const it = item(itemId);
  if ((session.state.party.bag[itemId] ?? 0) < 1) throw new Error(`There is no ${it.name} in the bag.`);
  const problem = equipProblem(c, it);
  if (problem) throw new Error(problem);
  const slot = slotFor(it)!;
  const notes: string[] = [`${c.name} takes the ${it.name.toLowerCase()}.`];
  session.update((s) => {
    const bag = s.party.bag;
    const take = (id: string) => {
      bag[id] = (bag[id] ?? 0) - 1;
      if (bag[id] <= 0) delete bag[id];
    };
    const give = (id: string) => {
      bag[id] = (bag[id] ?? 0) + 1;
    };
    const m = s.party.members.find((x) => x.id === charId)!;
    const hpRatio = m.hp / derive(m).hpMax;
    take(itemId);
    const old = m.equipment[slot];
    if (old) {
      give(old);
      notes.push(`The ${item(old).name.toLowerCase()} goes in the bag.`);
    }
    m.equipment[slot] = itemId;
    if (it.kind === 'weapon' && it.hand === 'two' && m.equipment.shield) {
      give(m.equipment.shield);
      notes.push(`The ${item(m.equipment.shield).name.toLowerCase()} goes in the bag: a two-handed weapon needs both hands.`);
      delete m.equipment.shield;
    }
    // Gear does not change max HP, but keep hp inside the max just in case.
    m.hp = Math.min(m.hp, Math.max(0, Math.round(hpRatio * derive(m).hpMax)));
    session.logLine(notes.join(' '));
  });
  return notes.join(' ');
}

/** Take an item off a hero and put it in the bag. */
export function unequip(session: Session, charId: string, slot: keyof Equipment): void {
  const c = hero(session, charId);
  if (c.premadeId) throw new Error(`${c.name} uses a fixed campaign stat block. Rebuild ${c.name} at the Stillwater Font to change gear.`);
  const id = c.equipment[slot];
  if (!id) return;
  session.update((s) => {
    const m = s.party.members.find((x) => x.id === charId)!;
    delete m.equipment[slot];
    s.party.bag[id] = (s.party.bag[id] ?? 0) + 1;
  });
}

/** Drink a potion of cure light wounds out of battle: heals 1d8+1, never above max. Returns the HP healed. */
export function drinkPotion(session: Session, charId: string): number {
  const c = hero(session, charId);
  if ((session.state.party.bag.potionCureLight ?? 0) < 1) throw new Error('There is no healing potion in the bag.');
  const max = derive(c).hpMax;
  if (c.hp >= max) throw new Error(`${c.name} is not hurt.`);
  const r = new Rng((session.state.seed ^ Math.imul(session.state.rolls + 1, 0x165667b1)) >>> 0);
  session.state.rolls += 1;
  const roll = r.die(8) + 1;
  const healed = Math.min(roll, max - c.hp);
  session.update((s) => {
    const m = s.party.members.find((x) => x.id === charId)!;
    m.hp += healed;
    const n = (s.party.bag.potionCureLight ?? 0) - 1;
    if (n > 0) s.party.bag.potionCureLight = n;
    else delete s.party.bag.potionCureLight;
    session.logLine(`${m.name} drinks a potion of cure light wounds: +${healed} HP (rolled ${roll}).`);
  });
  return healed;
}
