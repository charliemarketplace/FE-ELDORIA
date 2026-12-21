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
      'Range 130 feet. Web fills a 20-foot-radius spread with sticky strands. The strands must hang from something solid on two opposite sides: walls, doors, trees or stone coffins within 20 feet. On open ground the web collapses, so it cannot be cast there.',
      'Creatures in the area make a Reflex save. On a failure they are stuck fast until they break loose (DC 20 Strength or DC 25 Escape Artist, a full round). Even on a success they are entangled while they stay in the web.',
      'Moving through web is a Strength or Escape Artist check each turn: 5 feet for each full 5 points over 10. A low roll leaves a creature at the edge. The strands give soft cover to creatures behind them. Fire burns a web away in one round and hurts whoever is caught in it.',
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
    id: 'spell.cure-light-wounds',
    title: 'Cure Light Wounds',
    summary: '1st-level cleric, paladin and ranger spell. A touch heals 1d8 + caster level (up to +5).',
    body: [
      'Touch range: the caster heals itself or an ally next to it. The ally heals 1d8 + the caster level (at most +5), never above its full hit points.',
      'A hero who is down cannot be healed in battle. Heal allies before they fall.',
      'On an undead foe, the spell deals that much positive energy damage instead. The caster must hit with a melee touch attack, and a Will save halves the damage.',
    ],
    keywords: ['cure light', 'clw', 'heal', 'healing spell', 'cure'],
    see: ['spell.cure-moderate-wounds', 'action.cast', 'rule.undead', 'class.cleric'],
    srd: 'Spells: Cure Light Wounds',
  }),
  spell({
    id: 'spell.cure-moderate-wounds',
    title: 'Cure Moderate Wounds',
    summary: '2nd-level cleric spell. A touch heals 2d8 + caster level (up to +10).',
    body: [
      'Works like Cure Light Wounds but heals 2d8 + the caster level (at most +10).',
      'On an undead foe it deals that much positive energy damage after a hit with a melee touch attack. A Will save halves the damage.',
    ],
    keywords: ['cure moderate', 'cmw', 'big heal'],
    see: ['spell.cure-light-wounds', 'class.cleric'],
    srd: 'Spells: Cure Moderate Wounds',
  }),
  spell({
    id: 'spell.bless',
    title: 'Bless',
    summary: '1st-level cleric and paladin spell. The caster and allies within 50 feet get +1 on attack rolls.',
    body: [
      'The caster and every ally within 50 feet that it can see get a +1 morale bonus on attack rolls and on saving throws against fear.',
      'Bless lasts for the rest of the battle. Morale bonuses do not stack, so a barbarian\'s rage bonus on Will saves replaces it.',
    ],
    keywords: ['blessing', 'blessed', 'morale bonus'],
    see: ['house.bless', 'class.cleric', 'class.paladin'],
    srd: 'Spells: Bless',
  }),
  spell({
    id: 'spell.entangle',
    title: 'Entangle',
    summary: '1st-level ranger spell. Plants grab creatures in a 20-foot radius and hold them fast.',
    body: [
      'Range 400 feet. Plants in a 20-foot-radius spread twist around every creature in the area, friend or foe.',
      'Each creature in the area makes a Reflex save. On a failure the plants hold it: it is entangled and cannot move until it breaks free (DC 20 Strength or DC 20 Escape Artist, a full-round action). The plants try again each round.',
      'Moving through the plants costs 2 squares per square. The spell lasts 1 minute (10 rounds) per caster level.',
    ],
    keywords: ['entangle spell', 'grasping plants', 'vines', 'held by plants'],
    see: ['house.entangle', 'condition.entangled', 'class.ranger', 'spell.web'],
    srd: 'Spells: Entangle',
  }),
  spell({
    id: 'spell.enlarge-person',
    title: 'Enlarge Person',
    summary: '1st-level wizard and sorcerer spell. The caster or an ally grows to Large: 2 x 2 squares and 10-foot reach.',
    body: [
      'Close range: 25 feet + 5 feet per 2 caster levels. One humanoid: the caster or an ally. It takes the whole turn to cast (a full-round action).',
      'The creature becomes Large. It fills 2 x 2 squares and reaches 10 feet, so it threatens squares two away and gets attacks of opportunity on foes that come close.',
      'It gets +2 Strength (+1 on melee attacks and on melee and thrown damage) and -2 Dexterity (-1 AC, -1 on ranged attacks and Reflex saves), and -1 on attack rolls and AC for its size. Its melee weapons and bows deal damage one size larger (1d8 becomes 2d6).',
      'It needs room: the 2 x 2 space must be open ground with no one else in it. The spell lasts 1 minute (10 rounds) per caster level.',
    ],
    keywords: ['enlarge', 'enlarged', 'grow', 'large', 'bigger'],
    see: ['house.enlarge', 'rule.size', 'class.wizard', 'class.sorcerer'],
    srd: 'Spells: Enlarge Person',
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
