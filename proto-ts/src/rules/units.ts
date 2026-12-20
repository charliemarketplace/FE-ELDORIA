import { CritSpec, DiceExpr, parseCrit, parseDice } from './dice';
import { footprint, Pos } from './grid';

export type Side = 'haterades' | 'monsters';
export type CreatureType = 'humanoid' | 'undead' | 'vermin' | 'animal' | 'magicalBeast' | 'giant' | 'elemental' | 'outsider';
/** SRD: undead and elementals have no vital spots, so no critical hits and no sneak attack. */
export const immuneToCrits = (t: { type: CreatureType }): boolean => t.type === 'undead' || t.type === 'elemental';
/** SRD weapon damage types. A weapon may have two ('bludgeoning and piercing', 'piercing or slashing'). */
export type DamageType = 'bludgeoning' | 'piercing' | 'slashing';
export type AttackMode = 'melee' | 'thrown' | 'projectile';

export interface Attack {
  name: string;
  bonus: number;
  dice: DiceExpr;
  dmgMod: number;
  crit: CritSpec;
  mode: AttackMode;
  /** Feet. Ranged attacks only. */
  rangeIncrement?: number;
  /** Ghoul paralysis: Fortitude save or paralyzed. */
  paralysis?: { dc: number; duration: DiceExpr; immuneRace: string };
  /** Crossbows: the one ranged weapon a prone creature can use (SRD Prone). */
  crossbow?: boolean;
  /** Held in two hands: Power Attack adds twice the points to damage (SRD). */
  twoHanded?: boolean;
  /** Power Attack points taken off the attack roll for this one action (set by the battle, never in a def). */
  power?: number;
  /** Smite evil on this one attack: added to the roll and to damage (set by the battle, never in a def). */
  smite?: { hit: number; dmg: number };
  /** SRD damage type, as the weapon table writes it ('slashing', 'bludgeoning and piercing'). For DR x/type. */
  dmgType?: string;
}

export type SpellId = 'grease' | 'web' | 'magicMissile' | 'cureLightWounds' | 'cureModerateWounds' | 'bless' | 'entangle' | 'enlargePerson';

/**
 * SRD size categories the battle runs (D-332). Size changes the space a creature fills and its natural reach. The
 * size modifiers to attack and AC are already in each SRD stat block, so the battle adds none for a creature's own size.
 */
export type Size = 'small' | 'medium' | 'large' | 'huge';
/** SRD space in squares a side: Small and Medium 5 ft. (1 square), Large 10 ft. (2 x 2), Huge 15 ft. (3 x 3). */
export const SIZE_SPACE: Record<Size, number> = { small: 1, medium: 1, large: 2, huge: 3 };
/** SRD natural reach of a tall creature, in feet. A long creature (a wolf, a bear, a crocodile) sets its own reachFt. */
export const SIZE_REACH: Record<Size, number> = { small: 5, medium: 5, large: 10, huge: 15 };
export const SIZE_NAME: Record<Size, string> = { small: 'Small', medium: 'Medium', large: 'Large', huge: 'Huge' };
/** Squares a side of a creature's space. */
export const spaceOf = (u: Pick<UnitDef, 'size'>): number => SIZE_SPACE[u.size ?? 'medium'];
/** A creature's natural reach in feet. */
export const reachOf = (u: Pick<UnitDef, 'size' | 'reachFt'>): number => u.reachFt ?? SIZE_REACH[u.size ?? 'medium'];
/** Every square a creature fills now (its pos is the top-left square of its space). */
export const squaresOf = (u: Pick<Unit, 'pos' | 'size'>): Pos[] => footprint(u.pos, spaceOf(u));

export interface SpellKnown {
  id: SpellId;
  /** Uses left in this battle (spells per day, or scrolls carried). */
  uses: number;
  /** Save DC for spells that allow one. */
  dc: number;
  /** Spell level, for Concentration DCs. */
  level: number;
  /** A scroll: same rules as casting (it provokes) but its own count. */
  scroll?: boolean;
  /** Caster level, for spells whose effect grows with it (cure bonus, Entangle's duration). Unset: 1. */
  cl?: number;
}

/**
 * Class abilities with uses per day (D-296 to D-298). `uses` counts the uses left now: the uses a day less those spent
 * since the last rest (Character.spentSpells, key `ability:<id>`).
 */
export interface RageAbility {
  uses: number;
  /** Barbarian level: rage gives 2 hit points per level (+4 Con). */
  level: number;
  /** Con modifier before the rage: the rage lasts 3 + the new Con modifier rounds. */
  conMod: number;
}
export interface SmiteAbility {
  uses: number;
  /** Paladin level: added to damage. */
  level: number;
  /** Cha bonus (0 when the modifier is not positive): added to the attack roll. */
  cha: number;
}
export interface TurnAbility {
  uses: number;
  /** Effective cleric level (a paladin turns as a cleric of its level - 3). */
  level: number;
  /** Cha modifier: on the turning check and the turning damage. */
  cha: number;
}
/** Paladin lay on hands (D-322): a pool of hit points a day, healed by touch. `uses` counts the hit points left. */
export interface LayOnHandsAbility {
  uses: number;
  /** Paladin level. */
  level: number;
  /** Cha bonus (at least 1, or the paladin has no lay on hands). */
  cha: number;
}
/** Bard bardic music (D-323): uses a day equal to the bard level. In battle the bard sings inspire courage. */
export interface MusicAbility {
  uses: number;
  /** Bard level. */
  level: number;
  /** Inspire courage bonus: +1, +2 at 8th level, +3 at 14th, +4 at 20th. */
  bonus: number;
}
export type AbilityId = 'rage' | 'smite' | 'turnUndead' | 'layOnHands' | 'music';

/**
 * SRD ranger favored enemy kinds (D-324). The SRD list has more kinds (aberration, dragon ...); these are the
 * kinds the game's creatures can be. A humanoid favored enemy names a subtype.
 */
export type FavoredKind =
  | 'undead'
  | 'animal'
  | 'magicalBeast'
  | 'giant'
  | 'vermin'
  | 'elemental'
  | 'outsider'
  | 'goblinoid'
  | 'orc'
  | 'reptilian'
  | 'gnoll'
  | 'human'
  | 'elf'
  | 'dwarf'
  | 'gnome'
  | 'halfling';
export const FAVORED_KINDS: FavoredKind[] = [
  'undead',
  'goblinoid',
  'orc',
  'reptilian',
  'gnoll',
  'animal',
  'magicalBeast',
  'giant',
  'vermin',
  'elemental',
  'outsider',
  'human',
  'elf',
  'dwarf',
  'gnome',
  'halfling',
];
export const FAVORED_LABEL: Record<FavoredKind, string> = {
  undead: 'Undead',
  animal: 'Animals',
  magicalBeast: 'Magical beasts',
  giant: 'Giants',
  vermin: 'Vermin',
  elemental: 'Elementals',
  outsider: 'Outsiders',
  goblinoid: 'Goblinoids (goblins, hobgoblins, bugbears)',
  orc: 'Orcs',
  reptilian: 'Reptilians (kobolds)',
  gnoll: 'Gnolls',
  human: 'Humans',
  elf: 'Elves',
  dwarf: 'Dwarves',
  gnome: 'Gnomes',
  halfling: 'Halflings',
};
/** Short names for the battle panel and the sheet. */
export const FAVORED_SHORT: Record<FavoredKind, string> = {
  undead: 'Undead',
  animal: 'Animals',
  magicalBeast: 'Magical beasts',
  giant: 'Giants',
  vermin: 'Vermin',
  elemental: 'Elementals',
  outsider: 'Outsiders',
  goblinoid: 'Goblinoids',
  orc: 'Orcs',
  reptilian: 'Reptilians',
  gnoll: 'Gnolls',
  human: 'Humans',
  elf: 'Elves',
  dwarf: 'Dwarves',
  gnome: 'Gnomes',
  halfling: 'Halflings',
};
/** SRD humanoid subtypes of the game's races. Half-elves count as elves and half-orcs as orcs (SRD subtypes). */
const SUBTYPE: Record<string, FavoredKind> = {
  kobold: 'reptilian',
  goblin: 'goblinoid',
  hobgoblin: 'goblinoid',
  bugbear: 'goblinoid',
  orc: 'orc',
  'half-orc': 'orc',
  halforc: 'orc',
  gnoll: 'gnoll',
  human: 'human',
  elf: 'elf',
  'half-elf': 'elf',
  halfelf: 'elf',
  dwarf: 'dwarf',
  gnome: 'gnome',
  halfling: 'halfling',
};
/** The favored enemy kinds a creature belongs to: its type, or for a humanoid its subtype (from the race). */
export function favoredKindsOf(u: Pick<UnitDef, 'type' | 'race'>): FavoredKind[] {
  if (u.type !== 'humanoid') return [u.type];
  const sub = SUBTYPE[u.race.toLowerCase()];
  return sub ? [sub] : [];
}
/** The best favored enemy bonus a unit has against a target (0 when none fits). */
export function favoredBonus(u: Pick<UnitDef, 'favoredEnemies'>, target: Pick<UnitDef, 'type' | 'race'>): number {
  if (!u.favoredEnemies?.length) return 0;
  const kinds = favoredKindsOf(target);
  return Math.max(0, ...u.favoredEnemies.filter((f) => kinds.includes(f.kind)).map((f) => f.bonus));
}

export interface UnitDef {
  /** SRD size (D-332). Unset: Medium. Large fills 2 x 2 squares, Huge 3 x 3; pos is the top-left square. */
  size?: Size;
  /** SRD natural reach in feet, when it is not the size's usual reach (a long Large creature reaches 5 ft.). */
  reachFt?: number;
  /** Camp supports (src/rpg/camp.ts supportTable): ally unit id -> attack bonus while that ally stands adjacent. The best one counts. */
  supports?: Record<string, number>;
  id: string;
  name: string;
  short: string;
  side: Side;
  type: CreatureType;
  race: string;
  label: string;
  hp: number;
  ac: number;
  touchAc: number;
  flatFootedAc: number;
  dexMod: number;
  strMod: number;
  init: number;
  speedFt: number;
  fort: number;
  ref: number;
  will: number;
  feats: string[];
  /** Base attack bonus: the most points Power Attack can trade. */
  bab?: number;
  sneakAttack?: DiceExpr;
  /** SRD damage reduction x/-: subtracted from each weapon hit. Energy (fire) and force (Magic Missile) ignore it. */
  damageReduction?: number;
  /** SRD damage reduction x/type (skeleton DR 5/bludgeoning): a weapon of this damage type gets through. Unset: x/-. */
  drBypass?: DamageType;
  /** SRD vulnerability to fire: half again as much fire damage. */
  vulnerableToFire?: boolean;
  /** SRD mummy despair: each foe that sees it makes one Will save or is paralyzed with fear. */
  despair?: { dc: number; duration: DiceExpr };
  attacks: Attack[];
  /** Full-round attack routine when the creature does not move (ghoul: bite and 2 claws). */
  fullAttack?: Attack[];
  /** Concentration skill bonus, for casting when hurt. */
  concentration?: number;
  /** Escape Artist skill bonus, for getting through a web (SRD Web). Left out: the Dex modifier (untrained). */
  escapeArtist?: number;
  spells?: SpellKnown[];
  /** Flasks of alchemist's fire carried. */
  alchemistsFire?: number;
  /** Art slug: public/art/<art>-sprite.png and -portrait.png, made by scripts/import_art.py. */
  art?: string;
  /** AI hint: stand and shoot when it can. */
  prefersRanged?: boolean;
  /** AI hint: hold its ground until a foe comes within this many squares or it is hurt. */
  guardsWithin?: number;
  /** Full hit points when the creature starts hurt (a hero carrying wounds from an earlier fight). Defaults to hp. */
  maxHp?: number;
  /** SRD alignment as two letters ('CE', 'LE', 'N'). Smite evil works only on a foe whose alignment has E (D-299). */
  alignment?: string;
  /** Hit Dice, for turn undead. An undead foe without it counts as 1 HD. */
  hd?: number;
  /** Barbarian rage (D-297). */
  rage?: RageAbility;
  /** Paladin smite evil (D-298). */
  smite?: SmiteAbility;
  /** Cleric or paladin turn undead (D-298). */
  turnUndead?: TurnAbility;
  /** Paladin lay on hands (D-322). */
  layOnHands?: LayOnHandsAbility;
  /** Bard bardic music: inspire courage (D-323). */
  music?: MusicAbility;
  /** Ranger favored enemies, each with its bonus on weapon damage (D-324). */
  favoredEnemies?: { kind: FavoredKind; bonus: number }[];
}

export interface Unit extends UnitDef {
  pos: Pos;
  maxHp: number;
  paralyzedRounds: number;
  down: boolean;
  /** SRD: a creature is flat-footed until its first turn in the battle. No Dex to AC, no attacks of opportunity. */
  flatFooted: boolean;
  prone: boolean;
  /** In a web square (SRD entangled: -2 attack, -4 Dex, half speed). */
  entangled: boolean;
  /** Failed the web save: cannot leave its square. */
  stuck: boolean;
  /** Alchemist's fire: takes 1d6 more fire damage at the start of its next turn. */
  burning: boolean;
  /** Attacks of opportunity made since its last turn began. */
  aooUsed: number;
  /** Ids of creatures whose despair it has already faced (SRD: immune for 24 hours after one save). */
  despairFaced: string[];
  /** Rounds of rage left (0: not raging). Ends at the start of the barbarian's turn when it reaches 0. */
  rageRounds: number;
  /** Hit points the rage added (+2 per level); taken away when the rage ends. */
  rageHp: number;
  /** Raged once in this battle (SRD: once per encounter). */
  raged: boolean;
  /** SRD fatigued after a rage: -2 Str, -2 Dex. Lasts the rest of the battle. */
  fatigued: boolean;
  /** Bless: +1 morale on attack rolls and on saves against fear. Lasts the rest of the battle. */
  blessed: boolean;
  /** Turned undead: rounds left, and who turned it. It flees and makes no attacks. */
  turnedRounds: number;
  turnedBy?: string;
  /** A turned creature that could not flee on its last turn cowers: attacks against it get +2. */
  cowering: boolean;
  /** A bard singing inspire courage. The song goes on while the bard keeps singing (each turn costs no action). */
  singing: boolean;
  /** Inspire courage bonus this creature has now (0: none). Morale: on attack, weapon damage and saves against fear. */
  courage: number;
  /** Rounds the courage lasts after the song stops (SRD: 5). Counts down only once no song holds it. */
  courageRounds: number;
  /** Id of the bard whose song gives the courage now (unset once the song stops). */
  courageBy?: string;
  /**
   * Enlarge Person (D-333): rounds left, and what the creature was before it grew (size, reach, weapon dice), to put
   * back when the spell ends.
   */
  enlarged?: { rounds: number; size?: Size; reachFt?: number; attacks: Attack[]; fullAttack?: Attack[] };
}

/** SRD: an alignment with E is evil. */
export const isEvil = (u: Pick<UnitDef, 'alignment'>): boolean => !!u.alignment && /E$/.test(u.alignment.toUpperCase());

export function makeUnit(def: UnitDef, pos: Pos): Unit {
  return {
    ...def,
    spells: def.spells?.map((s) => ({ ...s })),
    rage: def.rage && { ...def.rage },
    smite: def.smite && { ...def.smite },
    turnUndead: def.turnUndead && { ...def.turnUndead },
    layOnHands: def.layOnHands && { ...def.layOnHands },
    music: def.music && { ...def.music },
    favoredEnemies: def.favoredEnemies?.map((f) => ({ ...f })),
    pos: { ...pos },
    maxHp: def.maxHp ?? def.hp,
    paralyzedRounds: 0,
    down: false,
    flatFooted: true,
    prone: false,
    entangled: false,
    stuck: false,
    burning: false,
    aooUsed: 0,
    despairFaced: [],
    rageRounds: 0,
    rageHp: 0,
    raged: false,
    fatigued: false,
    blessed: false,
    turnedRounds: 0,
    cowering: false,
    singing: false,
    courage: 0,
    courageRounds: 0,
  };
}

/** SRD: one attack of opportunity per round; Combat Reflexes adds the Dex modifier. */
export const aooLimit = (u: UnitDef): number => (u.feats.includes('Combat Reflexes') ? 1 + Math.max(0, u.dexMod) : 1);

/** SRD damage reduction against one weapon attack: none when its damage type gets through (a mace against DR 5/bludgeoning). */
export function drAgainst(target: Pick<UnitDef, 'damageReduction' | 'drBypass'>, a: Pick<Attack, 'dmgType'>): number {
  const dr = target.damageReduction ?? 0;
  if (!dr) return 0;
  return target.drBypass && a.dmgType?.includes(target.drBypass) ? 0 : dr;
}

/** "DR 5/-" or "DR 5/bludgeoning". */
export const drText = (u: Pick<UnitDef, 'damageReduction' | 'drBypass'>): string => `DR ${u.damageReduction ?? 0}/${u.drBypass ?? '-'}`;

/** Damage type of an exported NPC's weapon, by its name (SRD weapon table). */
export function weaponDamageType(name: string): string | undefined {
  const n = name.toLowerCase();
  if (/morningstar/.test(n)) return 'bludgeoning and piercing';
  if (/dagger/.test(n)) return 'piercing or slashing';
  if (/mace|club|sling|staff|hammer|unarmed|slam/.test(n)) return 'bludgeoning';
  if (/sword|axe|scimitar|falchion|sickle|claw|kukri|scythe/.test(n)) return 'slashing';
  if (/bow|javelin|spear|rapier|pick|lance|trident|dart|bite/.test(n)) return 'piercing';
  return undefined;
}

export const hasMelee = (u: UnitDef): boolean => u.attacks.some((a) => a.mode === 'melee');

/** Shape of src/data/haterades-l3.json (exported from roll20/npcs/build.py in dnd-eldoria-story). */
export interface ExportedNpc {
  name: string;
  race: string;
  cls: string;
  level: number;
  hp: number;
  ac: number;
  touch: number;
  flatFooted: number;
  init: number;
  speed: number;
  saves: { fort: number; ref: number; will: number };
  abilities: Record<string, number>;
  sneakAttack: string | null;
  bab?: number;
  feats: string[];
  attacks: Array<{ name: string; bonus: number; dice: string; dmgMod: number; crit: string; mode: AttackMode; rangeIncrement: string | null }>;
}

export const abilityMod = (score: number): number => Math.floor((score - 10) / 2);

/** SRD two-handed melee weapons that the exported stat blocks use. */
const TWO_HANDED = /greataxe|greatsword|greatclub|falchion|glaive|guisarme|halberd|longspear|quarterstaff|scythe|spiked chain|heavy flail|ranseur/i;

export function fromExport(n: ExportedNpc, extra: Partial<UnitDef> = {}): UnitDef {
  const first = n.name.split(' ')[0];
  const feats = [...n.feats];
  // SRD Ranger: the archery combat style at 2nd level counts as the Rapid Shot feat.
  if (n.cls === 'Ranger' && n.level >= 2) feats.push('Rapid Shot');
  return {
    id: first.toLowerCase(),
    name: n.name,
    short: first === 'Brother' ? 'Durgan' : first,
    side: 'haterades',
    type: 'humanoid',
    race: n.race,
    size: /halfling|gnome/i.test(n.race) ? 'small' : undefined, // SRD Small races take one square too (D-332)
    label: `${n.race} ${n.cls} ${n.level}`,
    hp: n.hp,
    ac: n.ac,
    touchAc: n.touch,
    flatFootedAc: n.flatFooted,
    dexMod: abilityMod(n.abilities.dex),
    strMod: abilityMod(n.abilities.str),
    init: n.init,
    speedFt: n.speed,
    fort: n.saves.fort,
    ref: n.saves.ref,
    will: n.saves.will,
    feats,
    bab: n.bab,
    sneakAttack: n.sneakAttack ? parseDice(n.sneakAttack) : undefined,
    attacks: n.attacks.map((a) => ({
      name: a.name,
      bonus: a.bonus,
      dice: parseDice(a.dice),
      dmgMod: a.dmgMod,
      crit: parseCrit(a.crit),
      mode: a.mode,
      rangeIncrement: a.rangeIncrement ? parseInt(a.rangeIncrement, 10) : undefined,
      crossbow: /crossbow/i.test(a.name) || undefined,
      dmgType: weaponDamageType(a.name),
      twoHanded: (a.mode === 'melee' && TWO_HANDED.test(a.name)) || undefined,
    })),
    ...extra,
  };
}
