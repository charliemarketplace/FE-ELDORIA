import type { CodexEntry } from '../../rpg/codex';

const spell = (e: Omit<CodexEntry, 'category' | 'locked'>): CodexEntry => ({ ...e, category: 'spells', locked: 'on-unlock' });
const item = (e: Omit<CodexEntry, 'category' | 'locked'>): CodexEntry => ({ ...e, category: 'items', locked: 'on-unlock' });

/** Spells. They open when a hero casts one or a foe uses one. */
export const SPELL_ENTRIES: CodexEntry[] = [
  spell({
    id: 'spell.grease',
    title: 'Grease',
    summary: '1st-level spell. Coats a 10-foot square in slippery grease that knocks creatures prone.',
    body: [
      'Range 30 feet. Grease covers a 10-foot square (2 by 2 squares) for 1 round per caster level.',
      'Grease squares are difficult terrain. A creature in the area when it appears, or that enters it or starts its turn in it, makes a Reflex save or falls prone and stops moving.',
      'Grease burns. Combine it with fire for a nasty surprise.',
    ],
    keywords: ['grease spell', 'slippery'],
    see: ['house.grease', 'condition.prone', 'rule.saving-throw'],
    srd: 'Spells: Grease',
  }),
  spell({
    id: 'spell.web',
    title: 'Web',
    summary: '2nd-level spell. A mass of sticky strands that entangles everyone in a 20-foot radius.',
    body: [
      'Range 130 feet. Web fills a 20-foot-radius spread with sticky strands. It must be anchored, so it only forms on open ground.',
      'Creatures in the area make a Reflex save. On a failure they are stuck fast. Even on a success they are entangled while they stay in the web.',
      'Moving into web costs 2 squares per square. The strands give soft cover to creatures behind them. Fire burns a web away in one round and hurts whoever is caught in it.',
    ],
    keywords: ['web spell', 'webs', 'sticky strands', 'webbed'],
    see: ['house.web', 'condition.entangled', 'house.fire', 'rule.saving-throw'],
    srd: 'Spells: Web',
  }),
  spell({
    id: 'spell.magic-missile',
    title: 'Magic Missile',
    summary: '1st-level spell. Darts of force that never miss: 1d4+1 each, two at caster level 3.',
    body: [
      'Range 130 feet. The caster fires one dart of force, plus one more for every two caster levels above 1st (up to five). A 3rd-level caster fires two.',
      'The darts never miss and need no attack roll. Each deals 1d4+1 force damage.',
      'Casting still provokes attacks of opportunity from foes next to the caster.',
    ],
    keywords: ['missile', 'missiles', 'force dart'],
    see: ['action.cast', 'rule.concentration'],
    srd: 'Spells: Magic Missile',
  }),
  spell({
    id: 'spell.zone-of-truth',
    title: 'Zone of Truth',
    summary: 'A 2nd-level cleric spell. No one inside can speak a deliberate lie.',
    body: [
      'Saldana uses this spell to judge disputes in Eldoria. Creatures in the zone cannot tell a deliberate lie, though they may stay silent or dodge the question.',
      'Under Eldorian law, an accusation needs a second witness before Saldana will cast it.',
    ],
    keywords: ['truth spell', 'zone of truth'],
    see: ['person.saldana', 'person.theodogre'],
    srd: 'Spells: Zone of Truth',
  }),
];

/** Items. They open when the party first gets or sees one. */
export const ITEM_ENTRIES: CodexEntry[] = [
  item({
    id: 'item.alchemists-fire',
    title: 'Alchemist\'s fire',
    summary: 'A flask of sticky fire you throw: 1d6 fire damage, 1 to everyone next to the target, and it sets the square alight.',
    body: [
      'Throw the flask as a ranged touch attack: it only has to touch the target, so armor does not help. Range increment 10 feet. Throwing it provokes attacks of opportunity.',
      'A direct hit deals 1d6 fire damage. Every creature within 5 feet takes 1 point of splash damage.',
      'If the target square can burn (undergrowth, a wooden bridge, web), it catches fire. A miss still lands in the target square and splashes.',
    ],
    keywords: ['fire flask', 'flask', 'alchemist fire', 'splash', 'splash weapon', 'firebomb'],
    see: ['house.splash', 'house.fire', 'rule.armor-class', 'rule.range-increment'],
    srd: 'Equipment: special substances and items (alchemist\'s fire); Combat: throw splash weapon',
  }),
  item({
    id: 'item.theodogre-axe',
    title: 'Theodogre\'s axe',
    summary: 'A fine axe from Theodogre\'s forge, quenched under a devil\'s bargain.',
    body: [
      'Theodogre swore that every blade from his forge was quenched in a devil\'s bargain. This axe is one of them.',
      'Veras would like to buy it. Others say a debt comes with it, and that someone will come to collect.',
    ],
    keywords: ['devil axe', 'devil-forged axe'],
    see: ['person.theodogre', 'person.veras'],
  }),
];
