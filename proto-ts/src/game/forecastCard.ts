/**
 * The two-sided battle forecast (D-276), after Fire Emblem's and the Lex Talionis build's attack box
 * (app/engine/ui_view.py, create_attack_info): the hero's attack on the left, the foe's best reply next turn on the
 * right, each with HP, damage, chance to hit, chance to crit and how many swings. No Phaser here, so tests can check it.
 */
import type { Battle } from '../rules/battle';
import type { Attack, Unit } from '../rules/units';

export interface Side {
  name: string;
  hp: number;
  maxHp: number;
  /** "4-11", or "-" when it cannot hurt. */
  dmg: string;
  weapon: string;
  hit: number;
  crit: number;
  /** Attacks in the routine (a full attack swings more than once): Fire Emblem's doubling mark. */
  times: number;
  /** HP left if every swing hits for its least / most damage. */
  after: [number, number];
}

/** Chance in % that one swing is a confirmed critical: a natural roll in the threat range that hits, then a confirm roll that hits. */
export function critPct(need: number, threat: number, hitPct: number, undead: boolean): number {
  if (undead) return 0;
  const threatPct = (21 - Math.max(threat, need)) * 5;
  return Math.max(0, Math.round((threatPct * hitPct) / 100));
}

function side(b: Battle, u: Unit, t: Unit, a: Attack, full: boolean, power: number, smite = false): Side {
  const f = b.forecast(u, t, a, full, power, smite);
  const times = f.attacks;
  return {
    name: u.short, hp: Math.max(0, u.hp), maxHp: u.maxHp, weapon: a.name,
    dmg: f.max > 0 ? (f.min === f.max ? `${f.min}` : `${f.min}-${f.max}`) : '-',
    hit: f.hitPct, crit: critPct(f.need, a.crit.threat, f.hitPct, t.type === 'undead'), times,
    after: [Math.max(0, t.hp - f.max * times), Math.max(0, t.hp - f.min * times)],
  };
}

/** The foe's attack that would do the most harm to u next turn, by chance to hit times average damage. */
export function bestReply(b: Battle, t: Unit, u: Unit): Attack | null {
  let best: Attack | null = null;
  let score = -1;
  for (const a of t.attacks) {
    const f = b.forecast(t, u, a, false, 0);
    const s = (f.hitPct / 100) * ((f.min + f.max) / 2);
    if (s > score) { score = s; best = a; }
  }
  return best;
}

export function duel(b: Battle, u: Unit, t: Unit, a: Attack, full: boolean, power: number, smite = false): { hero: Side; foe: Side | null } {
  const hero = side(b, u, t, a, full, power, smite);
  const r = t.down ? null : bestReply(b, t, u);
  return { hero, foe: r ? side(b, t, u, r, false, 0) : null };
}
