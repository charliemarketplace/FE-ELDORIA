/**
 * The square menu (D-271): A on a square in a fight opens a short list of what the hero can do there. No Phaser
 * here, so the tests can check it. BattleScene draws the list and runs the pick.
 *
 * - A live foe: Attack (with the action used last when it reaches, else the first one that does), Lay on hands on an
 *   adjacent undead (D-322), Details, Danger.
 * - An open square: Move here (or 5-foot step), each area spell that can land there, the flask.
 * - A door or palisade next to the hero: Open door or Smash.
 * - The hero's own square: Stand up or Break free, Rage, Turn undead (D-303), Inspire courage and Lay on hands
 *   (D-322, D-323), the spells cast on the hero's own
 *   square (Bless, a cure), Withdraw (retreat, with a line on what it does, D-284), Equip, Spellbook for a caster
 *   (D-286), Undo, End turn (End turn first once the hero has moved).
 * - An ally: Lay on hands when it is next to the hero (D-322), each cure spell that can reach it, after a walk when it
 *   is not next to the hero (D-303).
 * - A foe, for a caster with spells off the starred ring: All spells, which opens the book (D-286).
 * - Any other square (an ally, a wall, out of reach): the map menu, as in Fire Emblem (D-275): Back to hero, Danger
 *   area (every foe), Undo, End turn; with Units, Status and Options as in Lex Talionis (D-277).
 */
import { SPELLS, type Battle } from '../rules/battle';
import { samePos, type Pos } from '../rules/grid';
import { isPotion, type Unit } from '../rules/units';
import { heroActs, sameAct, type Act } from './actionBar';
import { isCure, planTap, type Plan, type TapMode, type TapOptions } from './tapPlan';
import { knownSpells } from './spellBook';

/** Spells with uses left that are not on the starred ring (D-286): the book is the way to them. */
function offRing(u: Unit, o: TapOptions): number {
  if (!o.ring) return 0;
  return knownSpells(u).filter((s) => s.uses > 0 && !o.ring!.includes(s.id)).length;
}

export type MenuId = 'attack' | 'move' | 'cast' | 'throw' | 'door' | 'smash' | 'rise' | 'withdraw' | 'undo' | 'end' | 'details' | 'danger' | 'hero' | 'units' | 'status' | 'options' | 'equip' | 'book' | 'rage' | 'turn' | 'sing' | 'lay' | 'open' | 'leave' | 'full' | 'auto';

export interface MenuItem {
  id: MenuId;
  label: string;
  /** The action the item uses (attack, cast, throw). */
  act?: Act;
  /** The preview the item shows; Confirm (or A again) runs it. */
  plan?: Plan;
  /** A short line under the label that says what the item does (D-284). */
  sub?: string;
}

/** The tap options that aim one action: the mode, the weapon or the spell. */
export function optionsFor(o: TapOptions, act: Act): TapOptions {
  const mode: TapMode = act.kind === 'spell' ? 'spell' : act.kind === 'flask' ? 'throw' : 'move';
  return { ...o, mode, weapon: act.kind === 'weapon' ? act.index : o.weapon, spell: act.kind === 'spell' ? act.id : o.spell };
}

const hits = (p: Plan | null): p is Plan => !!p && (p.kind === 'attack' || p.kind === 'cast' || p.kind === 'throw');

/** The first action that reaches foe f, the current one first. */
export function attackOn(b: Battle, u: Unit, f: Unit, o: TapOptions, cur: Act): { act: Act; plan: Plan } | null {
  const acts = heroActs(b, u, o.ring);
  const order = [cur, ...acts.filter((a) => !sameAct(a, cur))];
  for (const act of order) {
    if (act.kind !== 'weapon' && !acts.some((a) => sameAct(a, act))) continue;
    const plan = planTap(b, u, f.pos, optionsFor(o, act));
    if (!hits(plan)) continue;
    // The planner may pick another weapon than the one asked for (a bow when the sword does not reach).
    const used: Act = plan.kind === 'attack' && act.kind === 'weapon' && plan.weapon !== act.index ? { kind: 'weapon', index: plan.weapon, power: false } : act;
    return { act: used, plan };
  }
  return null;
}

export function squareMenu(b: Battle, u: Unit, t: Pos, o: TapOptions, cur: Act): MenuItem[] {
  const items = squareItems(b, u, t, o, cur);
  return items.length ? items : mapMenu(b);
}

/** The map menu: what A gives where the square itself offers nothing. */
export function mapMenu(b: Battle): MenuItem[] {
  // As the Lex Talionis map menu (Unit, Objective, Options, End), with the hero and the danger area first.
  const items: MenuItem[] = [
    { id: 'hero', label: 'Back to hero' }, { id: 'units', label: 'Units' }, { id: 'status', label: 'Status' },
    { id: 'danger', label: 'Danger area (all foes)' }, { id: 'options', label: 'Options' },
  ];
  if (b.canUndo()) items.push({ id: 'undo', label: 'Undo' });
  items.push({ id: 'end', label: 'End turn' });
  return items;
}

function squareItems(b: Battle, u: Unit, t: Pos, o: TapOptions, cur: Act): MenuItem[] {
  const items: MenuItem[] = [];
  const there = b.seenAt(t);
  const walk: TapOptions = { ...o, mode: 'move' };
  if (there && !there.down && there.side !== u.side) {
    const hit = attackOn(b, u, there, o, cur);
    if (hit) items.push({ id: 'attack', label: hit.act.kind === 'spell' ? `Cast ${SPELLS[hit.act.id].name}` : hit.act.kind === 'flask' ? 'Throw flask' : 'Attack', ...hit });
    const lay = layItem(b, u, there);
    if (lay) items.push(lay);
    const more = offRing(u, o);
    if (more) items.push({ id: 'book', label: `All spells (${knownSpells(u).length})`, sub: `${more} not on L and R` });
    items.push({ id: 'details', label: 'Details', ...(hit ?? {}) });
    items.push({ id: 'danger', label: 'Danger area' });
    return items;
  }
  if (samePos(t, u.pos) || there === u) {
    if ((u.prone && !u.stuck) || (u.stuck && b.canFullAttack(u))) items.push({ id: 'rise', label: u.stuck ? 'Break free' : 'Stand up', plan: u.stuck ? { kind: 'breakFree' } : { kind: 'standUp' } });
    // A chest under the hero (D-348). The way off the field in the free sweep is a walk onto an EXIT square (D-354).
    if (b.canOpen(u, u.pos)) items.push({ id: 'open', label: lootLabel(b, u.pos), plan: { kind: 'open', at: u.pos } });
    items.push(...abilityItems(b, u));
    const lay = layItem(b, u, u);
    if (lay) items.push(lay);
    items.push(...castItems(b, u, t, o, (name) => (name === 'Bless' ? 'Cast Bless' : `Cast ${name} on yourself`), true));
    if (b.canWithdraw(u)) items.push({ id: 'withdraw', label: 'Withdraw (retreat)', sub: 'Whole turn: run up to twice your speed. Leaving this square draws no free attacks.' });
    items.push({ id: 'equip', label: 'Equip' });
    // D-359: every hero has the action book: star weapons, Power Attack, abilities, spells and items for L.
    items.push({ id: 'book', label: 'Action book', sub: 'Star what L steps through: weapons, abilities, spells, items' });
    if (b.canUndo()) items.push({ id: 'undo', label: 'Undo' });
    // After a move, End turn comes first, as Wait does in Fire Emblem (D-276): A A ends the turn.
    if (b.budget.moved) items.unshift({ id: 'end', label: 'End turn' });
    else items.push({ id: 'end', label: 'End turn' });
    return items;
  }
  if (there) {
    const lay = there.side === u.side ? layItem(b, u, there) : null;
    if (lay) items.push(lay);
    if (there.side === u.side && !there.down) items.push(...castItems(b, u, t, o, (name) => `Cast ${name} on ${there.short}`));
    return items;
  }
  const go = planTap(b, u, t, walk);
  if (go?.kind === 'move' || go?.kind === 'step') items.push({ id: 'move', label: go.kind === 'move' ? (go.mid ? 'Double move here' : 'Move here') : '5-foot step here', plan: go });
  else if (go?.kind === 'door') items.push({ id: 'door', label: 'Open door', plan: go });
  else if (go?.kind === 'open') items.push({ id: 'open', label: lootLabel(b, go.at), plan: go });
  else if (go?.kind === 'smash') items.push({ id: 'smash', label: 'Smash', plan: go });
  for (const act of heroActs(b, u, o.ring)) {
    if (act.kind === 'weapon') continue;
    const plan = planTap(b, u, t, optionsFor(o, act));
    if (plan?.kind === 'cast') items.push({ id: 'cast', label: `Cast ${SPELLS[plan.spell].name} here`, act, plan });
    else if (plan?.kind === 'throw') items.push({ id: 'throw', label: 'Throw flask here', act, plan });
  }
  return items;
}

/** Rage and Turn undead on the hero's own square (D-303), with a line on what each does. */
function abilityItems(b: Battle, u: Unit): MenuItem[] {
  const items: MenuItem[] = [];
  if (b.canRage(u)) {
    const r = u.rage!;
    items.push({
      id: 'rage', label: `Rage (${r.uses} left today)`, plan: { kind: 'rage' },
      sub: `Free action. +4 Str and Con (+${2 * r.level} hp), +2 Will, -2 AC for ${5 + r.conMod} rounds; then fatigued.`,
    });
  }
  if (b.canTurn(u)) {
    const targets = b.turnTargets(u);
    items.push({
      id: 'turn', label: `Turn undead (${u.turnUndead!.uses} left today)`, plan: { kind: 'turn', targets: targets.map((x) => x.id) },
      sub: `Standard action. ${targets.length} undead within 60 ft. may flee for 10 rounds or be destroyed.`,
    });
  }
  if (b.canSing(u)) {
    const m = u.music!;
    const n = b.songTargets(u).length;
    items.push({
      id: 'sing', label: `Inspire courage (${m.uses} left today)`, plan: { kind: 'sing' },
      sub: `Standard action. You and ${n - 1} all${n - 1 === 1 ? 'y' : 'ies'} within 60 ft. get +${m.bonus} on attack and weapon damage while you sing, and 5 rounds after. Casting stops the song.`,
    });
  }
  return items;
}

/** Lay on hands on a creature (D-322): heal u or a hurt ally next to it, or touch an undead foe next to it. */
function layItem(b: Battle, u: Unit, t: Unit): MenuItem | null {
  if (!b.canLayOnHands(u, t.pos)) return null;
  const pool = u.layOnHands!.uses;
  if (t.type === 'undead' && t.side !== u.side) {
    return {
      id: 'lay', label: `Lay on hands (${pool} hp left today)`, plan: { kind: 'layOnHands', at: { ...t.pos } },
      sub: `Standard action. Touch attack: on a hit, up to ${Math.min(pool, Math.max(1, t.hp))} positive energy damage. A miss spends nothing.`,
    };
  }
  const gain = Math.min(pool, t.maxHp - t.hp);
  return {
    id: 'lay', label: t.id === u.id ? 'Lay on hands on yourself' : `Lay on hands on ${t.short}`, plan: { kind: 'layOnHands', at: { ...t.pos } },
    sub: `Standard action. Heals ${gain} hp (${pool} hp left today).`,
  };
}

/**
 * Each spell on the bar that can be cast on square t (a cure on an ally, after a walk when needed; Bless; Enlarge
 * Person). self: the hero's own square, where every potion the hero carries is drunk ("Drink ...", D-356); a potion
 * is never offered on an ally.
 */
function castItems(b: Battle, u: Unit, t: Pos, o: TapOptions, label: (name: string) => string, self = false): MenuItem[] {
  const items: MenuItem[] = [];
  for (const act of heroActs(b, u, o.ring)) {
    if (act.kind !== 'spell') continue;
    const potion = isPotion(act.id);
    if (potion ? !self : act.id !== 'bless' && act.id !== 'enlargePerson' && !isCure(act.id)) continue;
    const plan = planTap(b, u, t, optionsFor(o, act));
    if (plan?.kind === 'cast') items.push({ id: 'cast', label: potion ? `Drink ${SPELLS[plan.spell].name}` : label(SPELLS[plan.spell].name), act, plan });
  }
  return items;
}

/** "Open chest", or "Take the loot" for a loot bag on a body (D-354). */
function lootLabel(b: Battle, at: Pos): string {
  return b.lootAt(at)?.id.startsWith('body-') ? 'Take the loot' : 'Open chest';
}
