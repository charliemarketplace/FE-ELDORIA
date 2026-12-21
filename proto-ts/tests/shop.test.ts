/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { newCharacter, suggestedParty } from '../src/rpg/character';
import { ITEMS, STARTING_KITS, item } from '../src/rpg/items';
import { Session, newGameState } from '../src/rpg/session';
import { buy, buyPrice, drinkPotion, equip, sell, sellPrice, shopDiscount, unequip, VERAS_STALL } from '../src/rpg/shop';
import { CLASSES } from '../src/rpg/srd';
import type { ClassId, Party } from '../src/rpg/types';
import { buildStory } from '../src/story/load';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);

function session(party?: Party, gold = 150): Session {
  const p = party ?? { mode: 'custom', members: suggestedParty(), bag: {} };
  const s = new Session(newGameState(story, { seed: 99, party: p }), story);
  s.state.story.flags.gold = gold;
  return s;
}

describe('items', () => {
  it('has the SRD weapons, armor, shields and consumables the brief lists', () => {
    for (const id of ['dagger', 'shortSword', 'longsword', 'greatsword', 'greataxe', 'rapier', 'scimitar', 'lightMace', 'heavyMace', 'morningstar',
      'quarterstaff', 'spear', 'shortbow', 'longbow', 'lightCrossbow', 'sling', 'handaxe', 'padded', 'leather', 'studdedLeather', 'chainShirt',
      'hide', 'scaleMail', 'chainmail', 'breastplate', 'bandedMail', 'buckler', 'lightWoodenShield', 'heavySteelShield', 'potionCureLight',
      'alchemistsFire', 'scrollGrease', 'scrollAcidArrow']) {
      expect(ITEMS[id], id).toBeDefined();
    }
    expect(item('longsword')).toMatchObject({ dmg: '1d8', crit: '19-20/x2', price: 15 });
    expect(item('chainmail')).toMatchObject({ ac: 5, maxDex: 2, checkPenalty: -5, price: 150 });
    expect(item('potionCureLight').price).toBe(50);
    expect(item('alchemistsFire').price).toBe(20);
  });

  it('every starting kit is something its class can use', () => {
    for (const cls of Object.keys(CLASSES) as ClassId[]) {
      const kit = STARTING_KITS[cls];
      expect(kit.equipment.weapon ?? kit.equipment.ranged).toBeDefined();
      for (const id of Object.values(kit.equipment)) expect(ITEMS[id!], `${cls} ${id}`).toBeDefined();
    }
  });
});

describe('prices', () => {
  it('buying costs the list price, 10% off when Veras likes the party', () => {
    expect(buyPrice(item('longsword'), 0)).toBe(15);
    expect(buyPrice(item('longsword'), 0.1)).toBe(14); // 13.5 rounds up
    expect(sellPrice(item('longsword'))).toBe(7);
    expect(sellPrice(item('chainmail'))).toBe(75);
  });

  it('buy takes the exact price and puts the item in the bag', () => {
    const s = session(undefined, 150);
    buy(s, 'longsword', VERAS_STALL);
    expect(s.gold).toBe(135);
    expect(s.state.party.bag.longsword).toBe(1);
  });

  it('veras_relation 1 or more gives the discount', () => {
    const s = session(undefined, 100);
    expect(shopDiscount(s, VERAS_STALL)).toBe(0);
    s.state.story.flags.veras_relation = 1;
    expect(shopDiscount(s, VERAS_STALL)).toBe(0.1);
    buy(s, 'potionCureLight', VERAS_STALL);
    expect(s.gold).toBe(55);
  });

  it('refuses to buy when gold is short and changes nothing', () => {
    const s = session(undefined, 10);
    expect(() => buy(s, 'longsword', VERAS_STALL)).toThrow(/gold/);
    expect(s.gold).toBe(10);
    expect(s.state.party.bag.longsword).toBeUndefined();
  });

  it('refuses items the shop does not stock', () => {
    const s = session();
    expect(() => buy(s, 'scrollAcidArrow', { id: 'x', name: 'Tiny stall', keeper: 'Nobody', stock: ['dagger'] })).toThrow(/does not sell/);
  });

  it('selling gives half and needs the item in the bag', () => {
    const s = session(undefined, 0);
    s.state.party.bag.chainmail = 1;
    sell(s, 'chainmail');
    expect(s.gold).toBe(75);
    expect(s.state.party.bag.chainmail ?? 0).toBe(0);
    expect(() => sell(s, 'chainmail')).toThrow(/bag/);
  });
});

describe('equip', () => {
  it('refuses armor a wizard cannot wear, with a reason', () => {
    const wiz = newCharacter({ id: 'w', name: 'Sorrel', race: 'elf', cls: 'wizard', level: 3, base: { str: 8, dex: 14, con: 12, int: 16, wis: 11, cha: 10 }, method: 'pointBuy' });
    const s = session({ mode: 'custom', members: [wiz], bag: { chainmail: 1 } });
    expect(() => equip(s, 'w', 'chainmail')).toThrow(/Wizards are not trained in medium armor/);
    expect(s.state.party.bag.chainmail).toBe(1);
  });

  it('swaps gear between the bag and the hero', () => {
    const f = newCharacter({ id: 'f', name: 'Maren', race: 'human', cls: 'fighter', level: 3, base: { str: 16, dex: 13, con: 14, int: 10, wis: 10, cha: 8 }, method: 'pointBuy' });
    const s = session({ mode: 'custom', members: [f], bag: { greatsword: 1 } });
    const old = f.equipment.weapon!;
    equip(s, 'f', 'greatsword');
    const hero = s.state.party.members[0];
    expect(hero.equipment.weapon).toBe('greatsword');
    expect(s.state.party.bag[old]).toBe(1);
    // A two-handed weapon puts the shield back in the bag.
    expect(hero.equipment.shield).toBeUndefined();
    expect(() => equip(s, 'f', 'greatsword')).toThrow(/bag/);
    unequip(s, 'f', 'weapon');
    expect(s.state.party.bag.greatsword).toBe(1);
  });

  it('refuses a shield while a two-handed weapon is held, and a weapon the class cannot use', () => {
    const r = newCharacter({ id: 'r', name: 'Nim', race: 'halfling', cls: 'rogue', level: 3, base: { str: 10, dex: 16, con: 12, int: 14, wis: 10, cha: 9 }, method: 'pointBuy' });
    const s = session({ mode: 'custom', members: [r], bag: { greataxe: 1, buckler: 1 } });
    expect(() => equip(s, 'r', 'greataxe')).toThrow(/Rogues are not trained with the greataxe/);
    expect(() => equip(s, 'r', 'buckler')).toThrow(/shields/);
  });

  it('a potion heals 1d8+1 out of battle', () => {
    const f = newCharacter({ id: 'f', name: 'Maren', race: 'human', cls: 'fighter', level: 3, base: { str: 16, dex: 13, con: 14, int: 10, wis: 10, cha: 8 }, method: 'pointBuy' });
    f.hp = 1;
    const s = session({ mode: 'custom', members: [f], bag: { potionCureLight: 1 } });
    const healed = drinkPotion(s, 'f');
    expect(healed).toBeGreaterThanOrEqual(2);
    expect(healed).toBeLessThanOrEqual(9);
    expect(s.state.party.members[0].hp).toBe(1 + healed);
    expect(s.state.party.bag.potionCureLight ?? 0).toBe(0);
    expect(() => drinkPotion(s, 'f')).toThrow(/potion/);
  });
});
