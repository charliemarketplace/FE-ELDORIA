/**
 * Class feats that work out of battle: Track (read the foes' trail before a field battle) and Scribe Scroll (write
 * scrolls at a rest point). Endurance is a story check name in partySkills (src/rpg/character.ts).
 * Pure TypeScript: no DOM, no Phaser. Rules from the SRD 3.5 feats Track and Scribe Scroll, and "Magic Items:
 * Creating Magic Items" for the scroll cost. Decisions D-307 and D-309.
 */
import { allFeats, derive, xpForLevel } from './character';
import { ITEMS } from './items';
import type { Character, GameState, Party } from './types';

const firstName = (n: string): string => n.split(' ')[0];

// ------------------------------------------------------------------ Track

/** SRD Track: the ground the trail crosses. */
export type Ground = 'verySoft' | 'soft' | 'firm' | 'hard';

/** SRD Track DCs by ground. */
export const TRACK_DC: Record<Ground, number> = { verySoft: 5, soft: 10, firm: 15, hard: 20 };

/**
 * Field battles whose foes leave a trail the party can read. The ford: ghouls and beetles came over wet mud (soft
 * ground). The crypt mummy lies in its tomb and the owl flies, so they leave no trail; the market duel is fought
 * in plain sight; the training fight is not the party's.
 */
export const TRAILS: Record<string, { ground: Ground; where: string }> = {
  gravewatch_ford: { ground: 'soft', where: 'in the mud of the riverbank' },
};

export interface TrailFoe {
  /** The kind of foe, for example "Ghoul" (UnitDef.race). */
  race: string;
}

export interface TrailReading {
  reader: string;
  /** Survival bonus of the reader. */
  mod: number;
  dc: number;
  ok: boolean;
  /** One plain line for the battle log. */
  line: string;
}

const kindText = (race: string, n: number): string => `${n} ${race.toLowerCase()}${n === 1 ? '' : 's'}`;

/** "5 ghouls and 3 giant fire beetles". */
export function foeList(foes: TrailFoe[]): string {
  const counts = new Map<string, number>();
  for (const f of foes) counts.set(f.race, (counts.get(f.race) ?? 0) + 1);
  const parts = [...counts].map(([race, n]) => kindText(race, n));
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? 'nothing';
}

/**
 * The hero with Track and the best Survival reads the foes' trail before the battle. SRD Track: a Survival check
 * against the ground's DC, -1 for every three creatures in the group. Before a battle no one threatens the reader, so
 * the hero takes 10 (no roll; the battle seed and the run's dice stay the same). Size and light are not modelled:
 * the foes that leave trails here are Medium or Small, in daylight. Null when no hero has Track or the battle leaves no trail.
 */
export function readTrail(party: Party, battleId: string, foes: TrailFoe[]): TrailReading | null {
  const trail = TRAILS[battleId];
  if (!trail || !foes.length) return null;
  let best: { name: string; mod: number } | null = null;
  for (const c of party.members) {
    if (c.hp <= 0) continue;
    const s = derive(c);
    if (!allFeats(c).includes('Track') && !s.feats.includes('Track')) continue;
    const mod = s.skills.find((k) => k.id === 'survival')?.total ?? 0;
    if (!best || mod > best.mod) best = { name: c.name, mod };
  }
  if (!best) return null;
  const dc = Math.max(1, TRACK_DC[trail.ground] - Math.floor(foes.length / 3));
  const total = 10 + best.mod;
  const ok = total >= dc;
  const sign = best.mod >= 0 ? `+ ${best.mod}` : `- ${-best.mod}`;
  const check = `Survival 10 ${sign} = ${total} vs DC ${dc}`;
  const who = firstName(best.name);
  const line = ok
    ? `${who} reads the trail ${trail.where} (Track, ${check}): ${foeList(foes)}, ${foes.length} foe${foes.length === 1 ? '' : 's'} in all.`
    : `${who} looks for a trail ${trail.where} (Track, ${check}) but cannot read it.`;
  return { reader: best.name, mod: best.mod, dc, ok, line };
}

// ------------------------------------------------------------------ Scribe Scroll

/** The battle spells that have a scroll item, with the SRD spell level (wizard list). */
export const SCROLLS: Record<'grease' | 'acidArrow', { itemId: string; spellLevel: number; name: string }> = {
  grease: { itemId: 'scrollGrease', spellLevel: 1, name: 'Grease' },
  acidArrow: { itemId: 'scrollAcidArrow', spellLevel: 2, name: "Melf's Acid Arrow" },
};
export type ScrollSpell = keyof typeof SCROLLS;

/** SRD: the lowest wizard caster level that can cast a spell of this level (1st: 1, 2nd: 3, 3rd: 5 ...). */
export const minCasterLevel = (spellLevel: number): number => Math.max(1, spellLevel * 2 - 1);

/**
 * SRD scroll costs at the minimum caster level, which is the level of the shop's scrolls (Grease caster level 1, Melf's Acid Arrow caster level 3).
 * Base price = spell level x caster level x 25 gp. Scribing costs half the base price in raw materials (rounded up
 * to whole gold pieces: the game has no silver) and 1/25 of the base price in XP.
 */
export function scrollCost(spell: ScrollSpell): { casterLevel: number; basePrice: number; gold: number; xp: number } {
  const lvl = SCROLLS[spell].spellLevel;
  const casterLevel = minCasterLevel(lvl);
  const basePrice = lvl * casterLevel * 25;
  return { casterLevel, basePrice, gold: Math.ceil(basePrice / 2), xp: Math.ceil(basePrice / 25) };
}

export interface ScribeChoice {
  heroId: string;
  hero: string;
  spell: ScrollSpell;
  itemId: string;
  /** "Scroll of Grease". */
  item: string;
  gold: number;
  xp: number;
  /** Why the hero cannot scribe it now, or null. */
  problem: string | null;
}

const goldOf = (state: GameState): number => Number(state.story.flags.gold ?? 0) || 0;

/** True when a hero has Scribe Scroll (a wizard gets it at 1st level). */
export const canScribe = (c: Character): boolean => allFeats(c).includes('Scribe Scroll') || derive(c).feats.includes('Scribe Scroll');

/**
 * Every scroll a hero with Scribe Scroll can write now: one per battle spell the hero can cast today that has a scroll
 * item. A choice with a problem stays in the list, so the window can say why.
 */
export function scribeChoices(state: GameState): ScribeChoice[] {
  const out: ScribeChoice[] = [];
  const gold = goldOf(state);
  for (const c of state.party.members) {
    if (!canScribe(c)) continue;
    const known = new Set(derive(c).spells.filter((s) => !s.scroll && s.uses > 0).map((s) => s.id));
    for (const spell of Object.keys(SCROLLS) as ScrollSpell[]) {
      if (!known.has(spell)) continue;
      const cost = scrollCost(spell);
      const it = ITEMS[SCROLLS[spell].itemId];
      const floor = xpForLevel(c.level);
      let problem: string | null = null;
      if (gold < cost.gold) problem = `Needs ${cost.gold} gp. The party has ${gold} gp.`;
      else if (c.xp - cost.xp < floor) problem = `Needs ${cost.xp} XP above level ${c.level} (${floor} XP). ${firstName(c.name)} has ${c.xp} XP. Win a fight first.`;
      out.push({ heroId: c.id, hero: c.name, spell, itemId: it.id, item: it.name, gold: cost.gold, xp: cost.xp, problem });
    }
  }
  return out;
}

/**
 * Scribe one scroll: takes the gold from the party and the XP from the hero, and puts the scroll in the bag.
 * Changes the state it is given (call inside Session.update). Throws with a plain reason. Returns lines for the log.
 * The SRD's one day of work is the night at the rest point; scribing does not rest the party.
 */
export function scribeScroll(state: GameState, heroId: string, spell: ScrollSpell): string[] {
  const choice = scribeChoices(state).find((x) => x.heroId === heroId && x.spell === spell);
  const c = state.party.members.find((m) => m.id === heroId);
  if (!c || !choice) throw new Error(`${c ? firstName(c.name) : 'That hero'} cannot scribe a scroll of ${SCROLLS[spell]?.name ?? spell}.`);
  if (choice.problem) throw new Error(choice.problem);
  state.story.flags.gold = goldOf(state) - choice.gold;
  c.xp -= choice.xp;
  state.party.bag[choice.itemId] = (state.party.bag[choice.itemId] ?? 0) + 1;
  return [`${firstName(c.name)} scribes a ${choice.item} (Scribe Scroll): ${choice.gold} gp and ${choice.xp} XP. It goes in the bag.`];
}
