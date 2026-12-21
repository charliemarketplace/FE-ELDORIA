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
    id: 'spell.acid-arrow',
    title: "Melf's Acid Arrow",
    summary: '2nd-level wizard and sorcerer spell. An arrow of acid that keeps burning: 2d4 now and 2d4 in later rounds.',
    body: [
      'Range 400 feet. The caster makes a ranged touch attack: d20 + base attack + Dex against the target\'s touch AC. Shooting into melee is -4, as with any ranged attack.',
      'A hit deals 2d4 acid damage. The acid keeps burning for 1 more round for every three caster levels (at most 6): 2d4 more at the start of each of the target\'s turns.',
      'It took the place of Web in this game (D-338).',
    ],
    keywords: ['acid arrow', 'melfs acid arrow', 'acid'],
    see: ['rule.attack-roll', 'action.cast', 'spell.acidic-splatter'],
    srd: "Spells: Melf's Acid Arrow",
  }),
  spell({
    id: 'spell.fireball',
    title: 'Fireball',
    summary: '3rd-level wizard and sorcerer spell. A 20-foot burst of flame: 1d6 fire per caster level, Reflex half.',
    body: [
      'Range 400 feet. The caster picks a point and the fireball bursts there, filling a 20-foot radius. Walls stop it.',
      'Every creature in the area takes 1d6 fire damage per caster level (at most 10d6). A Reflex save halves it. Allies in the area are hit too.',
      'The fire lights undergrowth and wooden bridges in the area. A rogue with evasion takes no damage on a successful save.',
    ],
    keywords: ['fire ball', 'fireballs', 'burst of flame'],
    see: ['house.fire', 'rule.saving-throw', 'spell.fiery-burst'],
    srd: 'Spells: Fireball',
  }),
  spell({
    id: 'spell.lightning-bolt',
    title: 'Lightning Bolt',
    summary: '3rd-level wizard and sorcerer spell. A 120-foot line of lightning: 1d6 electricity per caster level, Reflex half.',
    body: [
      'The bolt starts at the caster and runs 120 feet in a straight line through the square the caster picks, until a wall or closed door stops it.',
      'Every creature the line passes through takes 1d6 electricity damage per caster level (at most 10d6). A Reflex save halves it. Allies on the line are hit too.',
      'It lights undergrowth and wooden bridges on its path. A rogue with evasion takes no damage on a successful save.',
    ],
    keywords: ['lightning', 'bolt', 'electricity'],
    see: ['rule.saving-throw', 'spell.storm-bolt'],
    srd: 'Spells: Lightning Bolt',
  }),
  spell({
    id: 'spell.searing-light',
    title: 'Searing Light',
    summary: '3rd-level cleric spell. A ray of sunlight: 1d8 per two caster levels, far more against undead.',
    body: [
      'Range 100 feet + 10 feet per caster level. The cleric makes a ranged touch attack: d20 + base attack + Dex against touch AC.',
      'A hit deals 1d8 damage per two caster levels (at most 5d8). An undead creature takes 1d6 per caster level instead (at most 10d6).',
    ],
    keywords: ['searing', 'ray of light', 'sunlight'],
    see: ['rule.attack-roll', 'rule.undead', 'class.cleric'],
    srd: 'Spells: Searing Light',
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
    id: 'spell.cure-serious-wounds',
    title: 'Cure Serious Wounds',
    summary: '3rd-level cleric and bard spell. A touch heals 3d8 + caster level (up to +15).',
    body: [
      'Works like Cure Light Wounds: the caster heals itself or an ally next to it, never above full hit points.',
      'It heals 3d8 + the caster level (at most +15). On an undead foe it deals that much positive energy damage after a melee touch attack, Will save for half.',
    ],
    keywords: ['cure serious', 'csw', 'heal'],
    see: ['spell.cure-light-wounds', 'spell.touch-of-healing', 'class.cleric'],
    srd: 'Spells: Cure Serious Wounds',
  }),
  spell({
    id: 'spell.fiery-burst',
    title: 'Fiery Burst (reserve feat)',
    summary: 'Reserve feat. With a fire spell unspent, a 5-foot burst of fire within 30 feet: 1d6 per level of that spell, Reflex half.',
    body: [
      'A reserve feat lets a caster draw a small effect from a spell held ready without spending it. Fiery Burst needs an unspent fire spell (Fireball).',
      'As a standard action, pick a point within 30 feet: a 5-foot-radius burst (the 4 squares around that corner) deals 1d6 fire per level of the highest fire spell held. A Reflex save halves it.',
      'It is a supernatural ability: no attack of opportunity and no Concentration check. The feat also adds +1 caster level to fire spells.',
      'From Complete Mage, not the SRD. The text here is the game\'s own summary.',
    ],
    keywords: ['fiery burst', 'reserve feat', 'reserve'],
    see: ['spell.fireball', 'spell.acidic-splatter', 'spell.storm-bolt', 'spell.touch-of-healing'],
  }),
  spell({
    id: 'spell.acidic-splatter',
    title: 'Acidic Splatter (reserve feat)',
    summary: "Reserve feat. With an acid spell unspent, an orb of acid at a foe within 30 feet: ranged touch, 1d6 per level of that spell.",
    body: [
      "Acidic Splatter needs an unspent acid spell (Melf's Acid Arrow). As a standard action, make a ranged touch attack on one foe within 30 feet.",
      'A hit deals 1d6 acid per level of the highest acid spell held. The spell stays unspent.',
      'It is a supernatural ability: no attack of opportunity and no Concentration check. The feat also adds +1 caster level to acid spells.',
      'From Complete Mage, not the SRD. The text here is the game\'s own summary.',
    ],
    keywords: ['acidic splatter', 'reserve feat'],
    see: ['spell.acid-arrow', 'spell.fiery-burst'],
  }),
  spell({
    id: 'spell.storm-bolt',
    title: 'Storm Bolt (reserve feat)',
    summary: 'Reserve feat. With an electricity spell unspent, lightning at a foe within 30 feet: 1d6 per level of that spell, Reflex half.',
    body: [
      'Storm Bolt needs an unspent electricity spell (Lightning Bolt). As a standard action, strike one foe within 30 feet.',
      'It deals 1d6 electricity per level of the highest electricity spell held. A Reflex save halves it. The spell stays unspent.',
      'It is a supernatural ability: no attack of opportunity and no Concentration check. The feat also adds +1 caster level to electricity spells.',
      'From Complete Mage, not the SRD. The text here is the game\'s own summary.',
    ],
    keywords: ['storm bolt', 'reserve feat'],
    see: ['spell.lightning-bolt', 'spell.fiery-burst'],
  }),
  spell({
    id: 'spell.touch-of-healing',
    title: 'Touch of Healing (reserve feat)',
    summary: 'Reserve feat. With a healing spell unspent, a touch heals 1 hit point per level of that spell, up to half hit points.',
    body: [
      'Touch of Healing needs an unspent healing spell (a Cure spell). As a standard action, touch yourself or an ally next to you.',
      'It heals 1 hit point per level of the highest healing spell held, but never above half the target\'s full hit points. The spell stays unspent.',
      'It is a supernatural ability: no attack of opportunity. The feat also adds +1 caster level to healing spells.',
      'From Complete Champion, not the SRD. The text here is the game\'s own summary.',
    ],
    keywords: ['touch of healing', 'reserve feat'],
    see: ['spell.cure-light-wounds', 'spell.cure-serious-wounds', 'spell.fiery-burst'],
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
    see: ['house.entangle', 'condition.entangled', 'class.ranger', 'spell.grease'],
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
      'If the target square can burn (undergrowth, a wooden bridge), it catches fire. A miss still lands in the target square and splashes.',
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
