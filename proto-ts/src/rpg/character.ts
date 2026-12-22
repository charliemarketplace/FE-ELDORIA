/**
 * Heroes: point buy, rolled scores, the derived 3.5e sheet, level-up, and the hand-off to the battle (UnitDef).
 * Pure TypeScript: no DOM, no Phaser. Rules are the D&D 3.5e SRD; see src/rpg/srd.ts for the tables.
 */
import exported from '../data/haterades-l3.json';
import casters from '../data/haterades-l3-casters.json';
import { HATERADES } from '../data/roster';
import { parseCrit, parseDice } from '../rules/dice';
import { Rng } from '../rules/rng';
import { FAVORED_KINDS, POTIONS, RESERVE, SPELL_KIND, type PotionId, type ReserveId, type AbilityId, type Attack, type AttackMode, type ExportedNpc, type FavoredKind, type LayOnHandsAbility, type MusicAbility, type RageAbility, type SmiteAbility, type SpellId, type SpellKnown, type TurnAbility, type UnitDef } from '../rules/units';
import { armor as armorDef, ITEMS, POTION_IDS, SCROLL_IDS, SCROLLS, scrollDc, shield as shieldDef, smallDamage, STARTING_KITS, weapon as weaponDef, type ItemDef, type WeaponDef } from './items';
import type { Session } from './session';
import {
  AUTO_FEATS, babFor, BATTLE_SPELLS, bonusSpells, casterLevel, CLASS_FEATS, CLASSES, courageBonus, favoredCount, layOnHandsPool, DOMAIN_SLOT, FEATS, MAX_LEVEL, POINT_BUY_BUDGET,
  POINT_BUY_COST, RACES, rageUses, saveFor, SKILLS, smiteUses, SPELL_SLOTS, START_LEVEL, turnLevel, WIZARD_WEAPONS, XP_TABLE, type ClassDef,
  type FeatDef, type RaceDef, type SaveId, type Size,
} from './srd';
import { ABILITIES, type Abilities, type Ability, type Character, type ClassId, type Equipment, type Look, type Party, type PartyRole, type RaceId, type WeaponRunes } from './types';
import { runedName, runesFor } from './runes';

export const abilityMod = (score: number): number => Math.floor((score - 10) / 2);

// ------------------------------------------------------------------ scores

/** DMG point-buy cost of six base scores; Infinity when a score is outside 8..18. */
export function pointBuyCost(base: Abilities): number {
  let total = 0;
  for (const k of ABILITIES) {
    const c = POINT_BUY_COST[base[k]];
    if (c === undefined) return Infinity;
    total += c;
  }
  return total;
}

export const validPointBuy = (base: Abilities): boolean => pointBuyCost(base) <= POINT_BUY_BUDGET;

/** SRD 4d6, drop the lowest die, six times. Scores come back in roll order; the player assigns them. */
export function rollAbilities(d6: () => number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 6; i++) {
    const dice = [d6(), d6(), d6(), d6()].sort((x, y) => x - y);
    out.push(dice[1] + dice[2] + dice[3]);
  }
  return out;
}

/** A d6 from the run's seed. Each roll uses a new roll index, like Session.d20, so saves replay the same dice. */
export function sessionD6(session: Session): () => number {
  return () => {
    const r = new Rng((session.state.seed ^ Math.imul(session.state.rolls + 1, 0x27d4eb2f)) >>> 0);
    session.state.rolls += 1;
    return r.die(6);
  };
}

/** Scores after racial changes. */
export function racialScores(c: Pick<Character, 'base' | 'race'>): Abilities {
  const adj = RACES[c.race].adj;
  const out = { ...c.base };
  for (const k of ABILITIES) out[k] += adj[k] ?? 0;
  return out;
}

export const xpForLevel = (level: number): number => XP_TABLE[Math.min(Math.max(level, 1), MAX_LEVEL) - 1];
export const canLevelUp = (c: Character): boolean => c.level < MAX_LEVEL && c.xp >= xpForLevel(c.level + 1);

// ------------------------------------------------------------------ proficiency

export const raceName = (r: RaceId): string => RACES[r].name;
export const className = (c: ClassId): string => CLASSES[c].name;
export const labelOf = (c: Pick<Character, 'race' | 'cls' | 'level'>): string => `${raceName(c.race)} ${className(c.cls)} ${c.level}`;
const plural = (c: ClassId): string => `${className(c)}s`;

/** Why this hero cannot use the item, or null when it can. */
export function proficiencyProblem(c: Pick<Character, 'cls' | 'race'>, it: ItemDef): string | null {
  const cls = CLASSES[c.cls];
  if (it.kind === 'armor') {
    if (!cls.armor.includes(it.armor)) return `${plural(c.cls)} are not trained in ${it.armor} armor, so they cannot wear ${it.name.toLowerCase()}.`;
    return null;
  }
  if (it.kind === 'shield') {
    if (!cls.shields) return `${plural(c.cls)} are not trained with shields.`;
    return null;
  }
  if (it.kind === 'weapon') {
    if (RACES[c.race].weapons?.includes(it.id)) return null;
    if (c.cls === 'wizard') return WIZARD_WEAPONS.includes(it.id) ? null : `Wizards are not trained with the ${it.name.toLowerCase()}. They use a dagger, club, quarterstaff or crossbow.`;
    if (cls.extraWeapons.includes(it.id)) return null;
    if (it.category === 'simple') return null;
    if (it.category === 'martial' && cls.weaponGroup === 'martial') return null;
    return `${plural(c.cls)} are not trained with the ${it.name.toLowerCase()}.`;
  }
  return null;
}

// ------------------------------------------------------------------ skills and feats

export const isClassSkill = (cls: ClassId, skill: string): boolean => CLASSES[cls].classSkills.includes(skill);

/** Ability increases taken at levels 4 and 8, in order (index 0 = level 4). Not in types.ts yet (see notes); old saves lack it. */
export interface IncreaseHistory {
  increases?: Ability[];
}
export const increasesOf = (c: object): Ability[] | undefined => (c as IncreaseHistory).increases;

type SkillShell = Pick<Character, 'cls' | 'race' | 'level' | 'base'> & IncreaseHistory;

/** The racial Int score the hero had at a given level. Without a history, today's score (old saves). */
export function intAtLevel(c: SkillShell, level: number): number {
  const now = racialScores(c).int;
  const inc = increasesOf(c);
  if (!inc) return now;
  return now - inc.filter((a, i) => a === 'int' && 4 * (i + 1) > level).length;
}

/** Skill points gained at one level: class + Int (min 1), times 4 at 1st level; humans +1 a level (+4 at 1st). */
export function skillPointsAtLevel(c: SkillShell, level: number): number {
  const per = Math.max(1, CLASSES[c.cls].skillPoints + abilityMod(intAtLevel(c, level))) + (RACES[c.race].human ? 1 : 0);
  return level === 1 ? per * 4 : per;
}

/**
 * Skill points over all levels. SRD: a higher Int raises the points of the level it is gained at and later levels only,
 * so each level uses the Int it had (needs the increase history; old saves use today's Int for every level).
 */
export function skillPointsTotal(c: SkillShell): number {
  let n = 0;
  for (let l = 1; l <= c.level; l++) n += skillPointsAtLevel(c, l);
  return n;
}

/** Points spent: a class-skill rank costs 1, a cross-class rank costs 2 (half ranks allowed). */
export function skillPointsSpent(c: Pick<Character, 'cls' | 'ranks'>): number {
  let n = 0;
  for (const [k, r] of Object.entries(c.ranks)) n += isClassSkill(c.cls, k) ? r : r * 2;
  return n;
}

export const maxRanks = (cls: ClassId, level: number, skill: string): number => (isClassSkill(cls, skill) ? level + 3 : (level + 3) / 2);

/** How many feats the hero may pick by its level: general at 1, 3, 6, 9, humans +1, fighter bonus feats, wizard bonus at 5 and 10. */
export function featPicks(c: Pick<Character, 'cls' | 'race' | 'level'>): { general: number; combat: number } {
  let general = 1 + Math.floor(c.level / 3) + (RACES[c.race].human ? 1 : 0);
  let combat = 0;
  if (c.cls === 'fighter') combat = [1, 2, 4, 6, 8, 10].filter((l) => l <= c.level).length;
  // SRD wizard bonus feats are metamagic or item creation; none of those exist here yet, so they count as general picks.
  if (c.cls === 'wizard') general += [5, 10].filter((l) => l <= c.level).length;
  return { general, combat };
}

/** Feats granted by the class at this level (Track, Rapid Shot for archery rangers, Scribe Scroll ...). */
export function autoFeats(cls: ClassId, level: number): string[] {
  const out: string[] = [];
  for (const [l, feats] of Object.entries(AUTO_FEATS[cls] ?? {})) if (Number(l) <= level) out.push(...feats);
  return out;
}

export const featBase = (name: string): string => name.replace(/\s*\(.*\)$/, '');
export const featDef = (name: string): FeatDef | undefined => FEATS.find((f) => f.name === featBase(name));

/** What a feat does, in plain words: picked feats (FEATS), class feats (CLASS_FEATS), and the weapon of a per-weapon feat. */
export function featText(name: string): string {
  const f = featDef(name) ?? CLASS_FEATS.find((x) => x.name === name);
  if (!f) return '';
  const w = /\((.+)\)$/.exec(name)?.[1];
  return f.perWeapon && w ? f.text.replace('one kind of weapon', `the ${w}`) : f.text;
}

/**
 * Weapons a per-weapon feat (Weapon Focus) can name for this hero, as feat names write them (lower case): the equipped
 * melee and ranged weapons first, then `extra` item ids (the party bag) the hero is trained with.
 */
export function focusWeapons(c: Pick<Character, 'cls' | 'race' | 'equipment'>, extra: string[] = []): string[] {
  const ids = [c.equipment.weapon, c.equipment.ranged, ...extra].filter((id): id is string => !!id);
  const out: string[] = [];
  for (const id of ids) {
    const it = ITEMS[id];
    if (!it || it.kind !== 'weapon' || proficiencyProblem(c, it)) continue;
    const n = it.name.toLowerCase();
    if (!out.includes(n)) out.push(n);
  }
  return out;
}

/**
 * The feats a picker offers: every feat in FEATS the hero can take now (featProblem), with a per-weapon feat once
 * for each weapon in `weapons` ("Weapon Focus (longsword)"). `combatOnly`: a fighter bonus slot.
 */
export function featChoices(
  c: Pick<Character, 'cls' | 'race' | 'level' | 'base'>,
  have: string[],
  opts: { combatOnly?: boolean; weapons?: string[] } = {},
): string[] {
  return FEATS.filter((f) => !opts.combatOnly || f.combat)
    .flatMap((f) => (f.perWeapon ? (opts.weapons ?? []).map((w) => `${f.name} (${w})`) : [f.name]))
    .filter((name) => !featProblem(c, name, have));
}

/** Why the hero cannot take this feat, or null. `have` = feats it already has. */
export function featProblem(c: Pick<Character, 'cls' | 'race' | 'level' | 'base'>, name: string, have: string[]): string | null {
  const f = featDef(name);
  if (!f) return `Unknown feat: ${name}.`;
  if (f.perWeapon) {
    const m = /\((.+)\)$/.exec(name);
    if (!m || !Object.values(ITEMS).some((i) => i.kind === 'weapon' && i.name.toLowerCase() === m[1])) return `${f.name} needs a weapon, for example "${f.name} (longsword)".`;
  } else if (name !== f.name) return `Unknown feat: ${name}.`;
  if (have.includes(name)) return `Already has ${name}.`;
  const r = f.req;
  if (!r) return null;
  const scores = racialScores(c);
  if (r.ability && scores[r.ability] < (r.min ?? 0)) return `${f.name} needs ${r.ability.toUpperCase()} ${r.min}.`;
  if (r.feat && !have.includes(r.feat)) return `${f.name} needs ${r.feat} first.`;
  if (r.bab && babFor(CLASSES[c.cls].bab, c.level) < r.bab) return `${f.name} needs base attack +${r.bab}.`;
  if (r.casterOnly && !CLASSES[c.cls].castingAbility) return `${f.name} is for spellcasters.`;
  if (r.spellLevel || r.spellKind) {
    // Reserve feats (D-339): the ability to cast spells of that level, and a battle spell of the feat's kind to hold.
    const spells = castSpells(c.cls, c.level, racialScores(c));
    if (r.spellLevel && !spells.some((s) => s.level >= r.spellLevel!)) return `${f.name} needs the ability to cast ${ordinal(r.spellLevel)}-level spells.`;
    if (r.spellKind && !spells.some((s) => SPELL_KIND[s.id] === r.spellKind)) return `${f.name} needs ${/^[aeiou]/.test(r.spellKind) ? 'an' : 'a'} ${r.spellKind} spell you can cast.`;
  }
  return null;
}

const ordinal = (n: number): string => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

// ------------------------------------------------------------------ the sheet

export interface Part {
  label: string;
  value: number;
}
export interface Stat {
  total: number;
  parts: Part[];
}
const stat = (parts: Part[], base = 0): Stat => {
  const kept = parts.filter((p) => p.value !== 0);
  return { total: base + kept.reduce((n, p) => n + p.value, 0), parts: base ? [{ label: 'Base', value: base }, ...kept] : kept };
};

export interface SheetAttack {
  itemId: string;
  name: string;
  bonus: number;
  parts: Part[];
  /** Damage dice for the hero's size. */
  dice: string;
  dmgMod: number;
  crit: string;
  mode: AttackMode;
  rangeIncrement?: number;
  /** Attack bonuses in a full attack (iterative attacks at BAB +6). */
  iterative: number[];
  crossbow?: boolean;
  /** A melee weapon held in two hands (Power Attack doubles its damage gain). */
  twoHanded?: boolean;
  /** SRD damage type of the weapon ('bludgeoning', 'piercing or slashing'), for DR x/type. */
  dmgType?: string;
  /** Rune work on this weapon (D-346): energy damage and bane. Enhancement and keen are in bonus, dmgMod and crit. */
  rune?: Attack['rune'];
}

export interface SheetSkill {
  id: string;
  name: string;
  total: number;
  ranks: number;
  classSkill: boolean;
  parts: Part[];
}

export interface Sheet {
  race: RaceDef;
  cls: ClassDef;
  size: Size;
  abilities: Abilities;
  mods: Abilities;
  hpMax: number;
  hpParts: Part[];
  ac: Stat;
  touch: Stat;
  flatFooted: Stat;
  bab: number;
  saves: Record<SaveId, Stat>;
  init: Stat;
  speed: number;
  speedNote: string;
  skills: SheetSkill[];
  attacks: SheetAttack[];
  /** Battle spells for one day (cast, not scrolls). */
  spells: SpellKnown[];
  /** Class abilities with uses per day: rage, smite evil, turn undead (D-297, D-298). */
  daily: ClassAbilities;
  sneakAttack?: string;
  feats: string[];
  /** Class features up to this level, in plain words. */
  features: string[];
  /** Race traits. */
  traits: string[];
  /** Anything the player should know (spells not in battle yet, premade stat block ...). */
  notes: string[];
  armorCheck: number;
  /** True when the numbers come from a premade stat block. */
  premade: boolean;
}

const AVG = (hd: number): number => Math.ceil((hd + 1) / 2);

function hpFor(c: Character, conMod: number, feats: string[]): { max: number; parts: Part[] } {
  const hd = CLASSES[c.cls].hitDie;
  const first = Math.max(1, hd + conMod);
  const later = Math.max(1, AVG(hd) + conMod) * (c.level - 1);
  const parts: Part[] = [{ label: `Level 1: d${hd} max ${hd} + Con ${sgn(conMod)}`, value: first }];
  if (c.level > 1) parts.push({ label: `Levels 2-${c.level}: ${AVG(hd)} + Con ${sgn(conMod)} each`, value: later });
  if (feats.includes('Toughness')) parts.push({ label: 'Toughness', value: 3 });
  return { max: parts.reduce((n, p) => n + p.value, 0), parts };
}

export const sgn = (n: number): string => (n >= 0 ? `+${n}` : `${n}`);

function slowArmor(c: Character): boolean {
  const a = c.equipment.armor ? armorDef(c.equipment.armor) : undefined;
  return !!a && a.armor !== 'light';
}

/**
 * Battle spells per day from the class table, bonus spells, and the split of each level's slots between the spells.
 * - Wizards and sorcerers, 1st level: one Grease and the rest Magic Missile; with one slot, Magic Missile (D-047).
 *   With four slots or more, one of them is Enlarge Person, so Magic Missile keeps two (D-333).
 * - Clerics and paladins, 1st level: one Bless and the rest Cure Light Wounds; with one slot, Cure Light Wounds (D-295).
 * - A class with one spell at a level puts every slot of that level into it (bard Grease, wizard and sorcerer Melf's Acid Arrow, cleric Cure Moderate Wounds,
 *   ranger Entangle, ranger 2nd-level Cure Light Wounds).
 * A cleric's domain slot is one more slot of each level it can cast (DOMAIN_SLOT). Divine spells carry the caster level.
 */
export function castSpells(cls: ClassId, level: number, scores: Abilities): SpellKnown[] {
  const def = CLASSES[cls];
  const slots = SPELL_SLOTS[cls];
  const known = BATTLE_SPELLS[cls];
  if (!slots || !known || !def.castingAbility) return [];
  const score = scores[def.castingAbility];
  const mod = abilityMod(score);
  const per = (sl: 1 | 2 | 3): number => {
    const base = slots[sl]?.[Math.min(level, 10) - 1] ?? null;
    if (base === null || score < 10 + sl) return 0;
    return base + bonusSpells(mod, sl) + (DOMAIN_SLOT.includes(cls) ? 1 : 0);
  };
  // Every spell carries its caster level: cure bonuses, durations and the damage dice of 3rd-level spells grow with it.
  const make = (id: SpellKnown['id'], uses: number, sl: 1 | 2 | 3): SpellKnown => ({
    id, uses, dc: id === 'magicMissile' ? 0 : 10 + sl + mod, level: sl, cl: casterLevel(cls, level),
  });
  const out: SpellKnown[] = [];
  const first = per(1);
  if (first > 0) {
    const [main, extra, third] = known[1];
    if (!extra) out.push(make(main, first, 1));
    else if (first >= 4 && third) {
      // Three spells (wizard, sorcerer): one slot each for Grease and Enlarge Person, the rest (2 or more) Magic Missile (D-333).
      out.push(make(main, first - 2, 1), make(extra, 1, 1), make(third, 1, 1));
    } else if (first >= 2) {
      // Two spells at this level: one slot for the second (Grease, Bless), the rest for the first (decision log).
      out.push(make(main, first - 1, 1), make(extra, 1, 1));
    } else out.push(make(main, first, 1));
  }
  for (const sl of [2, 3] as const) {
    const n = per(sl);
    const [main, extra] = known[sl] ?? [];
    if (n <= 0 || !main) continue;
    // Two spells at this level (Fireball and Lightning Bolt, Cure Serious Wounds and Searing Light): one slot for
    // the second once there are two or more, the rest for the first (D-338).
    if (extra && n >= 2) out.push(make(main, n - 1, sl), make(extra, 1, sl));
    else out.push(make(main, n, sl));
  }
  return out;
}

/** The key of a daily class ability in Character.spentSpells (D-297, D-298, D-322, D-323). */
export const abilityKey = (id: AbilityId): string => `ability:${id}`;

/** Every daily class ability, in the order the sheet lists them. */
export const ABILITY_IDS: AbilityId[] = ['rage', 'smite', 'turnUndead', 'layOnHands', 'music'];

/** Class abilities with uses per day for the battle: rage, smite evil, turn undead, lay on hands, bardic music. */
export interface ClassAbilities {
  rage?: RageAbility;
  smite?: SmiteAbility;
  turnUndead?: TurnAbility;
  /** uses: hit points a day. */
  layOnHands?: LayOnHandsAbility;
  music?: MusicAbility;
}

/**
 * The game's pick for a ranger's favored enemy slots the player has not chosen (HR-FAVORED): goblinoids first (goblins,
 * hobgoblins and bugbears are the commonest foe family in the bestiary), then undead, then orcs (D-324).
 */
export const DEFAULT_FAVORED: FavoredKind[] = ['goblinoid', 'undead', 'orc', 'animal', 'giant'];

/** A ranger's favored enemy kinds, oldest first: the player's choices, then the game's pick for the open slots. */
export function favoredKinds(c: Pick<Character, 'cls' | 'level' | 'favoredEnemies'>): FavoredKind[] {
  if (c.cls !== 'ranger') return [];
  const n = favoredCount(c.level);
  const out = (c.favoredEnemies ?? []).filter((k, i, a) => FAVORED_KINDS.includes(k) && a.indexOf(k) === i).slice(0, n);
  for (const k of [...DEFAULT_FAVORED, ...FAVORED_KINDS]) {
    if (out.length >= n) break;
    if (!out.includes(k)) out.push(k);
  }
  return out;
}

/** Favored enemy slots a ranger has not chosen yet (the game's pick fills them meanwhile). */
export function openFavoredSlots(c: Pick<Character, 'cls' | 'level' | 'favoredEnemies'>): number {
  return c.cls === 'ranger' ? Math.max(0, favoredCount(c.level) - (c.favoredEnemies?.length ?? 0)) : 0;
}

/** The ranger with one more favored enemy chosen, in the next open slot (SRD: for good). Throws when it cannot. */
export function chooseFavored(c: Character, kind: FavoredKind): Character {
  if (c.cls !== 'ranger') throw new Error(`${c.name} is not a ranger`);
  if (!FAVORED_KINDS.includes(kind)) throw new Error(`Unknown favored enemy: ${kind}`);
  if (!openFavoredSlots(c)) throw new Error(`${c.name} has no favored enemy left to choose`);
  if (c.favoredEnemies?.includes(kind)) throw new Error(`${c.name} already has that favored enemy`);
  return { ...c, favoredEnemies: [...(c.favoredEnemies ?? []), kind] };
}

/**
 * A ranger's favored enemies with their damage bonus (D-324). SRD: +2 against each; at 5th, 10th, 15th and 20th level
 * one of them gets +2 more. HR-FAVORED: that +2 always goes to the first (oldest) one.
 */
export function favoredEnemies(c: Pick<Character, 'cls' | 'level' | 'favoredEnemies'>): { kind: FavoredKind; bonus: number }[] {
  const kinds = favoredKinds(c);
  return kinds.map((kind, i) => ({ kind, bonus: 2 + (i === 0 ? 2 * (kinds.length - 1) : 0) }));
}

/** A hero's daily class abilities from the class, level and scores (before the uses spent since the last rest). */
export function classAbilities(cls: ClassId, level: number, scores: Abilities): ClassAbilities {
  const out: ClassAbilities = {};
  const cha = abilityMod(scores.cha);
  if (cls === 'barbarian') out.rage = { uses: rageUses(level), level, conMod: abilityMod(scores.con) };
  if (cls === 'paladin') out.smite = { uses: smiteUses(level), level, cha: Math.max(0, cha) };
  const tl = turnLevel(cls, level);
  // SRD: 3 + Cha modifier times a day; a low Cha can leave none.
  if (tl > 0 && 3 + cha > 0) out.turnUndead = { uses: 3 + cha, level: tl, cha };
  const pool = cls === 'paladin' ? layOnHandsPool(level, cha) : 0;
  if (pool > 0) out.layOnHands = { uses: pool, level, cha };
  // HR-MUSIC: every bard counts as having the 3 Perform ranks inspire courage needs.
  if (cls === 'bard' && level >= 1) out.music = { uses: level, level, bonus: courageBonus(level) };
  return out;
}

/** The abilities with the uses spent since the last rest taken off (never below 0). The given record is not changed. */
export function abilitiesLeft(a: ClassAbilities, spent: Record<string, number> | undefined): ClassAbilities {
  const out: ClassAbilities = {};
  for (const id of ABILITY_IDS) {
    const x = a[id];
    if (!x) continue;
    (out as Record<AbilityId, { uses: number }>)[id] = { ...x, uses: Math.max(0, x.uses - (spent?.[abilityKey(id)] ?? 0)) };
  }
  return out;
}

export const sneakDice = (c: Pick<Character, 'cls' | 'level'>): number => (c.cls === 'rogue' ? Math.ceil(c.level / 2) : 0);

function weaponAttacks(c: Character, sheet: { bab: number; mods: Abilities; size: Size; feats: string[] }): SheetAttack[] {
  const out: SheetAttack[] = [];
  const { bab, mods, size, feats } = sheet;
  const small = size === 'Small';
  const halfling = c.race === 'halfling';
  const make = (wd: WeaponDef, mode: AttackMode, name: string, range?: number, r?: WeaponRunes): SheetAttack => {
    const parts: Part[] = [{ label: 'Base attack', value: bab }];
    const finesse = mode === 'melee' && wd.finesse && feats.includes('Weapon Finesse') && mods.dex > mods.str;
    if (mode === 'melee') parts.push(finesse ? { label: 'Dex (Weapon Finesse)', value: mods.dex } : { label: 'Str', value: mods.str });
    else parts.push({ label: 'Dex', value: mods.dex });
    if (small) parts.push({ label: 'Small size', value: 1 });
    if (feats.includes(`Weapon Focus (${wd.name.toLowerCase()})`)) parts.push({ label: 'Weapon Focus', value: 1 });
    if (halfling && (mode === 'thrown' || wd.id === 'sling')) parts.push({ label: 'Halfling throwing', value: 1 });
    // Rune work (D-346): the enhancement bonus adds to attack and damage rolls.
    if (r) parts.push({ label: `Enhancement +${r.plus}`, value: r.plus });
    const bonus = parts.reduce((n, p) => n + p.value, 0);
    let dmgMod = 0;
    if (mode === 'melee') dmgMod = wd.hand === 'two' && mods.str > 0 ? Math.floor(mods.str * 1.5) : mods.str;
    else if (mode === 'thrown') dmgMod = mods.str;
    else if (wd.strDamage === 'full') dmgMod = mods.str;
    else if (wd.strDamage === 'penalty') dmgMod = Math.min(0, mods.str);
    if (r) dmgMod += r.plus;
    const energy = r?.effects.includes('flaming') ? 'fire' : r?.effects.includes('frost') ? 'cold' : r?.effects.includes('shock') ? 'electricity' : undefined;
    const bane = r?.effects.includes('bane') ? r.bane : undefined;
    const rune = energy || bane ? { ...(energy ? { energy } : {}), ...(bane ? { bane } : {}) } as SheetAttack['rune'] : undefined;
    const iterative = mode === 'melee' ? [bonus, ...(bab >= 6 ? [bonus - 5] : []), ...(bab >= 11 ? [bonus - 10] : [])] : [bonus];
    return {
      itemId: wd.id, name: r ? `${runedName(wd.id, r)}${mode === 'thrown' && wd.hand !== 'ranged' ? ' (thrown)' : ''}` : name, bonus,
      parts: parts.filter((p) => p.value !== 0 || p.label === 'Base attack'), dice: small ? smallDamage(wd.dmg) : wd.dmg, dmgMod,
      crit: r?.effects.includes('keen') ? keenCrit(wd.crit) : wd.crit, mode, rangeIncrement: range, iterative, crossbow: wd.crossbow,
      twoHanded: (mode === 'melee' && wd.hand === 'two') || undefined, dmgType: wd.dmgType, ...(rune ? { rune } : {}),
    };
  };
  const melee = c.equipment.weapon ? weaponDef(c.equipment.weapon) : undefined;
  const meleeRunes = runesFor(c, 'weapon');
  if (melee) {
    out.push(make(melee, 'melee', melee.name, undefined, meleeRunes));
    if (melee.range) out.push(make(melee, 'thrown', `${melee.name} (thrown)`, melee.range, meleeRunes));
  } else {
    const fist: WeaponDef = { kind: 'weapon', id: 'unarmed', name: 'Unarmed strike', category: 'simple', hand: 'light', dmg: '1d3', crit: 'x2', mode: 'melee', price: 0, dmgType: 'bludgeoning', finesse: true, strDamage: 'full', text: '' };
    out.push(make(fist, 'melee', fist.name));
  }
  const ranged = c.equipment.ranged ? weaponDef(c.equipment.ranged) : undefined;
  if (ranged) out.push(make(ranged, ranged.mode === 'melee' ? 'thrown' : ranged.mode, ranged.name, ranged.range, runesFor(c, 'ranged')));
  return out;
}

/** SRD keen: the threat range doubles ("19-20/x2" becomes "17-20/x2", "x3" becomes "19-20/x3"). */
export function keenCrit(crit: string): string {
  const { threat, mult } = parseCrit(crit);
  const low = 21 - 2 * (21 - threat);
  return `${low}-20/x${mult}`;
}

/** Every feat the hero has: picked ones plus class feats. */
export function allFeats(c: Character): string[] {
  return [...new Set([...c.feats, ...autoFeats(c.cls, c.level)])];
}

/** The full derived sheet. */
export function derive(c: Character): Sheet {
  const race = RACES[c.race];
  const cls = CLASSES[c.cls];
  const abilities = racialScores(c);
  const mods = Object.fromEntries(ABILITIES.map((k) => [k, abilityMod(abilities[k])])) as Abilities;
  const feats = allFeats(c);
  const size = race.size;
  const bab = babFor(cls.bab, c.level);

  const arm = c.equipment.armor ? armorDef(c.equipment.armor) : undefined;
  const shd = c.equipment.shield ? shieldDef(c.equipment.shield) : undefined;
  const dexToAc = arm ? Math.min(mods.dex, arm.maxDex) : mods.dex;
  const sizeAc = size === 'Small' ? 1 : 0;
  const dodge = feats.includes('Dodge') ? 1 : 0;
  const uncanny = (c.cls === 'barbarian' && c.level >= 2) || (c.cls === 'rogue' && c.level >= 4);
  const ac = stat([
    { label: arm ? arm.name : 'Armor', value: arm?.ac ?? 0 },
    { label: shd ? shd.name : 'Shield', value: shd?.ac ?? 0 },
    { label: arm && arm.maxDex < mods.dex ? `Dex (capped by ${arm.name.toLowerCase()})` : 'Dex', value: dexToAc },
    { label: 'Small size', value: sizeAc },
    { label: 'Dodge', value: dodge },
  ], 10);
  const touch = stat([{ label: 'Dex', value: dexToAc }, { label: 'Small size', value: sizeAc }, { label: 'Dodge', value: dodge }], 10);
  const flatFooted = stat([
    { label: arm ? arm.name : 'Armor', value: arm?.ac ?? 0 },
    { label: shd ? shd.name : 'Shield', value: shd?.ac ?? 0 },
    { label: uncanny ? 'Dex (uncanny dodge)' : 'Dex penalty', value: uncanny ? dexToAc : Math.min(0, dexToAc) },
    { label: 'Small size', value: sizeAc },
  ], 10);

  const saveParts = (id: SaveId, ability: Ability, feat: string): Stat => stat([
    { label: cls.goodSaves.includes(id) ? 'Class (good)' : 'Class', value: saveFor(cls.goodSaves.includes(id), c.level) },
    { label: ability[0].toUpperCase() + ability.slice(1), value: mods[ability] },
    { label: 'Halfling luck', value: race.saveBonus ?? 0 },
    { label: feat, value: feats.includes(feat) ? 2 : 0 },
    { label: 'Divine grace (Cha)', value: c.cls === 'paladin' && c.level >= 2 ? Math.max(0, mods.cha) : 0 },
  ]);
  const saves = { fort: saveParts('fort', 'con', 'Great Fortitude'), ref: saveParts('ref', 'dex', 'Lightning Reflexes'), will: saveParts('will', 'wis', 'Iron Will') };
  const init = stat([{ label: 'Dex', value: mods.dex }, { label: 'Improved Initiative', value: feats.includes('Improved Initiative') ? 4 : 0 }]);

  let speed = race.speed;
  const notes: string[] = [];
  let speedNote = `${race.name} ${race.speed} ft.`;
  if (slowArmor(c) && !race.armorDoesNotSlow) {
    speed = race.speed === 30 ? 20 : 15;
    speedNote += `, ${arm!.armor} armor slows to ${speed} ft.`;
  }
  if (c.cls === 'barbarian' && arm?.armor !== 'heavy') {
    speed += 10;
    speedNote += ', fast movement +10 ft.';
  }

  const armorCheck = (arm?.checkPenalty ?? 0) + (shd?.checkPenalty ?? 0);
  const skills: SheetSkill[] = Object.entries(SKILLS).map(([id, sd]) => {
    const ranks = c.ranks[id] ?? 0;
    const parts: Part[] = [
      { label: 'Ranks', value: Math.floor(ranks) },
      { label: sd.ability.toUpperCase(), value: mods[sd.ability] },
      { label: race.name, value: race.skillBonus[id] ?? 0 },
      { label: 'Alertness', value: feats.includes('Alertness') && (id === 'listen' || id === 'spot') ? 2 : 0 },
      { label: 'Armor check', value: sd.armorPenalty ? armorCheck * (id === 'swim' ? 2 : 1) : 0 },
    ].filter((p) => p.value !== 0);
    return { id, name: sd.name, ranks, classSkill: isClassSkill(c.cls, id), total: parts.reduce((n, p) => n + p.value, 0), parts };
  });

  const hp = hpFor(c, mods.con, feats);
  const features: string[] = [];
  for (let l = 1; l <= c.level; l++) features.push(...(cls.features[l] ?? []));
  const spells = castSpells(c.cls, c.level, abilities);
  if (c.cls === 'bard' && !spells.length) notes.push(c.level < 2 ? 'Bards get their first battle spell (Grease) at 2nd level.' : 'Needs Cha 11 to cast Grease.');
  if ((c.cls === 'paladin' || c.cls === 'ranger') && !spells.length) {
    notes.push(c.level < 4 ? `${className(c.cls)}s get their first spell at 4th level.` : `Needs Wis 12 for a spell at this level (Wis 11 from 6th level).`);
  }

  const sheet: Sheet = {
    race, cls, size, abilities, mods, hpMax: hp.max, hpParts: hp.parts, ac, touch, flatFooted, bab, saves, init, speed, speedNote, skills,
    attacks: weaponAttacks(c, { bab, mods, size, feats }), spells, daily: classAbilities(c.cls, c.level, abilities), sneakAttack: sneakDice(c) ? `${sneakDice(c)}d6` : undefined, feats, features,
    traits: race.traits, notes, armorCheck, premade: false,
  };
  return premadeOverride(c, sheet);
}

// ------------------------------------------------------------------ premade heroes

const EXPORTED = [...exported.units, ...casters.units] as ExportedNpc[];
const firstId = (name: string): string => name.split(' ')[0].toLowerCase();
const exportFor = (premadeId: string): ExportedNpc | undefined => EXPORTED.find((n) => firstId(n.name) === premadeId);
export const premadeDef = (premadeId: string): UnitDef | undefined => HATERADES.find((h) => h.id === premadeId);

/** Premade heroes keep their exported stat block: the sheet shows those numbers so it matches the battle. */
function premadeOverride(c: Character, sheet: Sheet): Sheet {
  if (!c.premadeId) return sheet;
  const def = premadeDef(c.premadeId);
  const n = exportFor(c.premadeId);
  if (!def || !n) return sheet;
  const block = (v: number): Stat => ({ total: v, parts: [{ label: 'Stat block', value: v }] });
  return {
    ...sheet,
    premade: true,
    hpMax: n.hp,
    hpParts: [{ label: 'Stat block', value: n.hp }],
    ac: block(n.ac),
    touch: block(n.touch),
    flatFooted: block(n.flatFooted),
    init: block(n.init),
    speed: n.speed,
    speedNote: 'Stat block',
    saves: { fort: block(n.saves.fort), ref: block(n.saves.ref), will: block(n.saves.will) },
    attacks: def.attacks.map((a, i) => ({
      itemId: `premade-${i}`, name: a.name, bonus: a.bonus, parts: [{ label: 'Stat block', value: a.bonus }],
      dice: `${a.dice.count}d${a.dice.sides}`, dmgMod: a.dmgMod, crit: a.crit.threat < 20 ? `${a.crit.threat}-20/x${a.crit.mult}` : `x${a.crit.mult}`,
      mode: a.mode, rangeIncrement: a.rangeIncrement, iterative: [a.bonus], crossbow: a.crossbow,
    })),
    spells: [...(def.spells ?? []).filter((s) => !s.scroll).map((s) => ({ ...s })), ...premadeDivine(c)],
    sneakAttack: def.sneakAttack ? `${def.sneakAttack.count}d${def.sneakAttack.sides}` : undefined,
    feats: [...def.feats],
    notes: [...sheet.notes, 'A premade hero: the numbers come from the campaign stat block. Rebuild at the Stillwater Font to use these rules.'],
  };
}

/**
 * Divine spells for a premade hero (D-301): the stat blocks in src/data/roster.ts carry no cleric, paladin or ranger
 * spells (the golden replay keeps them that way), so a premade cleric gets its class spells here, from its exported
 * scores, when it joins a party.
 */
function premadeDivine(c: Character): SpellKnown[] {
  if (c.cls !== 'cleric' && c.cls !== 'paladin' && c.cls !== 'ranger') return [];
  return castSpells(c.cls, c.level, racialScores(c));
}

const RACE_BY_NAME: Record<string, RaceId> = Object.fromEntries(Object.values(RACES).map((r) => [r.name, r.id]));

const PREMADE_LOOK: Record<string, { color: string; role?: PartyRole; equipment: Equipment; shape: Look['shape'] }> = {
  brannoc: { color: '#4f86c6', role: 'lead', shape: 'square', equipment: { weapon: 'longsword', ranged: 'javelin', armor: 'chainmail', shield: 'heavySteelShield' } },
  gorza: { color: '#c0503c', shape: 'square', equipment: { weapon: 'greataxe', ranged: 'javelin', armor: 'chainmail' } },
  pell: { color: '#6bbf59', role: 'scout', shape: 'diamond', equipment: { weapon: 'shortSword', ranged: 'sling', armor: 'leather' } },
  wren: { color: '#3f9a6b', shape: 'diamond', equipment: { weapon: 'shortSword', ranged: 'longbow', armor: 'studdedLeather' } },
  brother: { color: '#e0b84a', role: 'healer', shape: 'hex', equipment: { weapon: 'heavyMace', ranged: 'lightCrossbow', armor: 'scaleMail', shield: 'heavySteelShield' } },
  tamsin: { color: '#c46fc4', shape: 'circle', equipment: { weapon: 'rapier', ranged: 'dagger', armor: 'studdedLeather' } },
  ilsabet: { color: '#8a6fe0', role: 'caster', shape: 'circle', equipment: { weapon: 'dagger', ranged: 'lightCrossbow' } },
};

/** The seven level-3 Haterades as Character records (method 'premade', premadeId = their HATERADES id). */
export function premadeParty(): Character[] {
  return HATERADES.map((def) => {
    const n = exportFor(def.id)!;
    const race = RACE_BY_NAME[n.race];
    const cls = n.cls.toLowerCase() as ClassId;
    const adj = RACES[race].adj;
    const base = Object.fromEntries(ABILITIES.map((k) => [k, n.abilities[k] - (adj[k] ?? 0)])) as Abilities;
    const look = PREMADE_LOOK[def.id];
    return {
      id: def.id, name: n.name, race, cls, level: n.level, xp: xpForLevel(n.level), base, method: 'premade', ranks: {}, feats: [...n.feats],
      equipment: { ...look.equipment }, role: look.role, look: { color: look.color, shape: look.shape, art: def.art }, hp: def.hp, respecs: 0,
      premadeId: def.id,
    } satisfies Character;
  });
}

/** How many Haterades the player leads when playing as them: the four the field shows (decision D-264). */
export const HATERADES_PLAYED = 4;

/**
 * HATERADES_PLAYED of the seven Haterades, picked at random, in stat block order. A new game as the Haterades
 * starts with these; the other three stay out of the party.
 */
export function randomHaterades(random: () => number = Math.random): Character[] {
  const all = premadeParty();
  const order = all.map((c) => c.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const keep = new Set(order.slice(0, HATERADES_PLAYED));
  return all.filter((c) => keep.has(c.id));
}

/** Salt for the Haterades pick, so it does not reuse the first numbers of the run's other rolls. */
const HATERADES_SALT = 0x48415445;

/**
 * The Haterades pick for a run seed (decision D-318): the same seed always gives the same four heroes, so a game
 * started with ?seed=N, a test and a bug report all see the same party.
 */
export function hateradesForSeed(seed: number): Character[] {
  const rng = new Rng((seed ^ HATERADES_SALT) >>> 0);
  return randomHaterades(() => rng.next());
}

// ------------------------------------------------------------------ new heroes

/** Skills a class trains first, most useful first. Other class skills follow in SRD order. */
const SKILL_PRIORITY: Record<ClassId, string[]> = {
  barbarian: ['intimidate', 'listen', 'climb', 'jump', 'survival', 'swim', 'ride', 'handleAnimal'],
  bard: ['perform', 'diplomacy', 'concentration', 'tumble', 'bluff', 'spellcraft', 'listen', 'knowledgeLocal', 'gatherInformation', 'senseMotive'],
  cleric: ['concentration', 'heal', 'knowledgeReligion', 'spellcraft', 'diplomacy', 'knowledgeArcana', 'knowledgeHistory', 'knowledgePlanes'],
  fighter: ['intimidate', 'climb', 'jump', 'ride', 'swim', 'handleAnimal'],
  paladin: ['diplomacy', 'heal', 'senseMotive', 'ride', 'concentration', 'knowledgeReligion', 'handleAnimal', 'knowledgeNobility'],
  ranger: ['spot', 'listen', 'survival', 'hide', 'moveSilently', 'search', 'heal', 'climb', 'knowledgeNature', 'handleAnimal', 'ride', 'swim'],
  rogue: ['hide', 'moveSilently', 'disableDevice', 'openLock', 'search', 'spot', 'listen', 'tumble', 'bluff', 'diplomacy', 'sleightOfHand', 'useMagicDevice', 'escapeArtist'],
  sorcerer: ['concentration', 'spellcraft', 'knowledgeArcana', 'bluff'],
  wizard: ['concentration', 'spellcraft', 'knowledgeArcana', 'knowledgeDungeoneering', 'knowledgeReligion', 'decipherScript', 'knowledgeHistory', 'knowledgeNature'],
};

/** The class's skills in the order automatic picks fill them: the priority list, then every other class skill. */
export function skillOrder(cls: ClassId): string[] {
  const first = SKILL_PRIORITY[cls].filter((sk) => isClassSkill(cls, sk) && SKILLS[sk]);
  return [...first, ...CLASSES[cls].classSkills.filter((sk) => !first.includes(sk) && SKILLS[sk])];
}

/**
 * Automatic skill ranks, spread out: every skill on the class's priority list gets up to half the max ranks, then the
 * list is topped up to the max (SRD: level + 3 for class skills), then the other class skills the same way.
 */
export function autoRanks(c: SkillShell): Record<string, number> {
  let left = skillPointsTotal(c);
  const out: Record<string, number> = {};
  const max = c.level + 3;
  const order = skillOrder(c.cls);
  const first = order.slice(0, SKILL_PRIORITY[c.cls].length);
  const rest = order.slice(first.length);
  const passes: Array<[string[], number]> = [[first, Math.ceil(max / 2)], [first, max], [rest, Math.ceil(max / 2)], [rest, max]];
  for (const [list, cap] of passes) {
    for (const sk of list) {
      if (left <= 0) break;
      const n = Math.min(cap - (out[sk] ?? 0), left);
      if (n > 0) {
        out[sk] = (out[sk] ?? 0) + n;
        left -= n;
      }
    }
  }
  return out;
}

/** Spend `points` new class-skill ranks one at a time: trained skills with the most room first, then untrained ones in class order. */
export function spreadRanks(cls: ClassId, level: number, ranks: Record<string, number>, points: number): Record<string, number> {
  const out = { ...ranks };
  const order = skillOrder(cls);
  for (let left = points; left > 0; left--) {
    const room = (sk: string): number => maxRanks(cls, level, sk) - (out[sk] ?? 0);
    const trained = order.filter((sk) => (out[sk] ?? 0) > 0 && room(sk) >= 1);
    let pick = trained.reduce<string | undefined>((best, sk) => (best === undefined || room(sk) > room(best) ? sk : best), undefined);
    pick ??= order.find((sk) => room(sk) >= 1);
    if (!pick) break;
    out[pick] = (out[pick] ?? 0) + 1;
  }
  return out;
}

const FEAT_PRIORITY: Record<ClassId, string[]> = {
  fighter: ['Weapon Focus (*)', 'Power Attack', 'Improved Initiative', 'Cleave', 'Toughness', 'Dodge', 'Combat Reflexes', 'Point Blank Shot', 'Precise Shot', 'Great Fortitude'],
  barbarian: ['Power Attack', 'Improved Initiative', 'Cleave', 'Toughness', 'Dodge', 'Weapon Focus (*)', 'Great Fortitude', 'Iron Will'],
  paladin: ['Power Attack', 'Weapon Focus (*)', 'Cleave', 'Toughness', 'Improved Initiative', 'Iron Will'],
  ranger: ['Point Blank Shot', 'Precise Shot', 'Weapon Focus (+)', 'Improved Initiative', 'Dodge', 'Toughness', 'Lightning Reflexes'],
  rogue: ['Weapon Finesse', 'Improved Initiative', 'Point Blank Shot', 'Dodge', 'Toughness', 'Lightning Reflexes', 'Iron Will'],
  bard: ['Weapon Finesse', 'Improved Initiative', 'Dodge', 'Toughness', 'Combat Casting', 'Lightning Reflexes'],
  cleric: ['Improved Initiative', 'Toughness', 'Power Attack', 'Combat Casting', 'Great Fortitude', 'Iron Will'],
  sorcerer: ['Improved Initiative', 'Toughness', 'Dodge', 'Combat Casting', 'Lightning Reflexes', 'Great Fortitude'],
  wizard: ['Improved Initiative', 'Toughness', 'Dodge', 'Combat Casting', 'Lightning Reflexes', 'Great Fortitude'],
};

/** Fill feat picks from the class's list, skipping ones whose prerequisites fail. `start` = feats already chosen. */
export function autoFeatPicks(c: Pick<Character, 'cls' | 'race' | 'level' | 'base' | 'equipment'>, start: string[] = [], count?: number): string[] {
  const picks = featPicks(c);
  let generalLeft = (count ?? picks.general + picks.combat) - start.length;
  const have = [...start, ...autoFeats(c.cls, c.level)];
  const out = [...start];
  let nonCombatLeft = picks.general - start.filter((f) => !featDef(f)?.combat).length;
  const melee = c.equipment.weapon ? ITEMS[c.equipment.weapon]?.name.toLowerCase() : undefined;
  const ranged = c.equipment.ranged ? ITEMS[c.equipment.ranged]?.name.toLowerCase() : undefined;
  for (const raw of FEAT_PRIORITY[c.cls]) {
    if (generalLeft <= 0) break;
    const w = raw.includes('(*)') ? melee : raw.includes('(+)') ? ranged : undefined;
    if (raw.includes('(') && !w) continue;
    const name = w ? raw.replace(/\(.\)/, `(${w})`) : raw;
    if (featProblem(c, name, have)) continue;
    const combat = !!featDef(name)?.combat;
    if (!combat && nonCombatLeft <= 0) continue;
    if (!combat) nonCombatLeft--;
    out.push(name);
    have.push(name);
    generalLeft--;
  }
  return out;
}

const ROLE_LOOK: Record<PartyRole, Look> = {
  lead: { color: '#4f86c6', shape: 'square' },
  scout: { color: '#6bbf59', shape: 'diamond' },
  caster: { color: '#8a6fe0', shape: 'circle' },
  healer: { color: '#e0b84a', shape: 'hex' },
};
const CLASS_ROLE: Record<ClassId, PartyRole> = {
  fighter: 'lead', barbarian: 'lead', paladin: 'lead', ranger: 'scout', rogue: 'scout', bard: 'caster', sorcerer: 'caster', wizard: 'caster', cleric: 'healer',
};
export const defaultRole = (cls: ClassId): PartyRole => CLASS_ROLE[cls];
export const defaultLook = (role: PartyRole): Look => ({ ...ROLE_LOOK[role] });

export const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'hero';

/** Hero ids start with this, so a hero named "Ghoul1" never shares an id with a foe in battle. */
export const HERO_ID_PREFIX = 'hero-';

/** A fresh hero id: hero-<slug>, with -2, -3 ... when the party already uses it. */
export function heroId(name: string, taken: Iterable<string> = []): string {
  const used = new Set(taken);
  const base = `${HERO_ID_PREFIX}${slug(name)}`;
  let out = base;
  for (let i = 2; used.has(out); i++) out = `${base}-${i}`;
  return out;
}

/** The battle unit id for a hero: premade heroes keep their stat-block id; others get the prefix (old saves lack it). */
export function unitIdFor(c: Pick<Character, 'id' | 'premadeId'>): string {
  if (c.premadeId) return premadeDef(c.premadeId)?.id ?? c.id;
  return c.id.startsWith(HERO_ID_PREFIX) ? c.id : `${HERO_ID_PREFIX}${c.id}`;
}

/** Original name ideas by race, for "Suggest a name" and the suggested party. */
export const HERO_NAMES: Record<RaceId, string[]> = {
  human: ['Maren Holt', 'Corvin Ashe', 'Ilka Brand', 'Teodor Vale'],
  dwarf: ['Hild Stonebrow', 'Barra Coalhand', 'Torvik Deepmantle', 'Gunna Ironvein'],
  elf: ['Sorrel Vane', 'Aelith Moonreed', 'Thandril Leafwhisper', 'Ysolde Starbrook'],
  gnome: ['Fizzwick Tallow', 'Bimble Copperpot', 'Nessa Gearwhistle', 'Orlo Fennick'],
  halfElf: ['Liora Dunmere', 'Caspian Reed', 'Mirelle Thorne', 'Aren Halloway'],
  halfOrc: ['Grusha Bonetooth', 'Krag Emberjaw', 'Varka Stonefist', 'Durk Ashmaw'],
  halfling: ['Nim Ashbrook', 'Posy Underhill', 'Tobin Quickfoot', 'Merry Bramblewick'],
};

const nameKey = (n: string): string => n.trim().replace(/\s+/g, ' ').toLowerCase();
export const sameName = (a: string, b: string): boolean => nameKey(a) === nameKey(b);

/** The first name idea for this race that nobody in `taken` has; then any free name; then "<name> II". */
export function freshName(race: RaceId, taken: string[], prefer?: string): string {
  const used = new Set(taken.map(nameKey));
  const free = (n: string): boolean => !used.has(nameKey(n));
  if (prefer && free(prefer)) return prefer;
  const pick = HERO_NAMES[race].find(free) ?? Object.values(HERO_NAMES).flat().find(free);
  if (pick) return pick;
  const base = prefer ?? HERO_NAMES[race][0];
  for (let i = 2; ; i++) if (free(`${base} ${i}`)) return `${base} ${i}`;
}

export interface NewCharOpts {
  id?: string;
  name: string;
  race: RaceId;
  cls: ClassId;
  level?: number;
  base: Abilities;
  method: Character['method'];
  ranks?: Record<string, number>;
  feats?: string[];
  equipment?: Equipment;
  look?: Look;
  role?: PartyRole;
  xp?: number;
  /** Ability increases at levels 4 and 8, already added into `base`. Keeps skill points right (SRD). */
  increases?: Ability[];
}

/** A new hero at full HP. Missing skills, feats and gear are filled with sensible defaults. Default level is 3 (START_LEVEL). */
export function newCharacter(o: NewCharOpts): Character {
  const level = o.level ?? START_LEVEL;
  const equipment = o.equipment ? { ...o.equipment } : { ...STARTING_KITS[o.cls].equipment };
  const role = o.role ?? defaultRole(o.cls);
  const shell = { cls: o.cls, race: o.race, level, base: { ...o.base }, equipment, increases: o.increases };
  const c: Character = {
    id: o.id ?? heroId(o.name),
    name: o.name,
    race: o.race,
    cls: o.cls,
    level,
    xp: o.xp ?? xpForLevel(level),
    base: { ...o.base },
    method: o.method,
    ranks: o.ranks ? { ...o.ranks } : autoRanks(shell),
    feats: o.feats ? [...o.feats] : autoFeatPicks(shell),
    equipment,
    role,
    look: o.look ? { ...o.look } : defaultLook(role),
    hp: 0,
    respecs: 0,
  };
  if (o.increases && level >= 4) (c as IncreaseHistory).increases = o.increases.slice(0, Math.floor(level / 4));
  c.hp = derive(c).hpMax;
  return c;
}

/** Problems with a build, in plain words. Empty when it is legal. */
export function validBuild(c: Character): string[] {
  const out: string[] = [];
  if (c.method === 'pointBuy' && c.level < 4) {
    const cost = pointBuyCost(c.base);
    if (!Number.isFinite(cost)) out.push('Point buy scores must be 8 to 18.');
    else if (cost > POINT_BUY_BUDGET) out.push(`The scores cost ${cost} points; the budget is ${POINT_BUY_BUDGET}.`);
  }
  if (c.method === 'rolled' && ABILITIES.some((k) => c.base[k] < 3 || c.base[k] > 18 + Math.floor(c.level / 4))) out.push('Rolled scores must be 3 to 18.');
  for (const [sk, r] of Object.entries(c.ranks)) {
    if (!SKILLS[sk]) out.push(`Unknown skill: ${sk}.`);
    else if (r > maxRanks(c.cls, c.level, sk)) out.push(`${SKILLS[sk].name} can have at most ${maxRanks(c.cls, c.level, sk)} ranks.`);
  }
  const spent = skillPointsSpent(c);
  const total = skillPointsTotal(c);
  if (spent > total) out.push(`Skills use ${spent} points; the hero has ${total}.`);
  const picks = featPicks(c);
  if (c.feats.length > picks.general + picks.combat) out.push(`Too many feats: ${c.feats.length} of ${picks.general + picks.combat}.`);
  const nonCombat = c.feats.filter((f) => !featDef(f)?.combat).length;
  if (nonCombat > picks.general) out.push(`Fighter bonus feats must be combat feats.`);
  const have: string[] = autoFeats(c.cls, c.level);
  for (const f of c.feats) {
    const p = featProblem(c, f, have);
    if (p) out.push(p);
    have.push(f);
  }
  for (const id of Object.values(c.equipment)) {
    if (!id) continue;
    const it = ITEMS[id];
    if (!it) out.push(`Unknown item: ${id}.`);
    else {
      const p = proficiencyProblem(c, it);
      if (p) out.push(p);
    }
  }
  return out;
}

// ------------------------------------------------------------------ level up

export interface LevelChoices {
  /** Extra ranks to add, by skill id. Missing: picked for you. */
  skills?: Record<string, number>;
  /** New feats (one, or several when the level gives several). Missing: picked for you. */
  feat?: string;
  feats?: string[];
  /** Required at levels 4 and 8: the ability that goes up by 1. */
  ability?: Ability;
}

/** Feat picks gained on reaching this level. */
export function featsAtLevel(c: Pick<Character, 'cls' | 'race'>, level: number): number {
  const a = featPicks({ ...c, level });
  const b = featPicks({ ...c, level: level - 1 });
  return a.general + a.combat - (b.general + b.combat);
}

/**
 * The new feat slots on reaching this level, general slots first: 'combat' is a fighter bonus slot, which takes only a
 * combat feat. Fighter 6 gives ['general', 'combat'].
 */
export function featSlotsAtLevel(c: Pick<Character, 'cls' | 'race'>, level: number): Array<'general' | 'combat'> {
  const a = featPicks({ ...c, level });
  const b = featPicks({ ...c, level: level - 1 });
  return [...Array<'general'>(Math.max(0, a.general - b.general)).fill('general'), ...Array<'combat'>(Math.max(0, a.combat - b.combat)).fill('combat')];
}

const nonCombatCount = (feats: string[]): number => feats.filter((f) => !featDef(f)?.combat).length;

/** One level up. Returns a new Character; throws with a plain reason when the XP or a choice is missing or wrong. */
export function levelUp(c: Character, choices: LevelChoices): Character {
  if (c.level >= MAX_LEVEL) throw new Error(`${c.name} is at the top level (${MAX_LEVEL}).`);
  if (c.xp < xpForLevel(c.level + 1)) throw new Error(`${c.name} needs ${xpForLevel(c.level + 1)} XP for level ${c.level + 1} (has ${c.xp}).`);
  const level = c.level + 1;
  if (level % 4 === 0 && !choices.ability) throw new Error(`Level ${level} raises one ability by 1: choose which.`);
  const before = derive(c).hpMax;
  const next: Character = { ...c, level, base: { ...c.base }, ranks: { ...c.ranks }, feats: [...c.feats], equipment: { ...c.equipment }, look: { ...c.look } };
  if (level % 4 === 0 && choices.ability) {
    next.base[choices.ability] += 1;
    // Keep the history when we have it (or the hero never had an increase), so skill points follow the Int of each level.
    const inc = increasesOf(c);
    if (inc || c.level < 4) (next as IncreaseHistory).increases = [...(inc ?? []), choices.ability];
  }
  // Skills: this level's points use this level's Int (SRD), never points for past levels.
  const pts = skillPointsAtLevel(next, level);
  if (choices.skills) {
    for (const [sk, n] of Object.entries(choices.skills)) next.ranks[sk] = (next.ranks[sk] ?? 0) + n;
    if (skillPointsSpent(next) - skillPointsSpent(c) > pts) throw new Error(`Level ${level} gives ${pts} skill points.`);
  } else {
    next.ranks = spreadRanks(c.cls, level, next.ranks, pts);
  }
  for (const [sk, r] of Object.entries(next.ranks)) if (r > maxRanks(c.cls, level, sk)) throw new Error(`${SKILLS[sk]?.name ?? sk} can have at most ${maxRanks(c.cls, level, sk)} ranks at level ${level}.`);
  // Feats.
  const gain = featsAtLevel(c, level);
  const picked = choices.feats ?? (choices.feat ? [choices.feat] : undefined);
  if (picked) {
    if (picked.length > gain) throw new Error(`Level ${level} gives ${gain} new feat${gain === 1 ? '' : 's'}.`);
    // A fighter bonus slot takes only a combat feat, so validBuild never finds too many other feats (D-306).
    const general = featPicks(next).general;
    const room = Math.max(general - featPicks(c).general, general - nonCombatCount(c.feats));
    if (nonCombatCount(picked) > room) throw new Error(`Level ${level} gives a fighter bonus feat: pick a combat feat for it.`);
    const have = [...allFeats(next)];
    for (const f of picked) {
      const p = featProblem(next, f, have);
      if (p) throw new Error(p);
      have.push(f);
      next.feats.push(f);
    }
  }
  if (next.feats.length < c.feats.length + gain) next.feats = autoFeatPicks(next, next.feats, c.feats.length + gain);
  next.hp = Math.max(0, c.hp + derive(next).hpMax - before);
  return next;
}

// ------------------------------------------------------------------ battle hand-off

export interface UnitGear {
  alchemistsFire?: number;
  /** Bag scrolls this hero reads, by scroll item id (D-344). */
  scrolls?: Record<string, number>;
  /** Bag potions this hero carries, by potion id (D-344). */
  potions?: Partial<Record<PotionId, number>>;
}

/** The bag scrolls and potions a hero carries into battle, as spell entries: scrolls first, then potions (D-344). */
function gearSpells(gear: UnitGear): SpellKnown[] {
  const out: SpellKnown[] = [];
  for (const id of SCROLL_IDS) {
    const n = gear.scrolls?.[id] ?? 0;
    if (n <= 0) continue;
    const sc = SCROLLS[id];
    out.push({ id: sc.spell, uses: n, dc: sc.spell === 'magicMissile' ? 0 : scrollDc(sc.level), level: sc.level, ...(sc.cl > 1 ? { cl: sc.cl } : {}), scroll: true });
  }
  for (const id of POTION_IDS) {
    const n = gear.potions?.[id] ?? 0;
    if (n > 0) out.push({ id, uses: n, dc: 0, level: POTIONS[id].level, cl: POTIONS[id].cl, potion: true });
  }
  return out;
}

/** The bag item a gear spell entry came from: a scroll item id, or the potion id itself. */
function gearItem(s: SpellKnown): string | undefined {
  if (s.potion) return s.id;
  if (s.scroll) return SCROLL_IDS.find((id) => SCROLLS[id].spell === s.id);
  return undefined;
}

/**
 * How a battle treats the party's spells. A practice fight (the Tutorial Arena, the new-game training fight) starts
 * every caster with full spells and leaves the uses spent since the last rest as they were.
 */
export interface SpellUse {
  practice?: boolean;
}

// ------------------------------------------------------------------ spells between rests (HR-REST)

/** The spentSpells key of a hero's own spell: the spell id, or scroll:<id> for a premade hero's own scroll. */
export const spentKey = (s: Pick<SpellKnown, 'id' | 'scroll'>): string => (s.scroll ? `scroll:${s.id}` : s.id);

/** The spells a hero has of its own after a rest: cast spells, and a premade hero's own scroll. Not bag scrolls. */
export function ownSpells(c: Character): SpellKnown[] {
  const def = c.premadeId ? premadeDef(c.premadeId) : undefined;
  // A premade cleric, paladin or ranger also gets its class spells (D-301), after the stat block's own.
  return (def ? [...(def.spells ?? []), ...premadeDivine(c)] : derive(c).spells).map((s) => ({ ...s }));
}

/** The spells with the uses spent since the last rest taken off (the first entry of a key loses its uses first). */
function takeSpent(list: SpellKnown[], spent: Record<string, number> | undefined): SpellKnown[] {
  if (!spent) return list;
  const owed: Record<string, number> = { ...spent };
  return list.map((s) => {
    const k = spentKey(s);
    const n = Math.min(s.uses, Math.max(0, owed[k] ?? 0));
    if (!n) return s;
    owed[k] -= n;
    return { ...s, uses: s.uses - n };
  });
}

export interface SpellCount {
  id: SpellId;
  scroll: boolean;
  left: number;
  max: number;
}

/** Each of a hero's own spells with the uses left until the next rest, and the full count. */
export function spellsLeft(c: Character): SpellCount[] {
  const full = ownSpells(c);
  const now = takeSpent(full, c.spentSpells);
  return full.map((s, i) => ({ id: s.id, scroll: !!s.scroll, left: now[i].uses, max: s.uses }));
}

/** True when a hero has spent a spell use since the last rest. */
export const spellsSpent = (c: Character): boolean =>
  spellsLeft(c).some((s) => s.left < s.max) || Object.keys(c.spentSpells ?? {}).some((k) => k.startsWith('ability:'));

/** SRD evasion: rogues from 2nd level, rangers from 9th. */
export const hasEvasion = (cls: ClassId, level: number): boolean => (cls === 'rogue' && level >= 2) || (cls === 'ranger' && level >= 9);

/** The reserve feats a hero has, as battle spell entries (D-339). They never spend a use. */
export function reserveSpells(feats: string[]): SpellKnown[] {
  return (Object.keys(RESERVE) as ReserveId[])
    .filter((id) => feats.includes(RESERVE[id].feat))
    .map((id) => ({ id, uses: 1, dc: 0, level: 0, reserve: true }));
}

const toAttack = (a: SheetAttack, bonus = a.bonus): Attack => ({
  name: a.name, bonus, dice: parseDice(a.dice), dmgMod: a.dmgMod, crit: parseCrit(a.crit), mode: a.mode,
  rangeIncrement: a.rangeIncrement, crossbow: a.crossbow || undefined, twoHanded: a.twoHanded, dmgType: a.dmgType,
  ...(a.rune ? { rune: a.rune } : {}),
});

/**
 * The hero as a battle unit (side 'haterades', decision D-007). Premade heroes return their HATERADES def with current HP.
 * HP is the current HP (at least 1); the battle treats it as the unit's maximum.
 * Spells: the hero's own spells with the uses spent since the last rest taken off (a spent spell stays in the list
 * with 0 uses, so the spellbook can say "0 left"), then the bag scrolls. A practice fight gets full spells.
 */
export function toUnitDef(c: Character, gear: UnitGear = {}, use: SpellUse = {}): UnitDef {
  const hp = Math.max(1, c.hp);
  const scrolls = gearSpells(gear);
  if (c.premadeId) {
    const def = premadeDef(c.premadeId);
    if (def) {
      const own = ownSpells(c);
      const spells = [...(use.practice ? own : takeSpent(own, c.spentSpells)), ...scrolls, ...reserveSpells([...def.feats])];
      const fire = (def.alchemistsFire ?? 0) + (gear.alchemistsFire ?? 0);
      return {
        ...def, hp: Math.min(hp, def.hp), maxHp: def.hp, spells: spells.length ? spells : undefined, alchemistsFire: fire || undefined,
        evasion: hasEvasion(c.cls, c.level) || undefined,
        ...abilitiesLeft(classAbilities(c.cls, c.level, racialScores(c)), use.practice ? undefined : c.spentSpells),
        favoredEnemies: c.cls === 'ranger' ? favoredEnemies(c) : def.favoredEnemies,
      };
    }
  }
  const s = derive(c);
  const first = c.name.split(' ')[0];
  const feats = s.feats;
  const melee = s.attacks.filter((a) => a.mode === 'melee');
  const main = melee[0];
  const own = s.spells.map((x) => ({ ...x }));
  // Reserve feats (D-339) go after the bag scrolls: applyBattleResult reads own spells, then scrolls, by position.
  const spells = [...(use.practice ? own : takeSpent(own, c.spentSpells)), ...scrolls, ...reserveSpells(feats)];
  const ranged = s.attacks.some((a) => a.mode === 'projectile');
  return {
    id: unitIdFor(c),
    name: c.name,
    short: first.length > 10 ? first.slice(0, 10) : first,
    side: 'haterades',
    type: 'humanoid',
    race: s.race.name,
    size: s.size === 'Small' ? 'small' : undefined, // one square either way (D-332)
    label: labelOf(c),
    hp: Math.min(hp, s.hpMax),
    maxHp: s.hpMax,
    ac: s.ac.total,
    touchAc: s.touch.total,
    flatFootedAc: s.flatFooted.total,
    dexMod: s.mods.dex,
    strMod: s.mods.str,
    init: s.init.total,
    speedFt: s.speed,
    fort: s.saves.fort.total,
    ref: s.saves.ref.total,
    will: s.saves.will.total,
    feats,
    bab: s.bab,
    sneakAttack: s.sneakAttack ? parseDice(s.sneakAttack) : undefined,
    attacks: s.attacks.map((a) => toAttack(a)),
    fullAttack: main && main.iterative.length > 1 ? main.iterative.map((b) => toAttack(main, b)) : undefined,
    concentration: s.skills.find((k) => k.id === 'concentration')!.total,
    escapeArtist: s.skills.find((k) => k.id === 'escapeArtist')?.total,
    evasion: hasEvasion(c.cls, c.level) || undefined,
    spells: spells.length ? spells : undefined,
    alchemistsFire: gear.alchemistsFire || undefined,
    art: c.look.art,
    ...abilitiesLeft(s.daily, use.practice ? undefined : c.spentSpells),
    favoredEnemies: c.cls === 'ranger' ? favoredEnemies(c) : undefined,
    prefersRanged: c.cls === 'wizard' || c.cls === 'sorcerer' || (c.cls === 'ranger' && ranged) || undefined,
  };
}

/**
 * The whole party as battle units, sharing out the bag's consumables: alchemist's fire goes to the scout (or the
 * best Dex), each scroll stack to the first hero whose class casts the spell, potions round the party (D-344).
 */
export function partyUnitDefs(party: Party, use: SpellUse = {}): UnitDef[] {
  const m = party.members;
  const gear: UnitGear[] = m.map(() => ({}));
  const fire = party.bag.alchemistsFire ?? 0;
  if (fire > 0 && m.length) {
    let i = m.findIndex((c) => c.role === 'scout');
    if (i < 0) i = m.reduce((best, c, j) => (racialScores(c).dex > racialScores(m[best]).dex ? j : best), 0);
    gear[i].alchemistsFire = fire;
  }
  // Each scroll stack goes to the first hero whose class casts that spell in the game (D-344).
  for (const id of SCROLL_IDS) {
    const n = party.bag[id] ?? 0;
    const spell = SCROLLS[id].spell;
    const i = m.findIndex((c) => Object.values(BATTLE_SPELLS[c.cls] ?? {}).some((list) => list.includes(spell)));
    if (n > 0 && i >= 0) gear[i].scrolls = { ...gear[i].scrolls, [id]: n };
  }
  // Potions go round the party one at a time, in party order. Enlarge Person goes to the melee classes first (D-344).
  const melee: ClassId[] = ['fighter', 'barbarian', 'paladin', 'ranger'];
  let next = 0;
  for (const id of POTION_IDS) {
    let n = party.bag[id] ?? 0;
    const order = id === 'potionEnlarge' ? [...m.keys()].sort((a, b) => Number(!melee.includes(m[a].cls)) - Number(!melee.includes(m[b].cls)) || a - b) : [...m.keys()];
    let k = id === 'potionEnlarge' ? 0 : next;
    while (n > 0 && order.length) {
      const i = order[k % order.length];
      gear[i].potions = { ...gear[i].potions, [id]: (gear[i].potions?.[id] ?? 0) + 1 };
      k += 1;
      n -= 1;
    }
    if (id !== 'potionEnlarge') next = k;
  }
  // Unit ids must be unique in a battle, even for a broken old save with two heroes of one id.
  const seen = new Set<string>();
  return m.map((c, i) => {
    const def = toUnitDef(c, gear[i], use);
    let id = def.id;
    for (let k = 2; seen.has(id); k++) id = `${def.id}-${k}`;
    seen.add(id);
    return id === def.id ? def : { ...def, id };
  });
}

/**
 * Best skill total in the party for each skill, for story checks (StoryState.skills). Two more check names come from
 * feats (D-307): `tracking` is the best Survival of a hero with Track (no entry without one: an SRD hero
 * without Track cannot follow a hard trail), and `endurance` is the best Con bonus, +4 for a hero with Endurance.
 */
export function partySkills(party: Party): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of party.members) {
    if (c.premadeId) continue;
    const s = derive(c);
    for (const sk of s.skills) out[sk.id] = Math.max(out[sk.id] ?? -99, sk.total);
    if (s.feats.includes('Track')) out.tracking = Math.max(out.tracking ?? -99, s.skills.find((k) => k.id === 'survival')?.total ?? 0);
    out.endurance = Math.max(out.endurance ?? -99, s.mods.con + (s.feats.includes('Endurance') ? 4 : 0));
  }
  return out;
}

// ------------------------------------------------------------------ the suggested party

const SUGGESTED: Array<Omit<NewCharOpts, 'method'> & { role: PartyRole }> = [
  { name: 'Maren Holt', race: 'human', cls: 'fighter', role: 'lead', base: { str: 16, dex: 13, con: 14, int: 10, wis: 10, cha: 8 } },
  { name: 'Nim Ashbrook', race: 'halfling', cls: 'rogue', role: 'scout', base: { str: 10, dex: 16, con: 12, int: 14, wis: 10, cha: 9 } },
  { name: 'Sorrel Vane', race: 'elf', cls: 'wizard', role: 'caster', base: { str: 8, dex: 14, con: 12, int: 16, wis: 11, cha: 10 } },
  { name: 'Hild Stonebrow', race: 'dwarf', cls: 'cleric', role: 'healer', base: { str: 14, dex: 10, con: 13, int: 8, wis: 16, cha: 10 } },
];

/**
 * Scores for a new hero of this race and class: the suggested party's own scores when one of them has the same race and
 * class (so the suggested party plays as it was balanced, D-012), otherwise suggestedScores for the class.
 */
export function suggestedBase(race: RaceId, cls: ClassId): Abilities {
  const s = SUGGESTED.find((o) => o.race === race && o.cls === cls);
  return s ? { ...s.base } : suggestedScores(cls);
}

/** Four sensible level-3 heroes, one per story role, each inside the 25-point budget. */
export function suggestedParty(): Character[] {
  return SUGGESTED.map((o) => newCharacter({ ...o, method: 'pointBuy' }));
}

/**
 * "Suggested party": fill only the empty role slots with the suggested heroes. Heroes already made stay, and no name
 * or id is used twice (a taken name gets the race's next free name). Returns a new record; the input is not changed.
 */
export function fillSuggested(slots: Partial<Record<PartyRole, Character>>): Partial<Record<PartyRole, Character>> {
  const out = { ...slots };
  const kept = Object.values(slots).filter((c): c is Character => !!c);
  const names = kept.map((c) => c.name);
  const ids = kept.map((c) => c.id);
  for (const o of SUGGESTED) {
    if (out[o.role]) continue;
    const name = freshName(o.race, names, o.name);
    const c = newCharacter({ ...o, name, id: heroId(name, ids), method: 'pointBuy' });
    out[o.role] = c;
    names.push(c.name);
    ids.push(c.id);
  }
  return out;
}

/** Starting bag for a custom party: every member's kit extras. */
export function startingBag(members: Character[]): Record<string, number> {
  const bag: Record<string, number> = {};
  for (const c of members) for (const [id, n] of Object.entries(STARTING_KITS[c.cls].bag)) bag[id] = (bag[id] ?? 0) + n;
  return bag;
}

/** 25-point scores that suit a class: 16, 14, 13 in its key abilities, 10, 10 and an 8 in the least useful one. */
export function suggestedScores(cls: ClassId): Abilities {
  const keys = CLASSES[cls].keyAbilities;
  const rest = ABILITIES.filter((a) => !keys.includes(a));
  const dump: Ability = rest.includes('cha') ? 'cha' : rest.includes('str') ? 'str' : rest[rest.length - 1];
  const out = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } as Abilities;
  [16, 14, 13].forEach((v, i) => {
    if (keys[i]) out[keys[i]] = v;
  });
  out[dump] = 8;
  return out;
}

/** What the battle hands back for one hero (a Unit from src/rules/battle.ts fits). */
export interface BattleSurvivor {
  id: string;
  hp: number;
  down: boolean;
  alchemistsFire?: number;
  spells?: SpellKnown[];
  /** Class abilities as the battle left them (uses left). */
  rage?: RageAbility;
  smite?: SmiteAbility;
  turnUndead?: TurnAbility;
  layOnHands?: LayOnHandsAbility;
  music?: MusicAbility;
  /** Hit points a rage still in effect added: they go when the rage ends, so they do not carry over (D-297). */
  rageHp?: number;
}

/**
 * After a battle: copy each hero's HP back (a downed hero keeps 0 HP), take used alchemist's fire and scrolls out of
 * the bag, and count the hero's own spell uses spent (HR-REST: they come back only with a rest). Premade heroes'
 * own prototype flasks (Pell's 2) refill each battle, so only bag flasks they used are taken. A practice fight
 * (SpellUse.practice) counts no own spell use: it started with full spells. Bag scrolls are used up either way.
 * Mutates the party; call it inside session.update.
 */
export function applyBattleResult(party: Party, units: BattleSurvivor[], use: SpellUse = {}): void {
  const start = partyUnitDefs(party, use);
  const premadeStart = party.members.map((c) => (c.premadeId ? premadeDef(c.premadeId) : undefined));
  let fireUsed = 0;
  const gearUsed: Record<string, number> = {};
  party.members.forEach((c, i) => {
    const u = units.find((x) => x.id === start[i].id);
    if (!u) return;
    const max = derive(c).hpMax;
    // A rage still on at the end of the fight ends now: its hit points go, but not below 1 (HR-RAGE).
    const raw = u.rageHp ? Math.max(Math.min(u.hp, 1), u.hp - u.rageHp) : u.hp;
    c.hp = u.down ? 0 : Math.max(0, Math.min(max, raw));
    // Daily class abilities used in this fight stay used until the party rests, like spells (D-297, D-298).
    // A practice fight started with full uses and counts none.
    if (!use.practice) {
      for (const id of ABILITY_IDS) {
        const before = start[i][id]?.uses ?? 0;
        const used = Math.max(0, before - (u[id]?.uses ?? before));
        if (!used) continue;
        const spent = (c.spentSpells ??= {});
        spent[abilityKey(id)] = (spent[abilityKey(id)] ?? 0) + used;
      }
    }
    const own = premadeStart[i];
    const fireFromBag = (start[i].alchemistsFire ?? 0) - (own?.alchemistsFire ?? 0);
    const fireLeft = u.alchemistsFire ?? 0;
    // Built-in flasks are thrown first, so bag flasks count as used only when fewer are left than the bag gave.
    fireUsed += Math.max(0, fireFromBag - Math.min(fireLeft, fireFromBag));
    // Spells: the unit keeps the entries of its def in order (the hero's own spells, then the bag scrolls),
    // so each entry's uses before and after tell what was cast from it.
    const before = start[i].spells ?? [];
    const after = u.spells;
    if (!after || after.length !== before.length) return;
    const ownCount = ownSpells(c).length;
    const spent: Record<string, number> = { ...c.spentSpells };
    before.forEach((s, k) => {
      const used = Math.max(0, s.uses - Math.max(0, after[k].uses));
      if (!used) return;
      if (k >= ownCount) {
        const id = gearItem(s);
        if (id) gearUsed[id] = (gearUsed[id] ?? 0) + used;
      } else if (!use.practice) spent[spentKey(s)] = (spent[spentKey(s)] ?? 0) + used;
    });
    if (Object.keys(spent).length) c.spentSpells = spent;
  });
  const take = (id: string, n: number): void => {
    if (n <= 0) return;
    const left = (party.bag[id] ?? 0) - n;
    if (left > 0) party.bag[id] = left;
    else delete party.bag[id];
  };
  take('alchemistsFire', fireUsed);
  for (const [id, n] of Object.entries(gearUsed)) take(id, n);
}

/** Every spell use comes back (a campfire, a rest coin or the Lantern Inn, HR-REST). Mutates the party. */
export function restoreSpells(party: Party): void {
  for (const m of party.members) delete m.spentSpells;
}
