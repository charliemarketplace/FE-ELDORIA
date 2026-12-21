/**
 * Resting: how the party gets its hit points and spells back between fights. Pure TypeScript (no DOM, no Phaser).
 *
 * Three ways, each with its own cost (house rule HR-REST):
 * - Campfire (on the field): free. The best healer in the party makes a Heal check, DC 15 (the SRD's long-term care
 *   DC). On a success every hero is back to full; on a miss each hero gets back half the hit points they lost.
 *   One camp between fights: after a camp the party must fight (win or lose) before it can camp again.
 * - The Lantern Inn (Eldoria Market): INN_FEE gp a hero. Full hit points, no roll.
 * - A rest coin (story flag rest_coins): full hit points, no roll, at any campfire or the inn.
 * Spells are prepared again in every case: each hero's spentSpells is cleared (restoreSpells). Spell uses spent in a
 * fight stay spent until then, also a premade hero's own scroll (Ilsabet's Melf's Acid Arrow). Bag scrolls are used up for good.
 * Daily class abilities (rage, smite evil, turn undead) are in the same record and come back the same way (D-297).
 */
import { SPELLS } from '../rules/battle';
import { derive, restoreSpells, spellsLeft, spellsSpent, type SpellCount } from './character';
import type { GameState, Party } from './types';

/** Gold a hero for a night at the Lantern Inn: a good room and meal (SRD about 3 gp) and the temple healer's care. */
export const INN_FEE = 10;
/** The SRD's DC for long-term care with the Heal skill. */
export const CAMP_HEAL_DC = 15;

export type RestKind = 'camp' | 'inn' | 'coin';

export interface HeroHp {
  name: string;
  hp: number;
  max: number;
}

export interface RestResult {
  kind: RestKind;
  /** The Heal check at a campfire. */
  check?: { roll: number; mod: number; total: number; dc: number; success: boolean; healer: string };
  /** Hit points each hero got back, in party order. */
  healed: Array<{ name: string; gained: number; hp: number; max: number }>;
  /** Plain lines for the rest window and the log. */
  lines: string[];
}

const firstName = (n: string): string => n.split(' ')[0];

export function partyHp(party: Party): HeroHp[] {
  return party.members.map((m) => ({ name: m.name, hp: m.hp, max: derive(m).hpMax }));
}

/** True when any hero is below full hit points. */
export const partyHurt = (party: Party): boolean => partyHp(party).some((h) => h.hp < h.max);

/** True when any hero has spent a spell use since the last rest. */
export const partySpent = (party: Party): boolean => party.members.some((m) => spellsSpent(m));

/** True when a rest would change something: a hero is hurt or has spent a spell. */
export const partyNeedsRest = (party: Party): boolean => partyHurt(party) || partySpent(party);

/** Each caster's own spells with the uses left until the next rest, in party order. Heroes with no spell are left out. */
export function partySpells(party: Party): Array<{ name: string; spells: SpellCount[] }> {
  return party.members.map((m) => ({ name: m.name, spells: spellsLeft(m) })).filter((x) => x.spells.length);
}

/** One caster's spells for the rest window: "Magic Missile 2 of 6, Melf's Acid Arrow scroll 0 of 1". */
export const spellCountText = (spells: SpellCount[]): string =>
  spells.map((x) => `${SPELLS[x.id].name}${x.scroll ? ' scroll' : ''} ${x.left} of ${x.max}`).join(', ');

export const innCost = (party: Party): number => INN_FEE * party.members.length;

export const restCoins = (state: GameState): number => Math.max(0, Number(state.story.flags.rest_coins ?? 0) || 0);

/** The hero who makes the camp Heal check, and the bonus. Premade heroes have no skill list: they roll with +0. */
export function campHealer(party: Party): { name: string; mod: number } {
  let best: { name: string; mod: number } | null = null;
  for (const m of party.members) {
    if (m.premadeId) continue;
    const sk = derive(m).skills.find((s) => s.id === 'heal');
    const mod = sk?.total ?? 0;
    if (!best || mod > best.mod) best = { name: m.name, mod };
  }
  return best ?? { name: party.members[0]?.name ?? 'The party', mod: 0 };
}

/** Why the party cannot camp now, or null when it can. */
export function campBlocked(state: GameState): string | null {
  if (state.campedSinceFight) return 'The party has already camped since its last fight. Fight a battle before you camp again, or stay at the inn.';
  return null;
}

function heal(party: Party, share: (lost: number) => number): RestResult['healed'] {
  return party.members.map((m) => {
    const max = derive(m).hpMax;
    const lost = Math.max(0, max - m.hp);
    const gained = Math.min(lost, share(lost));
    m.hp = Math.min(max, m.hp + gained);
    return { name: m.name, gained, hp: m.hp, max };
  });
}

/**
 * Make camp. Changes the state it is given (call inside Session.update) and rolls one d20.
 * Throws when the party has camped since its last fight.
 */
export function campRest(state: GameState, d20: () => number): RestResult {
  const blocked = campBlocked(state);
  if (blocked) throw new Error(blocked);
  const healer = campHealer(state.party);
  const roll = d20();
  const total = roll + healer.mod;
  const success = total >= CAMP_HEAL_DC;
  const healed = heal(state.party, (lost) => (success ? lost : Math.ceil(lost / 2)));
  restoreSpells(state.party);
  state.campedSinceFight = true;
  const sign = healer.mod >= 0 ? `+ ${healer.mod}` : `- ${-healer.mod}`;
  const lines = [
    `${firstName(healer.name)} tends the wounds: Heal check d20 ${roll} ${sign} = ${total} vs DC ${CAMP_HEAL_DC}, ${success ? 'success' : 'miss'}.`,
    success ? 'Everyone sleeps well and wakes at full hit points.' : 'A rough night: each hero gets back half the hit points they lost.',
    'Spells are prepared again: every spell use is back.',
  ];
  return { kind: 'camp', check: { roll, mod: healer.mod, total, dc: CAMP_HEAL_DC, success, healer: healer.name }, healed, lines };
}

/** Stay the night at the inn: full hit points for innCost gold. Throws when the gold is short. Changes the state. */
export function innRest(state: GameState): RestResult {
  const cost = innCost(state.party);
  const gold = Number(state.story.flags.gold ?? 0);
  if (gold < cost) throw new Error(`A night at the inn costs ${cost} gp. The party has ${gold} gp.`);
  state.story.flags.gold = gold - cost;
  const healed = heal(state.party, (lost) => lost);
  restoreSpells(state.party);
  delete state.campedSinceFight;
  return { kind: 'inn', healed, lines: [`The party pays ${cost} gp for rooms, a hot meal and the healer's care.`, 'Everyone wakes at full hit points. Spells are prepared again: every spell use is back.'] };
}

/** Spend one rest coin: full hit points, no roll. Throws with no coin. Changes the state. */
export function coinRest(state: GameState): RestResult {
  const n = restCoins(state);
  if (n < 1) throw new Error('The party has no rest coin.');
  state.story.flags.rest_coins = n - 1;
  const healed = heal(state.party, (lost) => lost);
  restoreSpells(state.party);
  return { kind: 'coin', healed, lines: ['The rest coin glows and goes dark. Everyone is fully rested, as after a full night.', 'Spells are prepared again: every spell use is back.'] };
}

/** The one-time line after the first fight that leaves a hero hurt or a spell spent (battle result window). */
export const REST_HINT =
  'Heroes stay hurt after a fight, and spent spells stay spent. Rest to get them back: at a campfire (free, with a Heal check), with a rest coin, or at the Lantern Inn in Eldoria Market (10 gp a hero, always full).';
