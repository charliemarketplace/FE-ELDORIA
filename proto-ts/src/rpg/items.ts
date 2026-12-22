/**
 * SRD weapons, armor, shields and a few consumables, with prices in gp.
 * Pure data: no DOM, no Phaser. Item ids are the keys of ITEMS and of Party.bag.
 */
import type { AttackMode, PotionId, SpellId } from '../rules/units';
import type { ArmorKind } from './srd';
import type { ClassId, Equipment } from './types';

export type WeaponHand = 'light' | 'one' | 'two' | 'ranged';

export interface WeaponDef {
  kind: 'weapon';
  id: string;
  name: string;
  category: 'simple' | 'martial';
  hand: WeaponHand;
  /** Medium damage. */
  dmg: string;
  crit: string;
  /** 'melee', or for ranged weapons 'thrown' or 'projectile'. */
  mode: AttackMode;
  /** Range increment in feet for ranged weapons and for melee weapons that can also be thrown. */
  range?: number;
  price: number;
  dmgType: string;
  /** Weapon Finesse works with it (light weapons and the rapier). */
  finesse?: boolean;
  /** Slings add Str to damage; bows take only a Str penalty; crossbows ignore Str. */
  strDamage: 'full' | 'penalty' | 'none';
  crossbow?: boolean;
  text: string;
}

export interface ArmorDef {
  kind: 'armor';
  id: string;
  name: string;
  armor: ArmorKind;
  ac: number;
  maxDex: number;
  checkPenalty: number;
  /** Arcane spell failure, percent (shown only). */
  spellFailure: number;
  price: number;
  text: string;
}

export interface ShieldDef {
  kind: 'shield';
  id: string;
  name: string;
  ac: number;
  checkPenalty: number;
  spellFailure: number;
  price: number;
  text: string;
}

export interface ConsumableDef {
  kind: 'consumable';
  id: string;
  name: string;
  price: number;
  text: string;
}

export type ItemDef = WeaponDef | ArmorDef | ShieldDef | ConsumableDef;

const w = (id: string, name: string, category: WeaponDef['category'], hand: WeaponHand, dmg: string, crit: string, price: number, dmgType: string,
  extra: Partial<WeaponDef> = {}): WeaponDef => ({
  kind: 'weapon', id, name, category, hand, dmg, crit, price, dmgType,
  mode: hand === 'ranged' ? 'projectile' : 'melee',
  finesse: hand === 'light' || undefined,
  strDamage: 'full',
  text: '',
  ...extra,
});

const WEAPONS: WeaponDef[] = [
  w('dagger', 'Dagger', 'simple', 'light', '1d4', '19-20/x2', 2, 'piercing or slashing', { range: 10, text: 'A light blade. You can throw it 10 ft.' }),
  w('lightMace', 'Light Mace', 'simple', 'light', '1d6', 'x2', 5, 'bludgeoning', { text: 'A short club with a metal head.' }),
  w('club', 'Club', 'simple', 'one', '1d6', 'x2', 0, 'bludgeoning', { range: 10, text: 'A plain wooden club. Free.' }),
  w('heavyMace', 'Heavy Mace', 'simple', 'one', '1d8', 'x2', 12, 'bludgeoning', { text: 'A heavy flanged mace, the priest\'s weapon.' }),
  w('morningstar', 'Morningstar', 'simple', 'one', '1d8', 'x2', 8, 'bludgeoning and piercing', { text: 'A spiked ball on a handle.' }),
  w('quarterstaff', 'Quarterstaff', 'simple', 'two', '1d6', 'x2', 0, 'bludgeoning', { text: 'A long wooden staff, held in two hands. Free.' }),
  w('spear', 'Spear', 'simple', 'two', '1d8', 'x3', 2, 'piercing', { range: 20, text: 'A two-handed spear. You can throw it 20 ft.' }),
  w('lightCrossbow', 'Light Crossbow', 'simple', 'ranged', '1d8', '19-20/x2', 35, 'piercing',
    { range: 80, strDamage: 'none', crossbow: true, text: 'Easy to use, and you can shoot it lying down. Str does not add to damage.' }),
  w('heavyCrossbow', 'Heavy Crossbow', 'simple', 'ranged', '1d10', '19-20/x2', 50, 'piercing',
    { range: 120, strDamage: 'none', crossbow: true, text: 'Hits hard and far. Str does not add to damage.' }),
  w('sling', 'Sling', 'simple', 'ranged', '1d4', 'x2', 0, 'bludgeoning', { range: 50, strDamage: 'full', text: 'Hurls stones 50 ft. Str adds to damage. Free.' }),
  w('javelin', 'Javelin', 'simple', 'ranged', '1d6', 'x2', 1, 'piercing', { range: 30, mode: 'thrown', text: 'A light throwing spear, 30 ft.' }),
  w('handaxe', 'Handaxe', 'martial', 'light', '1d6', 'x3', 6, 'slashing', { text: 'A light axe for one hand.' }),
  w('shortSword', 'Short Sword', 'martial', 'light', '1d6', '19-20/x2', 10, 'piercing', { text: 'A light stabbing blade.' }),
  w('longsword', 'Longsword', 'martial', 'one', '1d8', '19-20/x2', 15, 'slashing', { text: 'The classic knight\'s sword.' }),
  w('rapier', 'Rapier', 'martial', 'one', '1d6', '18-20/x2', 20, 'piercing', { finesse: true, text: 'A thin, quick blade. Works with Weapon Finesse.' }),
  w('scimitar', 'Scimitar', 'martial', 'one', '1d6', '18-20/x2', 15, 'slashing', { text: 'A curved sword that crits often.' }),
  w('greatsword', 'Greatsword', 'martial', 'two', '2d6', '19-20/x2', 50, 'slashing', { text: 'A huge two-handed sword.' }),
  w('greataxe', 'Greataxe', 'martial', 'two', '1d12', 'x3', 20, 'slashing', { text: 'A huge two-handed axe. Triple damage on a crit.' }),
  w('shortbow', 'Shortbow', 'martial', 'ranged', '1d6', 'x3', 30, 'piercing', { range: 60, strDamage: 'penalty', text: 'A light bow, 60 ft.' }),
  w('longbow', 'Longbow', 'martial', 'ranged', '1d8', 'x3', 75, 'piercing', { range: 100, strDamage: 'penalty', text: 'The archer\'s bow, 100 ft.' }),
];

const a = (id: string, name: string, armor: ArmorKind, ac: number, maxDex: number, checkPenalty: number, spellFailure: number, price: number, text: string): ArmorDef =>
  ({ kind: 'armor', id, name, armor, ac, maxDex, checkPenalty, spellFailure, price, text });

const ARMORS: ArmorDef[] = [
  a('padded', 'Padded Armor', 'light', 1, 8, 0, 5, 5, 'Quilted cloth. Cheap and quiet.'),
  a('leather', 'Leather Armor', 'light', 2, 6, 0, 10, 10, 'Stiff boiled leather.'),
  a('studdedLeather', 'Studded Leather', 'light', 3, 5, -1, 15, 25, 'Leather with metal rivets.'),
  a('chainShirt', 'Chain Shirt', 'light', 4, 4, -2, 20, 100, 'A shirt of mail. The best light armor.'),
  a('hide', 'Hide Armor', 'medium', 3, 4, -3, 20, 15, 'Thick furs and hides. Medium armor: slows you.'),
  a('scaleMail', 'Scale Mail', 'medium', 4, 3, -4, 25, 50, 'Overlapping metal scales. Medium armor: slows you.'),
  a('chainmail', 'Chainmail', 'medium', 5, 2, -5, 30, 150, 'A full coat of mail. Medium armor: slows you.'),
  a('breastplate', 'Breastplate', 'medium', 5, 3, -4, 25, 200, 'A fitted metal chest plate. Medium armor: slows you.'),
  a('bandedMail', 'Banded Mail', 'heavy', 6, 1, -6, 35, 250, 'Metal strips over mail. Heavy armor: slows you.'),
];

const s = (id: string, name: string, ac: number, checkPenalty: number, spellFailure: number, price: number, text: string): ShieldDef =>
  ({ kind: 'shield', id, name, ac, checkPenalty, spellFailure, price, text });

const SHIELDS: ShieldDef[] = [
  s('buckler', 'Buckler', 1, -1, 5, 15, 'A small shield strapped to the arm.'),
  s('lightWoodenShield', 'Light Wooden Shield', 1, -1, 5, 3, 'A small wooden shield.'),
  s('lightSteelShield', 'Light Steel Shield', 1, -1, 5, 9, 'A small steel shield.'),
  s('heavyWoodenShield', 'Heavy Wooden Shield', 2, -2, 15, 7, 'A big wooden shield.'),
  s('heavySteelShield', 'Heavy Steel Shield', 2, -2, 15, 20, 'A big steel shield.'),
];

/**
 * SRD scrolls of the battle spells (D-344). Each is one cast of the spell at the SRD minimum caster level for its
 * spell level (1, 3 or 5), so the price is 25 gp x spell level x caster level, and the save DC is 10 + spell level +
 * the ability bonus of the lowest score that can cast it (Int 11, 12, 13: +0, +1, +1). A hero can read a scroll
 * when the spell is on its class list in the game (BATTLE_SPELLS). The item id is the bag id.
 */
export const SCROLLS: Record<string, { spell: SpellId; level: 1 | 2 | 3; cl: number }> = {
  scrollGrease: { spell: 'grease', level: 1, cl: 1 },
  scrollMagicMissile: { spell: 'magicMissile', level: 1, cl: 1 },
  scrollEnlargePerson: { spell: 'enlargePerson', level: 1, cl: 1 },
  scrollCureLight: { spell: 'cureLightWounds', level: 1, cl: 1 },
  scrollBless: { spell: 'bless', level: 1, cl: 1 },
  scrollEntangle: { spell: 'entangle', level: 1, cl: 1 },
  scrollAcidArrow: { spell: 'acidArrow', level: 2, cl: 3 },
  scrollCureModerate: { spell: 'cureModerateWounds', level: 2, cl: 3 },
  scrollFireball: { spell: 'fireball', level: 3, cl: 5 },
  scrollLightningBolt: { spell: 'lightningBolt', level: 3, cl: 5 },
  scrollCureSerious: { spell: 'cureSeriousWounds', level: 3, cl: 5 },
  scrollSearingLight: { spell: 'searingLight', level: 3, cl: 5 },
};
export const SCROLL_IDS = Object.keys(SCROLLS);
/** SRD scroll save DC: 10 + spell level + the minimum ability bonus to cast that level. */
export const scrollDc = (level: number): number => 10 + level + Math.floor(level / 2);
/** SRD scroll price: 25 gp x spell level x caster level. */
export const scrollPrice = (level: number, cl: number): number => 25 * level * cl;

/** Potions the battle uses, in the order the party shares them out (D-344). Ids are both bag ids and PotionIds. */
export const POTION_IDS: PotionId[] = ['potionCureLight', 'potionCureModerate', 'potionCureSerious', 'potionEnlarge'];

const scroll = (id: string, name: string, text: string): ConsumableDef => {
  const sc = SCROLLS[id];
  return { kind: 'consumable', id, name, price: scrollPrice(sc.level, sc.cl), text: `${text} Save DC ${scrollDc(sc.level)} where the spell allows one.` };
};

const CONSUMABLES: ConsumableDef[] = [
  { kind: 'consumable', id: 'potionCureLight', name: 'Potion of Cure Light Wounds', price: 50, text: 'Heals 1d8+1 hit points. Drink it in battle (a standard action) or from the party screen.' },
  // SRD potion prices: 50 gp x spell level x caster level, at the minimum caster level (D-344).
  { kind: 'consumable', id: 'potionCureModerate', name: 'Potion of Cure Moderate Wounds', price: 300, text: 'Heals 2d8+3 hit points. Drink it in battle, a standard action.' },
  { kind: 'consumable', id: 'potionCureSerious', name: 'Potion of Cure Serious Wounds', price: 750, text: 'Heals 3d8+5 hit points. Drink it in battle, a standard action.' },
  { kind: 'consumable', id: 'potionEnlarge', name: 'Potion of Enlarge Person', price: 250, text: 'The drinker grows Large for 50 rounds: 2 x 2 squares, reach 10 ft., +2 Str, bigger weapon dice. A standard action in battle.' },
  { kind: 'consumable', id: 'alchemistsFire', name: "Alchemist's Fire", price: 20, text: 'A flask of sticky fire. Throw it in battle: 1d6 fire, and 1d6 more the next round.' },
  { kind: 'consumable', id: 'scrollGrease', name: 'Scroll of Grease', price: 25, text: 'One Grease spell (DC 11) for a wizard, sorcerer or bard.' },
  { kind: 'consumable', id: 'scrollAcidArrow', name: "Scroll of Melf's Acid Arrow", price: 150, text: "One Melf's Acid Arrow (caster level 3: 2d4 acid, then 2d4 the next round) for a wizard or sorcerer." },
  scroll('scrollMagicMissile', 'Scroll of Magic Missile', 'One Magic Missile (caster level 1: one missile, 1d4+1 force) for a wizard or sorcerer.'),
  scroll('scrollEnlargePerson', 'Scroll of Enlarge Person', 'One Enlarge Person (caster level 1: 10 rounds) for a wizard or sorcerer.'),
  scroll('scrollCureLight', 'Scroll of Cure Light Wounds', 'One Cure Light Wounds (1d8+1) for a cleric, paladin or ranger.'),
  scroll('scrollBless', 'Scroll of Bless', 'One Bless for a cleric or paladin.'),
  scroll('scrollEntangle', 'Scroll of Entangle', 'One Entangle (caster level 1: 10 rounds) for a ranger.'),
  scroll('scrollCureModerate', 'Scroll of Cure Moderate Wounds', 'One Cure Moderate Wounds (2d8+3) for a cleric.'),
  scroll('scrollFireball', 'Scroll of Fireball', 'One Fireball (caster level 5: 5d6 fire) for a wizard or sorcerer.'),
  scroll('scrollLightningBolt', 'Scroll of Lightning Bolt', 'One Lightning Bolt (caster level 5: 5d6 electricity) for a wizard or sorcerer.'),
  scroll('scrollCureSerious', 'Scroll of Cure Serious Wounds', 'One Cure Serious Wounds (3d8+5) for a cleric or bard.'),
  scroll('scrollSearingLight', 'Scroll of Searing Light', 'One Searing Light (caster level 5: 2d8, or 5d6 on undead) for a cleric.'),
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries([...WEAPONS, ...ARMORS, ...SHIELDS, ...CONSUMABLES].map((i) => [i.id, i]));

export function item(id: string): ItemDef {
  const it = ITEMS[id];
  if (!it) throw new Error(`no item ${id}`);
  return it;
}

export const weapon = (id: string): WeaponDef | undefined => (ITEMS[id]?.kind === 'weapon' ? (ITEMS[id] as WeaponDef) : undefined);
export const armor = (id: string): ArmorDef | undefined => (ITEMS[id]?.kind === 'armor' ? (ITEMS[id] as ArmorDef) : undefined);
export const shield = (id: string): ShieldDef | undefined => (ITEMS[id]?.kind === 'shield' ? (ITEMS[id] as ShieldDef) : undefined);

/** SRD damage for a Small version of a weapon. */
const SMALL_DICE: Record<string, string> = { '1d2': '1d1', '1d3': '1d2', '1d4': '1d3', '1d6': '1d4', '1d8': '1d6', '1d10': '1d8', '1d12': '1d10', '2d4': '1d6', '2d6': '1d10' };
export const smallDamage = (dmg: string): string => SMALL_DICE[dmg] ?? dmg;

export interface Kit {
  equipment: Equipment;
  bag: Record<string, number>;
}

/** Sensible SRD-like gear for a new hero of each class. Given free when the hero is made. */
export const STARTING_KITS: Record<ClassId, Kit> = {
  barbarian: { equipment: { weapon: 'greataxe', ranged: 'javelin', armor: 'hide' }, bag: {} },
  bard: { equipment: { weapon: 'rapier', ranged: 'shortbow', armor: 'studdedLeather' }, bag: {} },
  cleric: { equipment: { weapon: 'heavyMace', ranged: 'lightCrossbow', armor: 'scaleMail', shield: 'heavySteelShield' }, bag: { potionCureLight: 1 } },
  fighter: { equipment: { weapon: 'longsword', ranged: 'shortbow', armor: 'chainmail', shield: 'heavySteelShield' }, bag: {} },
  paladin: { equipment: { weapon: 'longsword', ranged: 'javelin', armor: 'chainmail', shield: 'heavySteelShield' }, bag: {} },
  ranger: { equipment: { weapon: 'longsword', ranged: 'longbow', armor: 'studdedLeather' }, bag: {} },
  rogue: { equipment: { weapon: 'shortSword', ranged: 'shortbow', armor: 'leather' }, bag: { alchemistsFire: 1 } },
  sorcerer: { equipment: { weapon: 'dagger', ranged: 'lightCrossbow' }, bag: {} },
  wizard: { equipment: { weapon: 'quarterstaff', ranged: 'lightCrossbow' }, bag: { scrollGrease: 1 } },
};
