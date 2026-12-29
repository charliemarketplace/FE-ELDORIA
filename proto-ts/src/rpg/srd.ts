/**
 * D&D 3.5e SRD tables for character creation: races, classes, skills, feats, point buy and XP.
 * Rules text is the SRD's (open content), retold in plain words. Pure data: no DOM, no Phaser.
 * Only what the game uses is here; the rest is noted as text so the sheet can show it.
 */
import type { SpellId, SpellKind } from '../rules/units';
import type { Ability, Abilities, ClassId, RaceId } from './types';

export type Size = 'Medium' | 'Small';
export type SaveId = 'fort' | 'ref' | 'will';
export type BabProgression = 'good' | 'average' | 'poor';
export type ArmorKind = 'light' | 'medium' | 'heavy';

export interface RaceDef {
  id: RaceId;
  /** Display name; the battle compares it (ghoul paralysis: immuneRace 'Elf'). */
  name: string;
  adj: Partial<Abilities>;
  size: Size;
  /** Base land speed in feet. */
  speed: number;
  favoredClass: ClassId | 'any';
  vision: string;
  /** Dwarves keep full speed in medium and heavy armor. */
  armorDoesNotSlow?: boolean;
  /** Humans: one extra feat at 1st level, 4 extra skill points at 1st level and 1 more each level. */
  human?: boolean;
  /** Halfling: +1 on all saves. */
  saveBonus?: number;
  /** Racial skill bonuses by skill id. */
  skillBonus: Record<string, number>;
  /** Martial weapons the race knows for free (elves). */
  weapons?: string[];
  traits: string[];
  summary: string;
  inBattle: string;
}

export const RACES: Record<RaceId, RaceDef> = {
  human: {
    id: 'human', name: 'Human', adj: {}, size: 'Medium', speed: 30, favoredClass: 'any', vision: 'Normal', human: true, skillBonus: {},
    traits: ['One extra feat at 1st level', '4 extra skill points at 1st level and 1 more each level'],
    summary: 'Humans are quick to learn and spread everywhere. They have no fixed strengths, so they fit any class.',
    inBattle: 'An extra feat at 1st level. More skill points than anyone.',
  },
  dwarf: {
    id: 'dwarf', name: 'Dwarf', adj: { con: 2, cha: -2 }, size: 'Medium', speed: 20, favoredClass: 'fighter', vision: 'Darkvision 60 ft.',
    armorDoesNotSlow: true, skillBonus: {},
    traits: ['Speed 20 ft., even in medium or heavy armor', 'Darkvision 60 ft.', 'Stability: +4 against being tripped or pushed',
      '+2 on saves against poison, spells and spell-like effects', '+1 to hit orcs and goblinoids', '+4 AC against giants',
      'Stonecunning: +2 Search to notice unusual stonework', '+2 Appraise and Craft for stone and metal items'],
    summary: 'Dwarves are stocky, tough folk from the hills and mines. They are slow but hard to knock down.',
    inBattle: 'More hit points from Con. Heavy armor does not slow them. Sees in the dark.',
  },
  elf: {
    id: 'elf', name: 'Elf', adj: { dex: 2, con: -2 }, size: 'Medium', speed: 30, favoredClass: 'wizard', vision: 'Low-light vision',
    skillBonus: { listen: 2, search: 2, spot: 2 }, weapons: ['longsword', 'rapier', 'longbow', 'shortbow'],
    traits: ['Immune to magic sleep and to ghoul paralysis', '+2 on saves against enchantments', 'Low-light vision',
      'Trained with longsword, rapier, longbow and shortbow', '+2 on Listen, Search and Spot'],
    summary: 'Elves are graceful and long-lived, with sharp senses. They love bows, blades and magic.',
    inBattle: 'Better Dex for AC and bows. A ghoul bite cannot paralyze an elf.',
  },
  gnome: {
    id: 'gnome', name: 'Gnome', adj: { con: 2, str: -2 }, size: 'Small', speed: 20, favoredClass: 'bard', vision: 'Low-light vision',
    skillBonus: { listen: 2, hide: 4 },
    traits: ['Small: +1 AC, +1 to hit, +4 on Hide', 'Low-light vision', '+2 on saves against illusions', '+1 to hit kobolds and goblinoids',
      '+4 AC against giants', '+2 on Listen'],
    summary: 'Gnomes are small, curious tinkerers and tricksters with a knack for illusion.',
    inBattle: 'Small size: +1 AC and +1 to hit, but smaller weapon dice and 20 ft. speed.',
  },
  halfElf: {
    id: 'halfElf', name: 'Half-Elf', adj: {}, size: 'Medium', speed: 30, favoredClass: 'any', vision: 'Low-light vision',
    skillBonus: { listen: 1, search: 1, spot: 1, diplomacy: 2, gatherInformation: 2 },
    traits: ['Immune to magic sleep', '+2 on saves against enchantments', 'Low-light vision', '+1 on Listen, Search and Spot',
      '+2 on Diplomacy and Gather Information'],
    summary: 'Half-elves live between two peoples. They are good talkers and fit any class.',
    inBattle: 'No ability changes. Good at talking, not immune to ghoul paralysis.',
  },
  halfOrc: {
    id: 'halfOrc', name: 'Half-Orc', adj: { str: 2, int: -2, cha: -2 }, size: 'Medium', speed: 30, favoredClass: 'barbarian',
    vision: 'Darkvision 60 ft.', skillBonus: {},
    traits: ['Darkvision 60 ft.', '+2 Str, -2 Int, -2 Cha'],
    summary: 'Half-orcs are strong and fierce. Many people distrust them, so they learn to stand alone.',
    inBattle: 'The best Str for big weapons. Sees in the dark.',
  },
  halfling: {
    id: 'halfling', name: 'Halfling', adj: { dex: 2, str: -2 }, size: 'Small', speed: 20, favoredClass: 'rogue', vision: 'Normal',
    saveBonus: 1, skillBonus: { climb: 2, jump: 2, listen: 2, moveSilently: 2, hide: 4 },
    traits: ['Small: +1 AC, +1 to hit, +4 on Hide', '+1 on all saves', '+2 on saves against fear', '+1 to hit with thrown weapons and slings',
      '+2 on Climb, Jump, Listen and Move Silently'],
    summary: 'Halflings are small, nimble and brave. They make fine scouts, thieves and slingers.',
    inBattle: 'Small size: +1 AC and +1 to hit, better Dex and saves. Slower and hits softer.',
  },
};

export interface ClassDef {
  id: ClassId;
  name: string;
  hitDie: number;
  bab: BabProgression;
  goodSaves: SaveId[];
  skillPoints: number;
  classSkills: string[];
  armor: ArmorKind[];
  shields: boolean;
  /** 'simple' or 'martial' (martial includes simple), plus named extra weapons. */
  weaponGroup: 'simple' | 'martial';
  extraWeapons: string[];
  /** Ability for spell DCs and bonus spells. */
  castingAbility?: Ability;
  /** Class features by level (1-10), in plain words. */
  features: Record<number, string[]>;
  /** Abilities that matter most, for the suggestions. */
  keyAbilities: Ability[];
  summary: string;
  inBattle: string;
}

const PRIEST_FEATURES = { 1: ['Turn undead: 3 + Cha modifier times a day, drive undead away or destroy weak ones', 'Two domains'] };

export const CLASSES: Record<ClassId, ClassDef> = {
  barbarian: {
    id: 'barbarian', name: 'Barbarian', hitDie: 12, bab: 'good', goodSaves: ['fort'], skillPoints: 4,
    classSkills: ['climb', 'handleAnimal', 'intimidate', 'jump', 'listen', 'ride', 'survival', 'swim'],
    armor: ['light', 'medium'], shields: true, weaponGroup: 'martial', extraWeapons: [],
    features: {
      1: ['Fast movement: +10 ft. speed when not in heavy armor', 'Rage 1/day: +4 Str and Con, +2 Will, -2 AC, then fatigued'],
      2: ['Uncanny dodge: keeps Dex to AC when caught flat-footed'], 3: ['Trap sense +1'], 4: ['Rage 2/day'],
      5: ['Improved uncanny dodge: cannot be flanked by most foes'], 6: ['Trap sense +2'], 7: ['Damage reduction 1/-'], 8: ['Rage 3/day'],
      9: ['Trap sense +3'], 10: ['Damage reduction 2/-'],
    },
    keyAbilities: ['str', 'con', 'dex'],
    summary: 'A wild warrior who fights on fury and toughness. Barbarians hit hard and run fast.',
    inBattle: 'The most hit points (d12) and a fast 40 ft. speed. Swings a big two-handed weapon.',
  },
  bard: {
    id: 'bard', name: 'Bard', hitDie: 6, bab: 'average', goodSaves: ['ref', 'will'], skillPoints: 6,
    classSkills: ['appraise', 'balance', 'bluff', 'climb', 'concentration', 'decipherScript', 'diplomacy', 'disguise', 'escapeArtist',
      'gatherInformation', 'hide', 'jump', 'knowledgeArcana', 'knowledgeHistory', 'knowledgeLocal', 'listen', 'moveSilently', 'perform',
      'senseMotive', 'sleightOfHand', 'spellcraft', 'swim', 'tumble', 'useMagicDevice'],
    armor: ['light'], shields: true, weaponGroup: 'simple', extraWeapons: ['longsword', 'rapier', 'shortSword', 'shortbow'], castingAbility: 'cha',
    features: {
      1: ['Bardic music: level times a day; in battle, inspire courage gives allies +1 on attack and damage (other songs not in battles yet)', 'Bardic knowledge', 'Spells: only 0-level at 1st level'],
      2: ['First 1st-level spells: Grease'], 3: ['Inspire competence'], 6: ['Suggestion'], 8: ['Inspire courage +2', '3rd-level spells: Cure Serious Wounds (Cha 16 gives one at 7th)'], 9: ['Inspire greatness'],
    },
    keyAbilities: ['cha', 'dex', 'con'],
    summary: 'A singer and storyteller who knows a little of everything and casts arcane spells through music.',
    inBattle: 'Casts Grease from 2nd level to knock foes down. Light armor and a rapier.',
  },
  cleric: {
    id: 'cleric', name: 'Cleric', hitDie: 8, bab: 'average', goodSaves: ['fort', 'will'], skillPoints: 2,
    classSkills: ['concentration', 'diplomacy', 'heal', 'knowledgeArcana', 'knowledgeHistory', 'knowledgeReligion', 'knowledgePlanes', 'spellcraft'],
    armor: ['light', 'medium', 'heavy'], shields: true, weaponGroup: 'simple', extraWeapons: [], castingAbility: 'wis',
    features: {
      ...PRIEST_FEATURES, 1: [...PRIEST_FEATURES[1], 'Divine spells: Cure Light Wounds and Bless'], 3: ['2nd-level spells: Cure Moderate Wounds'], 5: ['3rd-level spells: Cure Serious Wounds and Searing Light'],
    },
    keyAbilities: ['wis', 'con', 'str'],
    summary: 'A priest who serves a god with mace and prayer. Clerics heal, guard and turn back the undead.',
    inBattle: 'Heavy armor and a shield. Heals allies with cure spells, blesses them, and turns undead.',
  },
  fighter: {
    id: 'fighter', name: 'Fighter', hitDie: 10, bab: 'good', goodSaves: ['fort'], skillPoints: 2,
    classSkills: ['climb', 'handleAnimal', 'intimidate', 'jump', 'ride', 'swim'],
    armor: ['light', 'medium', 'heavy'], shields: true, weaponGroup: 'martial', extraWeapons: [],
    features: { 1: ['Bonus combat feat'], 2: ['Bonus combat feat'], 4: ['Bonus combat feat'], 6: ['Bonus combat feat'], 8: ['Bonus combat feat'], 10: ['Bonus combat feat'] },
    keyAbilities: ['str', 'con', 'dex'],
    summary: 'A trained soldier who masters weapons and armor. Fighters get the most feats.',
    inBattle: 'Best armor, many combat feats and a steady d10 hit die. Holds the front line.',
  },
  paladin: {
    id: 'paladin', name: 'Paladin', hitDie: 10, bab: 'good', goodSaves: ['fort'], skillPoints: 2,
    classSkills: ['concentration', 'diplomacy', 'handleAnimal', 'heal', 'knowledgeNobility', 'knowledgeReligion', 'ride', 'senseMotive'],
    armor: ['light', 'medium', 'heavy'], shields: true, weaponGroup: 'martial', extraWeapons: [], castingAbility: 'wis',
    features: {
      1: ['Aura of good', 'Detect evil', 'Smite evil 1/day: add Cha to hit and level to damage against an evil foe'],
      2: ['Divine grace: adds Cha bonus to all saves', 'Lay on hands: heals level x Cha bonus hit points a day, by touch (hurts undead)'], 3: ['Aura of courage: immune to fear', 'Divine health'],
      4: ['Turn undead as a cleric of 3 levels lower', 'Paladin spells: Cure Light Wounds and Bless (Wis 12 for the first one)'], 5: ['Smite evil 2/day', 'Special mount'], 6: ['Remove disease 1/week'],
      9: ['Remove disease 2/week'], 10: ['Smite evil 3/day'],
    },
    keyAbilities: ['str', 'cha', 'con'],
    summary: 'A holy knight sworn to a strict code. Paladins smite evil and shrug off curses.',
    inBattle: 'Heavy armor like a fighter. From 2nd level, Cha adds to every save.',
  },
  ranger: {
    id: 'ranger', name: 'Ranger', hitDie: 8, bab: 'good', goodSaves: ['fort', 'ref'], skillPoints: 6,
    classSkills: ['climb', 'concentration', 'handleAnimal', 'heal', 'hide', 'jump', 'knowledgeDungeoneering', 'knowledgeGeography',
      'knowledgeNature', 'listen', 'moveSilently', 'ride', 'search', 'spot', 'survival', 'swim', 'useRope'],
    armor: ['light'], shields: true, weaponGroup: 'martial', extraWeapons: [], castingAbility: 'wis',
    features: {
      1: ['Favored enemy: +2 damage against one kind of foe', 'Track', 'Wild empathy'],
      2: ['Archery style: Rapid Shot (two arrows in a full attack, each at -2)'], 3: ['Endurance'],
      4: ['Animal companion', 'Ranger spells: Entangle (Wis 12 for the first one)'],
      5: ['Second favored enemy; +2 more against one of them'], 6: ['Archery style: Manyshot'], 7: ['Woodland stride'], 8: ['Swift tracker', '2nd-level ranger spells: Cure Light Wounds'], 9: ['Evasion'], 10: ['Third favored enemy; +2 more against one of them'],
    },
    keyAbilities: ['dex', 'str', 'wis'],
    summary: 'A hunter and tracker of the wild. Rangers shoot well and know their foes.',
    inBattle: 'A longbow with Rapid Shot from 2nd level. Good Fort and Reflex saves.',
  },
  rogue: {
    id: 'rogue', name: 'Rogue', hitDie: 6, bab: 'average', goodSaves: ['ref'], skillPoints: 8,
    classSkills: ['appraise', 'balance', 'bluff', 'climb', 'decipherScript', 'diplomacy', 'disableDevice', 'disguise', 'escapeArtist',
      'forgery', 'gatherInformation', 'hide', 'intimidate', 'jump', 'knowledgeLocal', 'listen', 'moveSilently', 'openLock', 'perform',
      'search', 'senseMotive', 'sleightOfHand', 'spot', 'swim', 'tumble', 'useMagicDevice', 'useRope'],
    armor: ['light'], shields: false, weaponGroup: 'simple', extraWeapons: ['rapier', 'shortSword', 'shortbow'],
    features: {
      1: ['Sneak attack +1d6 when flanking or against a foe that cannot defend', 'Trapfinding'], 2: ['Evasion'], 3: ['Sneak attack +2d6', 'Trap sense +1'],
      4: ['Uncanny dodge: keeps Dex to AC when caught flat-footed'], 5: ['Sneak attack +3d6'], 7: ['Sneak attack +4d6'], 9: ['Sneak attack +5d6'],
      10: ['Special ability'],
    },
    keyAbilities: ['dex', 'int', 'con'],
    summary: 'A sneak, scout and expert. Rogues find traps, open locks and strike where it hurts.',
    inBattle: 'Sneak attack adds extra dice when you flank a foe with a friend. Undead are immune.',
  },
  sorcerer: {
    id: 'sorcerer', name: 'Sorcerer', hitDie: 4, bab: 'poor', goodSaves: ['will'], skillPoints: 2,
    classSkills: ['bluff', 'concentration', 'knowledgeArcana', 'spellcraft'],
    armor: [], shields: false, weaponGroup: 'simple', extraWeapons: [], castingAbility: 'cha',
    features: { 1: ['Arcane spells from birth: Magic Missile, Grease and Enlarge Person (with four 1st-level slots)', 'Familiar'], 4: ["2nd-level spells: Melf's Acid Arrow"], 6: ['3rd-level spells: Fireball and Lightning Bolt'] },
    keyAbilities: ['cha', 'dex', 'con'],
    summary: 'A born spellcaster whose magic comes from the blood. Sorcerers know few spells but cast them often.',
    inBattle: "The most Magic Missiles a day. Melf's Acid Arrow from 4th level, Fireball and Lightning Bolt from 6th. Very few hit points.",
  },
  wizard: {
    id: 'wizard', name: 'Wizard', hitDie: 4, bab: 'poor', goodSaves: ['will'], skillPoints: 2,
    classSkills: ['concentration', 'decipherScript', 'knowledgeArcana', 'knowledgeDungeoneering', 'knowledgeHistory', 'knowledgeNature',
      'knowledgePlanes', 'knowledgeReligion', 'spellcraft'],
    armor: [], shields: false, weaponGroup: 'simple', extraWeapons: [], castingAbility: 'int',
    features: { 1: ['Spellbook: Magic Missile, Grease and Enlarge Person (with four 1st-level slots)', 'Scribe Scroll', 'Familiar'], 3: ["2nd-level spells: Melf's Acid Arrow"], 5: ['Bonus feat', '3rd-level spells: Fireball and Lightning Bolt'], 10: ['Bonus feat'] },
    keyAbilities: ['int', 'dex', 'con'],
    summary: 'A scholar of arcane magic who prepares spells from a book each morning.',
    inBattle: "Magic Missile at 1st level, Grease, Enlarge Person to make an ally Large, Melf's Acid Arrow from 3rd level, Fireball and Lightning Bolt from 5th. Very few hit points.",
  },
};

/**
 * How each class fights, for the fight controls (D-358). SRD 3.5 groups: martial classes cast nothing; wizards and
 * sorcerers are arcane full casters whose spells are their main attack; the cleric is a divine full caster who also
 * fights in melee and casts mostly to heal and bless; the bard is a two-thirds arcane caster who fights and supports;
 * paladins and rangers are half casters (spells from 4th level, caster level half the class level) who fight first.
 * Only the arcane group starts its turn on a damage spell. Every group keeps weapons and spells in one L cycle.
 */
export type FightRole = 'martial' | 'arcane' | 'divine' | 'bard' | 'half';
export const FIGHT_ROLE: Record<ClassId, FightRole> = {
  fighter: 'martial', barbarian: 'martial', rogue: 'martial',
  wizard: 'arcane', sorcerer: 'arcane',
  cleric: 'divine', bard: 'bard',
  paladin: 'half', ranger: 'half',
};

/** The class a unit's label names ("Human Sorcerer 6"), or null for a monster. */
export const classOfLabel = (label: string): ClassId | null =>
  (Object.keys(CLASSES) as ClassId[]).find((id) => new RegExp(`\\b${CLASSES[id].name}\\b`, 'i').test(label)) ?? null;

/** Wizards only know these simple weapons (SRD). */
export const WIZARD_WEAPONS = ['dagger', 'quarterstaff', 'lightCrossbow', 'club', 'heavyCrossbow'];

export interface SkillDef {
  name: string;
  ability: Ability;
  /** Armor check penalty applies. */
  armorPenalty?: boolean;
  /** Only usable with at least one rank. */
  trainedOnly?: boolean;
}

export const SKILLS: Record<string, SkillDef> = {
  appraise: { name: 'Appraise', ability: 'int' },
  balance: { name: 'Balance', ability: 'dex', armorPenalty: true },
  bluff: { name: 'Bluff', ability: 'cha' },
  climb: { name: 'Climb', ability: 'str', armorPenalty: true },
  concentration: { name: 'Concentration', ability: 'con' },
  decipherScript: { name: 'Decipher Script', ability: 'int', trainedOnly: true },
  diplomacy: { name: 'Diplomacy', ability: 'cha' },
  disableDevice: { name: 'Disable Device', ability: 'int', trainedOnly: true },
  disguise: { name: 'Disguise', ability: 'cha' },
  escapeArtist: { name: 'Escape Artist', ability: 'dex', armorPenalty: true },
  forgery: { name: 'Forgery', ability: 'int' },
  gatherInformation: { name: 'Gather Information', ability: 'cha' },
  handleAnimal: { name: 'Handle Animal', ability: 'cha', trainedOnly: true },
  heal: { name: 'Heal', ability: 'wis' },
  hide: { name: 'Hide', ability: 'dex', armorPenalty: true },
  intimidate: { name: 'Intimidate', ability: 'cha' },
  jump: { name: 'Jump', ability: 'str', armorPenalty: true },
  knowledgeArcana: { name: 'Knowledge (arcana)', ability: 'int', trainedOnly: true },
  knowledgeDungeoneering: { name: 'Knowledge (dungeoneering)', ability: 'int', trainedOnly: true },
  knowledgeGeography: { name: 'Knowledge (geography)', ability: 'int', trainedOnly: true },
  knowledgeHistory: { name: 'Knowledge (history)', ability: 'int', trainedOnly: true },
  knowledgeLocal: { name: 'Knowledge (local)', ability: 'int', trainedOnly: true },
  knowledgeNature: { name: 'Knowledge (nature)', ability: 'int', trainedOnly: true },
  knowledgeNobility: { name: 'Knowledge (nobility)', ability: 'int', trainedOnly: true },
  knowledgePlanes: { name: 'Knowledge (the planes)', ability: 'int', trainedOnly: true },
  knowledgeReligion: { name: 'Knowledge (religion)', ability: 'int', trainedOnly: true },
  listen: { name: 'Listen', ability: 'wis' },
  moveSilently: { name: 'Move Silently', ability: 'dex', armorPenalty: true },
  openLock: { name: 'Open Lock', ability: 'dex', trainedOnly: true },
  perform: { name: 'Perform', ability: 'cha' },
  ride: { name: 'Ride', ability: 'dex' },
  search: { name: 'Search', ability: 'int' },
  senseMotive: { name: 'Sense Motive', ability: 'wis' },
  sleightOfHand: { name: 'Sleight of Hand', ability: 'dex', armorPenalty: true, trainedOnly: true },
  spellcraft: { name: 'Spellcraft', ability: 'int', trainedOnly: true },
  spot: { name: 'Spot', ability: 'wis' },
  survival: { name: 'Survival', ability: 'wis' },
  swim: { name: 'Swim', ability: 'str', armorPenalty: true },
  tumble: { name: 'Tumble', ability: 'dex', armorPenalty: true, trainedOnly: true },
  useMagicDevice: { name: 'Use Magic Device', ability: 'cha', trainedOnly: true },
  useRope: { name: 'Use Rope', ability: 'dex' },
};

export interface FeatDef {
  name: string;
  text: string;
  /** Counts as a fighter bonus feat. */
  combat?: boolean;
  req?: { ability?: Ability; min?: number; feat?: string; bab?: number; casterOnly?: boolean; spellLevel?: number; spellKind?: SpellKind };
  /** Weapon Focus and the like: one per weapon, written "Weapon Focus (longsword)". */
  perWeapon?: boolean;
  /** Changes the battle rules (attacks, AC, saves, hit points): the feat list marks these "In battle". */
  inBattle?: boolean;
}

/** The feats a hero can pick here. Names match the battle's feat checks exactly. */
export const FEATS: FeatDef[] = [
  { name: 'Power Attack', text: 'Trade up to your base attack bonus off melee attack rolls for the same on damage (twice with a two-handed weapon). In battle, pick the Power act of a weapon on the action bar.', combat: true, req: { ability: 'str', min: 13 }, inBattle: true },
  { name: 'Cleave', text: 'When you drop a foe in melee, make one free attack on another foe next to you.', combat: true, req: { feat: 'Power Attack' }, inBattle: true },
  { name: 'Dodge', text: '+1 AC.', combat: true, req: { ability: 'dex', min: 13 }, inBattle: true },
  { name: 'Improved Initiative', text: '+4 initiative.', combat: true, inBattle: true },
  { name: 'Toughness', text: '+3 hit points.', inBattle: true },
  { name: 'Weapon Focus', text: '+1 to hit with one kind of weapon.', combat: true, perWeapon: true, req: { bab: 1 }, inBattle: true },
  { name: 'Weapon Finesse', text: 'Use Dex instead of Str to hit with light weapons and the rapier.', combat: true, req: { bab: 1 }, inBattle: true },
  { name: 'Point Blank Shot', text: '+1 to hit and damage with ranged attacks within 30 ft.', combat: true, inBattle: true },
  { name: 'Precise Shot', text: 'No -4 penalty for shooting into melee.', combat: true, req: { feat: 'Point Blank Shot' }, inBattle: true },
  { name: 'Rapid Shot', text: 'One extra arrow or bolt in a full attack; every shot at -2.', combat: true, req: { feat: 'Point Blank Shot', ability: 'dex', min: 13 }, inBattle: true },
  { name: 'Combat Reflexes', text: 'Make extra attacks of opportunity each round, one per point of Dex bonus.', combat: true, inBattle: true },
  { name: 'Combat Casting', text: '+4 on Concentration checks to cast defensively (turn on Avoid AoO next to a foe).', req: { casterOnly: true }, inBattle: true },
  { name: 'Great Fortitude', text: '+2 Fortitude saves.', inBattle: true },
  { name: 'Lightning Reflexes', text: '+2 Reflex saves.', inBattle: true },
  { name: 'Iron Will', text: '+2 Will saves.', inBattle: true },
  { name: 'Alertness', text: '+2 Listen and Spot. Helps field checks such as Spot at the owl nest.' },
  // Reserve feats (D-339): Complete Mage (Fiery Burst, Acidic Splatter, Storm Bolt) and Complete Champion (Touch of
  // Healing). Not SRD: the text is the game's own summary of the rule.
  { name: 'Fiery Burst', text: 'Reserve feat. While you have a fire spell unspent (Fireball), use a standard action for a 5-ft.-radius burst of fire within 30 ft.: 1d6 fire per level of that spell, Reflex half. The spell stays unspent, and it provokes no attack of opportunity. +1 caster level on fire spells.', req: { spellLevel: 2, spellKind: 'fire' }, inBattle: true },
  { name: 'Acidic Splatter', text: "Reserve feat. While you have an acid spell unspent (Melf's Acid Arrow), use a standard action to throw an orb of acid at one foe within 30 ft.: a ranged touch attack for 1d6 acid per level of that spell. The spell stays unspent, and it provokes no attack of opportunity. +1 caster level on acid spells.", req: { spellLevel: 2, spellKind: 'acid' }, inBattle: true },
  { name: 'Storm Bolt', text: 'Reserve feat. While you have an electricity spell unspent (Lightning Bolt), use a standard action to strike one foe within 30 ft. with lightning: 1d6 electricity per level of that spell, Reflex half. The spell stays unspent, and it provokes no attack of opportunity. +1 caster level on electricity spells.', req: { spellLevel: 2, spellKind: 'electricity' }, inBattle: true },
  { name: 'Touch of Healing', text: 'Reserve feat. While you have a healing spell unspent (a Cure spell), use a standard action to heal yourself or an ally you touch 1 hit point per level of that spell, but not above half its hit points. The spell stays unspent, and it provokes no attack of opportunity. +1 caster level on healing spells.', req: { spellLevel: 2, spellKind: 'healing' }, inBattle: true },
];

/**
 * Feats a class gives for free (AUTO_FEATS) that are not in FEATS, so a hero cannot pick them. The text says what
 * each one does in this game (src/rpg/feats.ts, decisions D-307 and D-309).
 */
export const CLASS_FEATS: FeatDef[] = [
  { name: 'Track', text: 'Follow tracks with Survival. Before a field battle where the foes left a trail, this hero reads it: the battle log says which foes come and how many.' },
  { name: 'Endurance', text: '+4 on Constitution checks for long effort: running, forced marches, holding your breath, long swims. Story checks of this kind use it.' },
  { name: 'Scribe Scroll', text: "At a campfire or the inn, write a scroll of a spell you cast (Grease or Melf's Acid Arrow). It costs half the shop price in gold and a little XP." },
];

/** Feats given by a class or race automatically (not counted against picks). */
export const AUTO_FEATS: Partial<Record<ClassId, Record<number, string[]>>> = {
  ranger: { 1: ['Track'], 2: ['Rapid Shot'], 3: ['Endurance'] },
  wizard: { 1: ['Scribe Scroll'] },
};

/** DMG standard point buy: cost of each score from 8 to 18. */
export const POINT_BUY_COST: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 6, 15: 8, 16: 10, 17: 13, 18: 16 };
export const POINT_BUY_BUDGET = 25;

/** SRD XP needed for each level, index 0 = level 1. */
export const XP_TABLE = [0, 1000, 3000, 6000, 10000, 15000, 21000, 28000, 36000, 45000];
export const MAX_LEVEL = XP_TABLE.length;

/** Custom heroes start here to match the battle's balance (the Haterades are level 3). */
export const START_LEVEL = 3;

export function babFor(prog: BabProgression, level: number): number {
  if (prog === 'good') return level;
  if (prog === 'average') return Math.floor((level * 3) / 4);
  return Math.floor(level / 2);
}

export function saveFor(good: boolean, level: number): number {
  return good ? 2 + Math.floor(level / 2) : Math.floor(level / 3);
}

/**
 * SRD spells per day for the battle's spells, before bonus spells, by class level 1..10.
 * null = no spells of that level yet; 0 = only bonus spells from a high ability.
 */
type Slots = Array<number | null>;
/** SRD spells per day by class level (index 0 = level 1). 3rd-level spells added in D-338. */
export const SPELL_SLOTS: Partial<Record<ClassId, { 1: Slots; 2: Slots; 3?: Slots }>> = {
  wizard: { 1: [1, 2, 2, 3, 3, 3, 4, 4, 4, 4], 2: [null, null, 1, 2, 2, 3, 3, 3, 4, 4], 3: [null, null, null, null, 1, 2, 2, 3, 3, 3] },
  sorcerer: { 1: [3, 4, 5, 6, 6, 6, 6, 6, 6, 6], 2: [null, null, null, 3, 4, 5, 6, 6, 6, 6], 3: [null, null, null, null, null, 3, 4, 5, 6, 6] },
  bard: { 1: [null, 0, 1, 2, 3, 3, 3, 3, 3, 3], 2: [null, null, null, 0, 1, 2, 2, 3, 3, 3], 3: [null, null, null, null, null, null, 0, 1, 2, 2] },
  // Cleric slots before the domain slot (DOMAIN_SLOT adds it).
  cleric: { 1: [1, 2, 2, 3, 3, 3, 4, 4, 4, 4], 2: [null, null, 1, 2, 2, 3, 3, 3, 4, 4], 3: [null, null, null, null, 1, 2, 2, 3, 3, 3] },
  paladin: { 1: [null, null, null, 0, 0, 1, 1, 1, 1, 1], 2: [null, null, null, null, null, null, null, 0, 0, 1] },
  ranger: { 1: [null, null, null, 0, 0, 1, 1, 1, 1, 1], 2: [null, null, null, null, null, null, null, 0, 0, 1] },
};

/**
 * Which battle spells each class can use, by spell level (D-295, D-296, D-338). A paladin has no 2nd-level battle
 * spell (Cure Moderate Wounds is 3rd level for paladins). For a ranger, Cure Light Wounds is 2nd level. Melf's Acid
 * Arrow took Web's place (D-338).
 */
export const BATTLE_SPELLS: Partial<Record<ClassId, { 1: SpellId[]; 2: SpellId[]; 3?: SpellId[] }>> = {
  // Enlarge Person (D-333): SRD Sor/Wiz 1. It gets a slot once the caster has four 1st-level slots (castSpells).
  wizard: { 1: ['magicMissile', 'grease', 'enlargePerson'], 2: ['acidArrow'], 3: ['fireball', 'lightningBolt'] },
  sorcerer: { 1: ['magicMissile', 'grease', 'enlargePerson'], 2: ['acidArrow'], 3: ['fireball', 'lightningBolt'] },
  bard: { 1: ['grease'], 2: [], 3: ['cureSeriousWounds'] },
  // Cure Serious Wounds first: the domain slot holds the Healing domain spell (DOMAIN_SLOT).
  cleric: { 1: ['cureLightWounds', 'bless'], 2: ['cureModerateWounds'], 3: ['cureSeriousWounds', 'searingLight'] },
  paladin: { 1: ['cureLightWounds', 'bless'], 2: [] },
  ranger: { 1: ['entangle'], 2: ['cureLightWounds'] },
};

/**
 * SRD: a cleric gets one domain spell a day of each level it can cast. The domains are not chosen here, so the slot
 * holds the Healing domain spell of that level (Cure Light, Moderate or Serious Wounds) (D-295).
 */
export const DOMAIN_SLOT: ClassId[] = ['cleric'];

/** SRD caster level: the class level, but half of it for paladins and rangers. */
export const casterLevel = (cls: ClassId, level: number): number => (cls === 'paladin' || cls === 'ranger' ? Math.floor(level / 2) : level);

/** SRD rage a day: 1 at 1st level, 2 at 4th, 3 at 8th. */
export const rageUses = (level: number): number => 1 + Math.floor(level / 4);
/** SRD smite evil a day: 1 at 1st level, 2 at 5th, 3 at 10th. */
export const smiteUses = (level: number): number => 1 + Math.floor(level / 5);
/** SRD turn undead: a cleric at its level; a paladin from 4th level as a cleric of its level - 3. 0: cannot turn. */
export const turnLevel = (cls: ClassId, level: number): number => (cls === 'cleric' ? level : cls === 'paladin' && level >= 4 ? level - 3 : 0);

/** SRD inspire courage bonus: +1, +2 at 8th level, +3 at 14th, +4 at 20th. */
export const courageBonus = (level: number): number => Math.max(1, 1 + Math.floor((level - 2) / 6));
/** SRD lay on hands a day: paladin level x Cha bonus hit points, from 2nd level, only with a Cha bonus of +1 or more. */
export const layOnHandsPool = (level: number, chaMod: number): number => (level >= 2 && chaMod >= 1 ? level * chaMod : 0);
/** SRD favored enemies: one at 1st level, a second at 5th, a third at 10th, a fourth at 15th, a fifth at 20th. */
export const favoredCount = (level: number): number => (level < 1 ? 0 : 1 + Math.floor(level / 5));

/** SRD bonus spells a day for a spell level from the casting ability modifier. */
export function bonusSpells(mod: number, spellLevel: number): number {
  return mod >= spellLevel ? Math.floor((mod - spellLevel) / 4) + 1 : 0;
}

/** Average gold a new 1st-level hero of each class starts with (SRD dice averages). Shown in the shop as a guide. */
export const STARTING_GOLD: Record<ClassId, number> = {
  barbarian: 100, bard: 100, cleric: 125, fighter: 150, paladin: 150, ranger: 150, rogue: 125, sorcerer: 75, wizard: 75,
};

export const ABILITY_NAMES: Record<Ability, string> = {
  str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma',
};
