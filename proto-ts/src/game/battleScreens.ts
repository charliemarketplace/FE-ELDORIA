/**
 * The fight's map menu screens and the roll line (D-277), after the Lex Talionis build of Eldoria: its map menu
 * (app/engine/general_states.py: Unit, Objective, Options, End), its unit list (unit_menu) and its objective screen
 * (objective_menu.py). No Phaser here, so tests can check what each screen says.
 */
import type { AttackResult, Battle } from '../rules/battle';
import type { Unit } from '../rules/units';
import type { BattleSpeed } from '../rpg/types';
import { damageText, reachText } from './actionBar';

const sgn = (n: number): string => (n >= 0 ? `+${n}` : `${n}`);

export interface UnitRow {
  id: string;
  name: string;
  label: string;
  side: 'ally' | 'foe';
  hp: number;
  maxHp: number;
  ac: number;
  /** The first attack: name and damage. */
  weapon: string;
  /** Down, prone, stuck, burning, paralyzed, or ''. */
  state: string;
  /** Whose turn it is now. */
  now: boolean;
}

function stateOf(u: Unit): string {
  if (u.down) return 'Down';
  const s: string[] = [];
  if (u.paralyzedRounds > 0) s.push('Paralyzed');
  if (u.prone) s.push('Prone');
  if (u.stuck) s.push('Stuck');
  else if (u.entangled) s.push('Webbed');
  if (u.burning) s.push('Burning');
  return s.join(', ');
}

/** The Unit screen: every creature in the fight, heroes first, in turn order; the ones still standing first. */
export function unitRows(b: Battle, heroSide = 'haterades'): UnitRow[] {
  const cur = b.current();
  // Hidden groups (D-347): a foe that still sleeps is not listed.
  const order = b.order.map((id) => b.unit(id)).filter((u) => !u.dormant);
  const rows = order.map((u): UnitRow => {
    const a = u.attacks[0];
    return {
      id: u.id, name: u.name, label: u.label, side: u.side === heroSide ? 'ally' : 'foe', hp: Math.max(0, u.hp), maxHp: u.maxHp, ac: u.ac,
      weapon: a ? `${a.name} ${damageText(a)}` : '', state: stateOf(u), now: u === cur && !b.outcome(),
    };
  });
  const rank = (r: UnitRow) => (r.side === 'ally' ? 0 : 2) + (r.state === 'Down' ? 1 : 0);
  return rows.map((r, i) => ({ r, i })).sort((x, y) => rank(x.r) - rank(y.r) || x.i - y.i).map((x) => x.r);
}

/** The Status screen, as Lex Talionis's Objective screen: the round, how to win and lose, who stands, who acts next. */
export function statusLines(b: Battle, title: string, heroSide = 'haterades'): Array<[string, string]> {
  const allies = b.units.filter((u) => u.side === heroSide);
  const foes = b.units.filter((u) => u.side !== heroSide);
  const up = (us: Unit[]) => us.filter((u) => !u.down).length;
  const next: string[] = [];
  if (!b.outcome()) {
    for (let i = 0; next.length < 4 && i < b.order.length * 2; i++) {
      const u = b.unit(b.order[(b.turnIndex + i) % b.order.length]);
      if (!u.down && !next.includes(u.short)) next.push(u.short);
    }
  }
  return [
    ['Fight', title],
    ['Round', `${b.round}`],
    ['Win', 'Every foe down'],
    ['Lose', 'Every hero down'],
    ['Heroes', `${up(allies)} of ${allies.length} standing`],
    ['Foes', `${up(foes)} of ${foes.length} standing`],
    ...(next.length ? [['Turn order', next.join(', ')] as [string, string]] : []),
  ];
}

/** The Equip screen in a fight: each weapon with its numbers, and the armour line. */
export function equipRows(u: Unit): Array<{ index: number; icon: string; name: string; text: string }> {
  return u.attacks.map((a, index) => ({
    index, icon: a.mode === 'melee' ? '⚔' : '➹', name: a.name,
    text: `${sgn(a.bonus)} to hit, ${damageText(a)}, crit ${a.crit.threat < 20 ? `${a.crit.threat}-20` : '20'}/×${a.crit.mult}, ${reachText(a)}`,
  }));
}

/**
 * The roll line shown while an attack resolves: the die, the bonus, the total against AC, and what came of it.
 * "Brannoc: d20 14 +5 = 19 vs AC 16. Hit, 7 damage."
 */
export function rollLine(r: AttackResult, b: Battle): string {
  const who = b.unit(r.attacker).short;
  const bonus = r.total - r.natural;
  const head = `${who}: d20 ${r.natural} ${sgn(bonus)} = ${r.total} vs AC ${r.targetAc}.`;
  let end: string;
  if (r.missChance && !r.hit) end = `Hit, but lost to ${r.missChance.chance}% concealment`;
  else if (r.natural === 1) end = 'Natural 1, miss';
  else if (r.natural === 20) end = r.critConfirmed ? 'Natural 20, critical hit' : 'Natural 20, hit';
  else if (r.hit) end = r.critConfirmed ? 'Critical hit' : 'Hit';
  else end = 'Miss';
  if (r.hit) end += r.damage > 0 ? `, ${r.damage} damage` : ', no damage';
  if (r.downed) end += `. ${b.unit(r.target).short} falls`;
  return `${r.aoo ? 'Attack of opportunity. ' : ''}${head} ${end}.`;
}

export const SPEEDS: BattleSpeed[] = ['normal', 'fast', 'instant'];
export const SPEED_NAME: Record<BattleSpeed, string> = { normal: 'Normal', fast: 'Fast', instant: 'Instant' };

/** The next battle speed, wrapping round: Normal, Fast, Instant. */
export function nextSpeed(s: BattleSpeed): BattleSpeed {
  return SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length];
}
