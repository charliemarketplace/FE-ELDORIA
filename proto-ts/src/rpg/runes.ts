/**
 * Rune work (D-346): the owner's pick on 2026-12-22, in place of premade magic weapons. A hero pays to work runes into
 * the weapon in its melee or ranged slot. No masterwork step comes first (owner, 2026-12-22).
 *
 * SRD prices: a weapon's magic is priced by its total bonus B (enhancement plus each special ability's bonus):
 * 2,000 gp x B squared. An upgrade pays the difference. An effect rune needs at least +1 enhancement (SRD).
 * Guild rank caps the total bonus: 1 at rank D, 2 at rank C, 3 at rank B and above. Rank F and E: no rune work.
 *
 * Effect runes (SRD +1 abilities): flaming (+1d6 fire), frost (+1d6 cold), shock (+1d6 electricity), keen (double
 * threat range; slashing or piercing weapons only), bane (+2 to hit and +2d6 damage against one kind of creature).
 *
 * A rune record belongs to the hero and holds the base item id: it works while that weapon is in the slot. Take the
 * weapon off and put it back, and the runes work again.
 *
 * Pure: no DOM, no Phaser. Tests: tests/runes.test.ts.
 */
import type { FavoredKind } from '../rules/units';
import { item, weapon } from './items';
import { guildRankOf, RANKS, type Rank } from './rank';
import type { Session } from './session';
import type { Character, RuneId, WeaponRunes } from './types';

export type RuneSlot = 'weapon' | 'ranged';

export const RUNES: Record<RuneId, { name: string; text: string }> = {
  flaming: { name: 'flaming', text: '+1d6 fire damage on each hit.' },
  frost: { name: 'frost', text: '+1d6 cold damage on each hit.' },
  shock: { name: 'shock', text: '+1d6 electricity damage on each hit.' },
  keen: { name: 'keen', text: 'Doubles the threat range for critical hits. Slashing or piercing weapons only.' },
  bane: { name: 'bane', text: '+2 to hit and +2d6 damage against one kind of creature you pick.' },
};
export const RUNE_IDS = Object.keys(RUNES) as RuneId[];

/** Kinds a bane rune can name. */
export const BANE_KINDS: FavoredKind[] = ['undead', 'goblinoid', 'orc', 'animal', 'magicalBeast', 'elemental', 'giant', 'vermin'];

/** SRD: a magic weapon's price for its total bonus. */
export const runePrice = (totalBonus: number): number => 2000 * totalBonus * totalBonus;

/** The total bonus of a rune record: enhancement plus one for each effect rune. */
export const totalBonus = (r: Pick<WeaponRunes, 'plus' | 'effects'> | undefined): number => (r ? r.plus + r.effects.length : 0);

/** The highest total bonus the rune service works at a guild rank. */
export function rankCap(rank: Rank): number {
  const i = RANKS.indexOf(rank);
  if (i < RANKS.indexOf('D')) return 0;
  if (rank === 'D') return 1;
  if (rank === 'C') return 2;
  return 3;
}

/** The runes on a hero's slot, when the weapon they were worked on is in it. */
export function runesFor(c: Pick<Character, 'runes' | 'equipment'>, slot: RuneSlot): WeaponRunes | undefined {
  const r = c.runes?.[slot];
  return r && c.equipment[slot] === r.item ? r : undefined;
}

/** SRD keen: slashing or piercing weapons only. */
const keenFits = (itemId: string): boolean => /slashing|piercing/.test(weapon(itemId)?.dmgType ?? '');

/** One step of rune work: +1 enhancement, or an effect rune (with its bane kind). */
export type RuneStep = { kind: 'plus' } | { kind: 'effect'; rune: RuneId; bane?: FavoredKind };

/** Why a step cannot be done now, or null when it can. */
export function runeProblem(c: Character, slot: RuneSlot, step: RuneStep, rank: Rank): string | null {
  if (c.premadeId) return 'Premade heroes keep their gear.';
  const id = c.equipment[slot];
  if (!id || !weapon(id)) return 'There is no weapon in that slot.';
  const now = runesFor(c, slot) ?? { item: id, plus: 0, effects: [] };
  const next = totalBonus(now) + 1;
  const cap = rankCap(rank);
  if (cap === 0) return 'Rune work opens at guild rank D.';
  if (next > cap) return `Rank ${rank} allows a total bonus of +${cap}.`;
  if (step.kind === 'plus') return now.plus >= 3 ? 'The enhancement is at its highest, +3.' : null;
  if (now.plus < 1) return 'An effect rune needs +1 enhancement first.';
  if (now.effects.includes(step.rune)) return `The weapon already has a ${RUNES[step.rune].name} rune.`;
  if (['flaming', 'frost', 'shock'].includes(step.rune) && now.effects.some((e) => ['flaming', 'frost', 'shock'].includes(e))) return 'A weapon takes one energy rune.';
  if (step.rune === 'keen' && !keenFits(id)) return 'Keen works only on a slashing or piercing weapon.';
  if (step.rune === 'bane' && (!step.bane || !BANE_KINDS.includes(step.bane))) return 'Pick a kind of creature for the bane rune.';
  return null;
}

/** The gold a step costs: the SRD price of the new total bonus less the price of the old one. */
export function stepPrice(c: Character, slot: RuneSlot): number {
  const t = totalBonus(runesFor(c, slot));
  return runePrice(t + 1) - runePrice(t);
}

/** The hero after one step of rune work (no gold change). Throws when the step cannot be done. */
export function workRune(c: Character, slot: RuneSlot, step: RuneStep, rank: Rank): Character {
  const problem = runeProblem(c, slot, step, rank);
  if (problem) throw new Error(problem);
  const id = c.equipment[slot]!;
  const now = runesFor(c, slot) ?? { item: id, plus: 0, effects: [] };
  const next: WeaponRunes = step.kind === 'plus'
    ? { ...now, plus: now.plus + 1, effects: [...now.effects] }
    : { ...now, effects: [...now.effects, step.rune], ...(step.rune === 'bane' ? { bane: step.bane } : {}) };
  return { ...c, runes: { ...c.runes, [slot]: next } };
}

/** Pay for one step and apply it to the hero. Returns the gold paid. Throws, changing nothing, when it cannot. */
export function buyRune(session: Session, charId: string, slot: RuneSlot, step: RuneStep): number {
  const i = session.state.party.members.findIndex((m) => m.id === charId);
  if (i < 0) throw new Error('No such hero.');
  const c = session.state.party.members[i];
  const next = workRune(c, slot, step, guildRankOf(session.state.story.flags));
  const price = stepPrice(c, slot);
  if (session.gold < price) throw new Error(`Rune work costs ${price} gp. The party has ${session.gold} gp.`);
  session.addGold(-price, 'rune work');
  session.update((s) => { s.party.members[i] = next; });
  return price;
}

/** Name the weapon in a slot (up to 20 characters; empty clears it). Needs rune work on it first. */
export function nameWeapon(c: Character, slot: RuneSlot, name: string): Character {
  const r = runesFor(c, slot);
  if (!r) throw new Error('Only a weapon with rune work can take a name.');
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, 20);
  return { ...c, runes: { ...c.runes, [slot]: { ...r, name: clean || undefined } } };
}

/** The weapon's name with its runes: the player's name, or "Longsword +1, flaming". */
export function runedName(itemId: string, r: WeaponRunes | undefined): string {
  const base = item(itemId).name;
  if (!r) return base;
  if (r.name) return r.name;
  const effects = r.effects.map((e) => (e === 'bane' && r.bane ? `bane (${r.bane})` : RUNES[e].name));
  return `${base} +${r.plus}${effects.length ? `, ${effects.join(', ')}` : ''}`;
}
