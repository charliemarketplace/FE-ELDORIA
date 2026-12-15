import { CritSpec, DiceExpr, parseCrit, parseDice } from './dice';
import { Pos } from './grid';

export type Side = 'haterades' | 'monsters';
export type CreatureType = 'humanoid' | 'undead' | 'vermin' | 'animal' | 'magicalBeast' | 'giant';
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
  /** SRD damage type, as the weapon table writes it ('slashing', 'bludgeoning and piercing'). For DR x/type. */
  dmgType?: string;
}

export type SpellId = 'grease' | 'web' | 'magicMissile';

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
}

export interface UnitDef {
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
}

export function makeUnit(def: UnitDef, pos: Pos): Unit {
  return {
    ...def,
    spells: def.spells?.map((s) => ({ ...s })),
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
