import { CritSpec, DiceExpr, parseCrit, parseDice } from './dice';
import { Pos } from './grid';

export type Side = 'haterades' | 'monsters';
export type CreatureType = 'humanoid' | 'undead' | 'vermin';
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
}

export interface UnitDef {
  id: string;
  name: string;
  short: string;
  side: Side;
  type: CreatureType;
  race: string;
  label: string;
  hp: number;
  ac: number;
  dexMod: number;
  init: number;
  speedFt: number;
  fort: number;
  feats: string[];
  sneakAttack?: DiceExpr;
  attacks: Attack[];
  /** Full-round attack routine when the creature does not move (ghoul: bite and 2 claws). */
  fullAttack?: Attack[];
  /** Art slug: public/art/<art>-sprite.png and -portrait.png, made by scripts/import_art.py. */
  art?: string;
  /** AI hint: stand and shoot when it can. */
  prefersRanged?: boolean;
}

export interface Unit extends UnitDef {
  pos: Pos;
  maxHp: number;
  paralyzedRounds: number;
  down: boolean;
}

export function makeUnit(def: UnitDef, pos: Pos): Unit {
  return { ...def, pos: { ...pos }, maxHp: def.hp, paralyzedRounds: 0, down: false };
}

/** Shape of src/data/haterades-l3.json (exported from roll20/npcs/build.py in dnd-eldoria-story). */
export interface ExportedNpc {
  name: string;
  race: string;
  cls: string;
  level: number;
  hp: number;
  ac: number;
  init: number;
  speed: number;
  saves: { fort: number; ref: number; will: number };
  abilities: Record<string, number>;
  sneakAttack: string | null;
  feats: string[];
  attacks: Array<{ name: string; bonus: number; dice: string; dmgMod: number; crit: string; mode: AttackMode; rangeIncrement: string | null }>;
}

const abilityMod = (score: number): number => Math.floor((score - 10) / 2);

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
    dexMod: abilityMod(n.abilities.dex),
    init: n.init,
    speedFt: n.speed,
    fort: n.saves.fort,
    feats,
    sneakAttack: n.sneakAttack ? parseDice(n.sneakAttack) : undefined,
    attacks: n.attacks.map((a) => ({
      name: a.name,
      bonus: a.bonus,
      dice: parseDice(a.dice),
      dmgMod: a.dmgMod,
      crit: parseCrit(a.crit),
      mode: a.mode,
      rangeIncrement: a.rangeIncrement ? parseInt(a.rangeIncrement, 10) : undefined,
    })),
    ...extra,
  };
}
