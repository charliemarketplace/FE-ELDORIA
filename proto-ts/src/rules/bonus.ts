/**
 * Typed bonuses with the SRD stacking rule (Basics: "Combining Magical Effects", "Bonus types"):
 * two bonuses of the same type do not stack; only the highest applies. Dodge bonuses, untyped
 * bonuses and circumstance bonuses from different sources stack. Penalties always stack.
 */
export type BonusType =
  | 'untyped' | 'dodge' | 'circumstance' | 'morale' | 'cover' | 'competence' | 'enhancement'
  | 'insight' | 'luck' | 'racial' | 'size' | 'deflection' | 'armor' | 'shield' | 'natural' | 'flanking';

export interface Bonus {
  label: string;
  value: number;
  type: BonusType;
  /** Where it comes from. Circumstance bonuses from the same source do not stack. */
  source?: string;
}

export const bonus = (label: string, value: number, type: BonusType = 'untyped', source?: string): Bonus => ({ label, value, type, source });

/** The bonuses that apply after stacking, in their original order. */
export function stack(list: Bonus[]): Bonus[] {
  const keep = new Set<Bonus>();
  const best = new Map<string, Bonus>();
  for (const b of list) {
    if (b.value < 0 || b.type === 'untyped' || b.type === 'dodge') {
      keep.add(b);
      continue;
    }
    const group = b.type === 'circumstance' ? `circumstance|${b.source ?? b.label}` : b.type;
    const prev = best.get(group);
    if (!prev || b.value > prev.value) best.set(group, b);
  }
  for (const b of best.values()) keep.add(b);
  return list.filter((b) => keep.has(b));
}

export const total = (list: Bonus[]): number => stack(list).reduce((s, b) => s + b.value, 0);
