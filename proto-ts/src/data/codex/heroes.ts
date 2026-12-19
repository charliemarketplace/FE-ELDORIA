import type { CodexEntry } from '../../rpg/codex';

const cls = (e: Omit<CodexEntry, 'category' | 'locked'>): CodexEntry => ({ ...e, category: 'classes', locked: 'always-open' });
const race = (e: Omit<CodexEntry, 'category' | 'locked'>): CodexEntry => ({ ...e, category: 'races', locked: 'always-open' });

/** The nine classes in src/rpg/types.ts ClassId. Always open: the player builds a party from them. */
export const CLASS_ENTRIES: CodexEntry[] = [
  cls({
    id: 'class.fighter',
    title: 'Fighter',
    summary: 'A trained warrior: the best attack bonus, heavy armor, and the most bonus feats.',
    body: [
      'Fighters wear any armor, use any shield and weapon, and gain a bonus combat feat at 1st level and every even level.',
      'Put a fighter in front. Their high AC and hit points hold a line while others flank or cast.',
    ],
    keywords: ['fighters', 'warrior', 'bonus feats'],
    see: ['action.full-attack', 'rule.flanking'],
    srd: 'Classes: fighter',
  }),
  cls({
    id: 'class.barbarian',
    title: 'Barbarian',
    summary: 'A fierce fighter who rages for extra Strength and Constitution, and moves fast.',
    body: [
      'Barbarians have the biggest hit dice (d12) and +10 feet of speed in light or medium armor.',
      'Rage, a few times a day, gives +4 Strength, +4 Constitution and +2 on Will saves, but -2 AC. Use it from the action bar when the fight starts; the barbarian is fatigued after it ends.',
    ],
    keywords: ['barbarians', 'rage', 'raging'],
    see: ['class.fighter', 'action.rage', 'condition.fatigued'],
    srd: 'Classes: barbarian',
  }),
  cls({
    id: 'class.rogue',
    title: 'Rogue',
    summary: 'A skilled scout who deals sneak attack damage to flanked or helpless foes.',
    body: [
      'Rogues have the most skill points: they find traps, open locks, talk their way out and hide.',
      'In battle, a rogue adds sneak attack dice (1d6 at levels 1 and 2, 2d6 at 3 and 4) against a foe that is flanked, flat-footed or helpless. Work with an ally to flank.',
    ],
    keywords: ['rogues', 'thief', 'scout'],
    see: ['rule.sneak-attack', 'rule.flanking'],
    srd: 'Classes: rogue',
  }),
  cls({
    id: 'class.ranger',
    title: 'Ranger',
    summary: 'A hunter and tracker, strong with a bow or two weapons, with a favored enemy.',
    body: [
      'Rangers track well and pick a favored enemy, a kind of creature they hunt: +2 on weapon damage against it. They pick a second at 5th level and a third at 10th.',
      'Archery rangers gain Rapid Shot at 2nd level. Keep them back and mind the -4 for firing into melee.',
      'From 4th level a ranger with Wisdom 12 or more casts Entangle once a day, and from 8th level Cure Light Wounds too.',
    ],
    keywords: ['rangers', 'archer', 'favored enemy', 'tracker'],
    see: ['rule.range-increment', 'rule.firing-into-melee', 'spell.entangle', 'rule.favored-enemy'],
    srd: 'Classes: ranger',
  }),
  cls({
    id: 'class.cleric',
    title: 'Cleric',
    summary: 'A priest who heals, wears armor, and turns or rebukes undead.',
    body: [
      'Clerics cast divine spells and fight well in medium armor. In battle a cleric casts Bless and Cure Light Wounds, and from 3rd level Cure Moderate Wounds. A Healing domain slot gives one more cure spell at each spell level.',
      'Turn undead lets a cleric drive back or destroy undead like ghouls 3 + Charisma modifier times a day.',
    ],
    keywords: ['clerics', 'priest', 'healer', 'turn undead'],
    see: ['rule.undead', 'monster.ghoul', 'spell.cure-light-wounds', 'spell.bless', 'action.turn-undead'],
    srd: 'Classes: cleric',
  }),
  cls({
    id: 'class.wizard',
    title: 'Wizard',
    summary: 'A scholar of arcane magic who prepares spells from a spellbook.',
    body: [
      'Wizards learn spells from books and choose each morning which to prepare. They know the most spells but have few hit points and no armor.',
      'Keep a wizard behind the front line and cast from where no foe threatens you.',
    ],
    keywords: ['wizards', 'mage', 'spellbook', 'arcane'],
    see: ['action.cast', 'rule.concentration', 'spell.magic-missile'],
    srd: 'Classes: wizard',
  }),
  cls({
    id: 'class.sorcerer',
    title: 'Sorcerer',
    summary: 'A born caster: knows few spells but casts them more often than a wizard.',
    body: [
      'Sorcerers do not prepare spells. They know a short list and can cast any of them until their daily slots run out.',
      'Ilsabet Marrow of the Haterades is a sorcerer: Magic Missile six times a day.',
    ],
    keywords: ['sorcerers', 'sorceress', 'spontaneous caster'],
    see: ['action.cast', 'spell.magic-missile', 'class.wizard'],
    srd: 'Classes: sorcerer',
  }),
  cls({
    id: 'class.bard',
    title: 'Bard',
    summary: 'A performer whose songs aid allies, with arcane spells and many skills.',
    body: [
      'Bards inspire courage (+1 to hit and damage for allies who hear them), know a little of everything, and cast arcane spells in light armor. A bard sings once a day per level.',
      'Tamsin Reyl of the Haterades is a bard who opens fights with Grease.',
    ],
    keywords: ['bards', 'inspire courage', 'performer'],
    see: ['spell.grease', 'person.tamsin', 'action.inspire-courage'],
    srd: 'Classes: bard',
  }),
  cls({
    id: 'class.paladin',
    title: 'Paladin',
    summary: 'A holy warrior: smites evil, heals with a touch, and resists fear and disease.',
    body: [
      'Paladins fight like fighters and add their Charisma to all saving throws from 2nd level.',
      'Once a day (more from 5th level) they can smite evil for extra damage. From 2nd level they heal with lay on hands, and from 4th level they turn undead and cast Bless and Cure Light Wounds. A paladin must stay lawful good.',
    ],
    keywords: ['paladins', 'smite evil', 'lay on hands', 'holy warrior'],
    see: ['class.fighter', 'class.cleric', 'action.smite-evil', 'action.turn-undead', 'action.lay-on-hands'],
    srd: 'Classes: paladin',
  }),
];

/** The seven races in src/rpg/types.ts RaceId. Always open. */
export const RACE_ENTRIES: CodexEntry[] = [
  race({
    id: 'race.human',
    title: 'Human',
    summary: 'Adaptable and ambitious: an extra feat and extra skill points.',
    body: ['Humans get one bonus feat at 1st level and 4 more skill points at 1st level, then 1 more each level. They can take any class as their favored class.'],
    keywords: ['humans', 'mankind'],
    see: ['race.half-elf'],
    srd: 'Races: humans',
  }),
  race({
    id: 'race.dwarf',
    title: 'Dwarf',
    summary: 'Tough and steady: +2 Constitution, -2 Charisma, speed 20 feet even in heavy armor.',
    body: [
      'Dwarves see in the dark, resist poison and spells, and stand firm against being tripped or pushed.',
      'They move 20 feet a turn, but heavy armor never slows them further.',
    ],
    keywords: ['dwarves', 'dwarven', 'darkvision'],
    see: ['action.move'],
    srd: 'Races: dwarves',
  }),
  race({
    id: 'race.elf',
    title: 'Elf',
    summary: 'Graceful and keen-eyed: +2 Dexterity, -2 Constitution, immune to sleep and ghoul paralysis.',
    body: [
      'Elves never need sleep and are immune to magic sleep. They get +2 against enchantment spells and have sharp senses.',
      'A ghoul\'s paralysis does not work on elves.',
    ],
    keywords: ['elves', 'elven'],
    see: ['condition.paralyzed', 'monster.ghoul', 'race.half-elf'],
    srd: 'Races: elves',
  }),
  race({
    id: 'race.gnome',
    title: 'Gnome',
    summary: 'Small and clever: +2 Constitution, -2 Strength, +1 to hit and AC for small size.',
    body: [
      'Gnomes are Small: +1 on attack rolls and +1 AC, but smaller weapons and speed 20 feet.',
      'They have a knack for illusions and a sharp nose for alchemy.',
    ],
    keywords: ['gnomes', 'gnomish'],
    see: ['race.halfling'],
    srd: 'Races: gnomes',
  }),
  race({
    id: 'race.half-elf',
    title: 'Half-elf',
    summary: 'Between two peoples: resistant to sleep, good with people, keen senses.',
    body: ['Half-elves are immune to magic sleep, get +2 against enchantments, and have a gift for diplomacy and gathering news. Unlike elves, they are not immune to ghoul paralysis.'],
    keywords: ['half-elves', 'halfelf', 'half elf'],
    see: ['race.elf', 'race.human'],
    srd: 'Races: half-elves',
  }),
  race({
    id: 'race.half-orc',
    title: 'Half-orc',
    summary: 'Strong and hardy: +2 Strength, -2 Intelligence and Charisma, sees in the dark.',
    body: ['Half-orcs make fine barbarians and fighters. Gorza Redtusk of the Haterades is a half-orc fighter.'],
    keywords: ['half-orcs', 'halforc', 'half orc'],
    see: ['class.barbarian', 'class.fighter', 'person.gorza'],
    srd: 'Races: half-orcs',
  }),
  race({
    id: 'race.halfling',
    title: 'Halfling',
    summary: 'Small and lucky: +2 Dexterity, -2 Strength, +1 on every saving throw.',
    body: [
      'Halflings are Small: +1 on attack rolls and +1 AC, speed 20 feet. They get +1 on all saving throws and +1 with thrown weapons.',
      'Pell Underbough of the Haterades is a halfling rogue who throws flasks of alchemist\'s fire.',
    ],
    keywords: ['halflings'],
    see: ['race.gnome', 'item.alchemists-fire'],
    srd: 'Races: halflings',
  }),
];
