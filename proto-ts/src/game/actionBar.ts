/**
 * The fight menu's action bar (D-257): what the hero uses on the next tap, in one line, and the list it cycles
 * through. No Phaser here, so the tests can check it. BattleScene draws the bar and keeps the pick per hero.
 *
 * - Each weapon, then the same melee weapon with Power Attack when the hero has the feat, and with smite evil while a
 *   paladin has a smite left (D-303).
 * - Each spell with uses left (Magic Missile hits any foe in range and sight, the one next to the caster too).
 * - Alchemist's fire, while the hero carries a flask.
 */
import { closeRange, mediumRange, SPELLS, type Battle } from '../rules/battle';
import { classOfLabel, FIGHT_ROLE } from '../rpg/srd';
import { casterLevelOf, isPotion, isReserve, missileCount, reservePower, type Attack, type SpellId, type Unit } from '../rules/units';

/** A class ability that L can put in hand (D-359): it previews at once on the hero (or the lay on hands target). */
export type AbilityId = 'rage' | 'turn' | 'sing' | 'lay';

export type Act =
  | { kind: 'weapon'; index: number; power: boolean; smite?: boolean }
  | { kind: 'spell'; id: SpellId }
  | { kind: 'ability'; id: AbilityId }
  | { kind: 'flask' };

/**
 * Every action the hero can pick, in the order the bar cycles them. ring (D-286): the hero's starred spells in their
 * order; only those with uses left go on the bar, once each. Without it, every spell with uses left.
 */
export function heroActs(b: Battle, u: Unit, ring?: SpellId[]): Act[] {
  const out: Act[] = [];
  u.attacks.forEach((a, index) => {
    out.push({ kind: 'weapon', index, power: false });
    if (b.powerAttackMax(u, a) > 0) out.push({ kind: 'weapon', index, power: true });
    if (b.canSmite(u, a)) out.push({ kind: 'weapon', index, power: false, smite: true });
  });
  // A reserve feat (D-339) is ready only while a spell of its kind has a use left (Battle.spell checks both).
  if (ring) {
    for (const id of ring) if (!isPotion(id) && b.spell(u, id)) out.push({ kind: 'spell', id });
  } else for (const s of u.spells ?? []) if (!s.potion && s.uses > 0 && (!s.reserve || b.spell(u, s.id))) out.push({ kind: 'spell', id: s.id });
  // Potions the hero carries (D-344) come after the spells, whatever the ring holds: they are not in the spellbook.
  for (const s of u.spells ?? []) if (s.potion && s.uses > 0) out.push({ kind: 'spell', id: s.id });
  if ((u.alchemistsFire ?? 0) > 0) out.push({ kind: 'flask' });
  return out;
}

export const sameAct = (a: Act, b: Act): boolean =>
  a.kind === b.kind &&
  (a.kind !== 'weapon' || (b.kind === 'weapon' && a.index === b.index && a.power === b.power && !!a.smite === !!b.smite)) &&
  (a.kind !== 'spell' || (b.kind === 'spell' && a.id === b.id)) &&
  (a.kind !== 'ability' || (b.kind === 'ability' && a.id === b.id));

/** The action after `cur` in the list (the first one when `cur` is not in it). `step` -1 goes back. */
export function nextAct(acts: Act[], cur: Act, step = 1): Act | undefined {
  if (!acts.length) return undefined;
  const i = acts.findIndex((a) => sameAct(a, cur));
  if (i < 0) return acts[0];
  return acts[(i + step + acts.length) % acts.length];
}

/**
 * The ring row over the forecast (D-286): the action before and after the current one, and the current one's place
 * on the bar ("3/5"). The neighbours are what L and R give next.
 */
export function ringPlace(acts: Act[], cur: Act): { prev: Act | null; next: Act | null; place: number; count: number } {
  const i = acts.findIndex((a) => sameAct(a, cur));
  if (acts.length < 2) return { prev: null, next: null, place: i + 1, count: acts.length };
  const at = i < 0 ? 0 : i;
  return {
    prev: acts[(at - 1 + acts.length) % acts.length],
    next: acts[i < 0 ? 0 : (at + 1) % acts.length],
    place: i + 1, count: acts.length,
  };
}

const sgn = (n: number): string => (n >= 0 ? `+${n}` : `${n}`);

/** Damage of one hit as dice text: "1d8+2". extra: flat damage on top (Power Attack). */
export function damageText(a: Attack, extra = 0): string {
  const m = a.dice.mod + a.dmgMod + extra;
  return `${a.dice.count}d${a.dice.sides}${m ? sgn(m) : ''}`;
}

/** How far a weapon reaches, as the bar shows it. */
export function reachText(a: Attack): string {
  if (a.mode === 'melee') return 'next to you';
  return `${a.rangeIncrement ?? 0} ft.`;
}

/**
 * Power Attack points the player takes with a weapon (D-274): the full amount the feat allows, the hero's base
 * attack bonus, on a melee weapon only. 0 when the action is not Power Attack.
 */
export function powerPoints(u: Unit, act: Act): number {
  if (act.kind !== 'weapon' || !act.power) return 0;
  return u.attacks[act.index].mode === 'melee' ? Math.max(0, u.bab ?? 0) : 0;
}

/** What the bar shows for one action: an icon, the name, how far it reaches and what it does. */
export function actParts(u: Unit, act: Act): { icon: string; name: string; reach: string; effect: string } {
  if (act.kind === 'weapon') {
    const a = u.attacks[act.index];
    const pw = powerPoints(u, act);
    if (act.smite && u.smite) {
      return {
        icon: '⚔', name: `${a.name}: Smite evil ×${u.smite.uses}`, reach: reachText(a),
        effect: `${sgn(a.bonus + u.smite.cha)} to hit, ${damageText(a, u.smite.level)} if the foe is evil`,
      };
    }
    return {
      icon: a.mode === 'melee' ? '⚔' : '➶',
      name: `${a.name}${act.power ? `: Power ${pw}` : ''}`,
      reach: reachText(a),
      effect: `${sgn(a.bonus - pw)} to hit, ${damageText(a, pw * (a.twoHanded ? 2 : 1))}`,
    };
  }
  if (act.kind === 'spell') {
    const s = SPELLS[act.id];
    const known = u.spells?.find((x) => x.id === act.id);
    const uses = known?.uses ?? 0;
    const cl = known ? casterLevelOf(u.spells, known) : 1;
    const reach = act.id === 'bless' ? 'you' : act.id.startsWith('cure') || act.id === 'touchOfHealing' ? 'touch'
      : act.id === 'enlargePerson' ? `${closeRange(cl)} ft.` : act.id === 'searingLight' ? `${mediumRange(cl)} ft.` : `${s.rangeFt} ft.`;
    if (isReserve(act.id)) return { icon: '✧', name: `${s.name} · at will`, reach, effect: spellEffect(act.id, cl, reservePower(u.spells, act.id).level) };
    if (isPotion(act.id)) return { icon: '⚗', name: `${s.name} ×${uses}`, reach: 'you', effect: spellEffect(act.id, cl) };
    return { icon: '✦', name: `${s.name} ×${uses}`, reach, effect: spellEffect(act.id, cl) };
  }
  if (act.kind === 'ability') return abilityParts(u, act.id);
  return { icon: '♨', name: `Fire flask ×${u.alchemistsFire ?? 0}`, reach: '50 ft.', effect: '1d6 fire, splash 1' };
}

/**
 * The short name in a neighbour slot of the ring box (D-361). The slot is narrow and cuts long text, so a weapon's
 * Power Attack or Smite setting puts the setting first ("PA · Longsword"): a cut never hides which entry is which.
 * Other actions show their name without the uses left.
 */
export function ringNeighbour(u: Unit, act: Act): string {
  if (act.kind === 'weapon' && (act.power || act.smite)) return `${act.power ? 'PA' : 'Smite'} · ${u.attacks[act.index].name}`;
  return actParts(u, act).name.replace(/ ×\d+$| · at will$/, '');
}

/** What the bar and the book show for a class ability (D-359). */
export function abilityParts(u: Unit, id: AbilityId): { icon: string; name: string; reach: string; effect: string } {
  switch (id) {
    case 'rage':
      return { icon: '✊', name: `Rage ×${u.rage?.uses ?? 0}`, reach: 'you', effect: `free action, +4 Str and Con, -2 AC, ${5 + (u.rage?.conMod ?? 0)} rounds` };
    case 'turn':
      return { icon: '☀', name: `Turn undead ×${u.turnUndead?.uses ?? 0}`, reach: '60 ft.', effect: 'undead may flee or be destroyed' };
    case 'sing':
      return { icon: '♪', name: `Inspire courage ×${u.music?.uses ?? 0}`, reach: '60 ft.', effect: `+${u.music?.bonus ?? 1} attack and damage for allies` };
    case 'lay':
      return { icon: '✋', name: `Lay on hands ${u.layOnHands?.uses ?? 0} hp`, reach: 'touch', effect: 'heal you or an ally next to you' };
  }
}

/**
 * What a spell does, in a few words, for the bar and the spellbook (D-303). cl: the caster level. power: for a reserve
 * feat, the level of the spell it draws on (D-339).
 */
export function spellEffect(id: SpellId, cl: number, power = 0): string {
  const s = SPELLS[id];
  switch (id) {
    case 'magicMissile':
      return `${missileCount(cl)} × 1d4+1, never misses`;
    case 'grease':
      return `${s.area}, foes may fall`;
    case 'acidArrow':
      return `ranged touch, 2d4 acid, then 2d4 for ${Math.min(6, Math.floor(cl / 3))} more round${Math.min(6, Math.floor(cl / 3)) === 1 ? '' : 's'}`;
    case 'fireball':
      return `${s.area}, ${Math.min(10, cl)}d6 fire, Reflex half; hits allies too`;
    case 'lightningBolt':
      return `${s.area} from you, ${Math.min(10, cl)}d6 electricity, Reflex half; hits allies too`;
    case 'cureSeriousWounds':
      return `heal 3d8${sgn(Math.min(15, cl))}, you or an ally next to you`;
    case 'searingLight':
      return `ray, ${Math.max(1, Math.min(5, Math.floor(cl / 2)))}d8 (undead ${Math.min(10, cl)}d6)`;
    case 'fieryBurst':
      return `${s.area} within 30 ft., ${power}d6 fire, Reflex half; no AoO`;
    case 'acidicSplatter':
      return `ranged touch within 30 ft., ${power}d6 acid; no AoO`;
    case 'stormBolt':
      return `one foe within 30 ft., ${power}d6 electricity, Reflex half; no AoO`;
    case 'touchOfHealing':
      return `heal ${power}, you or an ally next to you, up to half hit points; no AoO`;
    case 'cureLightWounds':
      return `heal 1d8${sgn(Math.min(5, cl))}, you or an ally next to you`;
    case 'cureModerateWounds':
      return `heal 2d8${sgn(Math.min(10, cl))}, you or an ally next to you`;
    case 'bless':
      return '+1 to hit for you and allies within 50 ft.';
    case 'entangle':
      return `${s.area}, plants hold foes (and allies)`;
    case 'enlargePerson':
      return 'you or an ally grows Large: 2 x 2 squares, reach 10 ft., +1 melee damage, bigger weapon dice; whole round';
    case 'potionCureLight':
      return `drink: heal 1d8${sgn(Math.min(5, cl))}`;
    case 'potionCureModerate':
      return `drink: heal 2d8${sgn(Math.min(10, cl))}`;
    case 'potionCureSerious':
      return `drink: heal 3d8${sgn(Math.min(15, cl))}`;
    case 'potionEnlarge':
      return `drink: grow Large for ${10 * cl} rounds, reach 10 ft., bigger weapon dice`;
  }
}

/** One line for the bar button: "⚔ Longsword · next to you · +7 to hit, 1d8+2 ▸". */
export function actLabel(u: Unit, act: Act, compact = false): string {
  const p = actParts(u, act);
  return compact ? `${p.icon} ${p.name} · ${p.reach} ▸` : `${p.icon} ${p.name} · ${p.reach} · ${p.effect} ▸`;
}

/** What B or Esc does in a fight, in this order (D-262). It never changes the action on the bar. */
export type BackStep = 'clear' | 'leaveWithdraw' | 'hideDanger' | 'undo' | 'none';

export function backStep(s: { preview: boolean; route: boolean; withdraw: boolean; danger: boolean; canUndo: boolean }): BackStep {
  if (s.preview || s.route) return 'clear';
  if (s.withdraw) return 'leaveWithdraw';
  if (s.danger) return 'hideDanger';
  return s.canUndo ? 'undo' : 'none';
}

/** The order R steps through targets (D-270): nearest the hero first, ties top to bottom, then left to right. */
export function targetOrder<P extends { x: number; y: number }>(hero: { x: number; y: number }, targets: P[]): P[] {
  const d = (p: { x: number; y: number }): number => Math.max(Math.abs(p.x - hero.x), Math.abs(p.y - hero.y));
  return [...targets].sort((a, b) => d(a) - d(b) || a.y - b.y || a.x - b.x);
}

/**
 * R on the pad (D-270): the square the cursor goes to next among the targets, nearest the hero first (ties top to
 * bottom, then left to right). From a square that is not a target, the nearest one. step -1 goes the other way.
 */
export function nextTarget(hero: { x: number; y: number }, targets: { x: number; y: number }[], at: { x: number; y: number } | null, step = 1): { x: number; y: number } | null {
  if (!targets.length) return null;
  const order = targetOrder(hero, targets);
  const i = at ? order.findIndex((p) => p.x === at.x && p.y === at.y) : -1;
  if (i < 0) return order[step < 0 ? order.length - 1 : 0];
  return order[(i + step + order.length) % order.length];
}

/**
 * B in a fight undoes only on a second press (D-356): the first press with nothing left to clear arms the undo, a
 * second press within ms runs it. armedAt: when the first press came (0: not armed).
 */
export function undoPress(armedAt: number, now: number, ms = 3000): 'arm' | 'undo' {
  return armedAt > 0 && now - armedAt >= 0 && now - armedAt < ms ? 'undo' : 'arm';
}

/**
 * The action a hero's turn starts on when the hero has not acted yet this fight (D-356, D-358): a class in the arcane
 * group (FIGHT_ROLE: wizard, sorcerer) starts on its first starred damage spell with a use left, so A, A casts it.
 * Every other group keeps the weapon. dmg: the spells that deal damage. ready: whether a spell can be cast now.
 */
export function openingSpell(label: string, ring: SpellId[], dmg: (id: SpellId) => boolean, ready: (id: SpellId) => boolean): SpellId | null {
  const cls = classOfLabel(label);
  if (!cls || FIGHT_ROLE[cls] !== 'arcane') return null;
  return ring.find((id) => !isPotion(id) && dmg(id) && ready(id)) ?? null;
}

/**
 * The pad's context line in a fight (D-356, D-357): three parts at most, so it fits a 360 px phone. It names no
 * weapon or spell: the box over the forecast does that. With the square menu open: A, B and the cross. With B armed to
 * undo: B first. With a preview: A, B and L. Else: A, L and R.
 */
export function padHintParts(s: {
  menu: boolean; preview: boolean; armed: boolean; a: string; foes: number; place: number;
}): Array<[string, string]> {
  if (s.menu) return [['A', 'Choose'], ['B', 'Close'], ['✚', 'Move']];
  const r: [string, string] = ['R', s.foes > 0 && s.place > 0 ? `Foe ${s.place}/${s.foes}` : 'Next foe'];
  if (s.armed) return [['B', 'Undo now'], ['A', s.a], r];
  if (s.preview) return [['A', s.a], ['B', 'Back'], ['L', 'Switch']];
  return [['A', s.a], ['L', 'Switch'], r];
}

/**
 * The deck's group button (D-357, D-358): a spell the hero casts counts as the spell group; a potion does not, since it
 * is an item that anyone drinks. A fighter carrying a potion still gets Weapon, not Spells.
 */
export const isCastSpell = (a: Act): boolean => a.kind === 'spell' && !isPotion(a.id);
