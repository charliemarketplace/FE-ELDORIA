/**
 * The respec shrine: pay gold to rebuild a hero (race, class, scores, skills, feats) at the same level.
 * Pure TypeScript; the view is src/ui/respecView.ts.
 */
import { autoFeatPicks, autoRanks, derive, proficiencyProblem, validBuild, validPointBuy, type IncreaseHistory } from './character';
import { ITEMS } from './items';
import type { Session } from './session';
import { CLASSES, RACES } from './srd';
import type { Abilities, Ability, Character, ClassId, Equipment, Look, PartyRole, RaceId } from './types';

/** Where the shrine stands. Original place and keeper. */
export const SHRINE = {
  id: 'stillwater_font',
  name: 'the Stillwater Font',
  keeper: 'Oriel the Reshaper',
  /** World map id. The party may rebuild only on this map. */
  map: 'eldoria_market',
  where: 'a quiet stone basin at the east edge of the Eldoria market',
  about: 'A shallow basin of perfectly still water. Look into it, pay the keeper, and you wake as the hero you might have been: same memories, same gear, a new body and new training.',
};

export const COST_PER_LEVEL = 50;

/** The first rebuild of each hero is free; later ones cost 50 gp a level (decision log: "pay to reset for fun"). */
export const respecCost = (c: Pick<Character, 'level' | 'respecs'>): number => (c.respecs > 0 ? COST_PER_LEVEL * c.level : 0);

/** The price in plain words: "Free (first rebuild)" or "150 gp". */
export const priceText = (c: Pick<Character, 'level' | 'respecs'>): string => (respecCost(c) === 0 ? 'Free (first rebuild)' : `${respecCost(c)} gp`);

/** The pricing rule in one sentence, for the window. */
export const PRICE_RULE = `The first rebuild of each hero is free. After that, each rebuild costs ${COST_PER_LEVEL} gp for each level of the hero.`;

/** One line for gear the new build cannot use: "These go in the bag: Chainmail, Heavy Steel Shield." Empty when none. */
export function toBagLine(ids: string[]): string {
  if (!ids.length) return '';
  return `${ids.length === 1 ? 'This goes' : 'These go'} in the bag: ${ids.map((id) => ITEMS[id]?.name ?? id).join(', ')}.`;
}

export const atShrine = (session: Session): boolean => session.state.world.map === SHRINE.map;

export interface Build {
  race: RaceId;
  cls: ClassId;
  /** Point-buy scores before racial changes (25 points). */
  base: Abilities;
  /** Missing: picked for you. */
  ranks?: Record<string, number>;
  /** Missing: picked for you. */
  feats?: string[];
  /** One ability per level-4 step (levels 4 and 8): each goes up by 1. */
  increases?: Ability[];
  look?: Look;
  role?: PartyRole;
}

/** The rebuilt hero without charging anything. Throws with a plain reason when the build is not legal. Also returns gear moved to the bag. */
export function previewRespec(c: Character, b: Build): { hero: Character; toBag: string[] } {
  if (!RACES[b.race]) throw new Error(`Unknown race: ${b.race}.`);
  if (!CLASSES[b.cls]) throw new Error(`Unknown class: ${b.cls}.`);
  if (!validPointBuy(b.base)) throw new Error('The scores cost more than 25 points (each score 8 to 18).');
  const steps = Math.floor(c.level / 4);
  const inc = b.increases ?? [];
  if (inc.length !== steps) throw new Error(`A level ${c.level} hero raises ${steps} ability score${steps === 1 ? '' : 's'} by 1: choose ${steps === 1 ? 'which ability' : 'the abilities'}.`);
  const base = { ...b.base };
  for (const a of inc) base[a] += 1;
  const equipment: Equipment = {};
  const toBag: string[] = [];
  for (const [slot, id] of Object.entries(c.equipment) as Array<[keyof Equipment, string | undefined]>) {
    if (!id) continue;
    const it = ITEMS[id];
    if (it && proficiencyProblem({ cls: b.cls, race: b.race }, it)) toBag.push(id);
    else equipment[slot] = id;
  }
  const shell = { cls: b.cls, race: b.race, level: c.level, base, equipment, increases: steps ? [...inc] : undefined };
  const hero: Character & IncreaseHistory = {
    ...c,
    race: b.race,
    cls: b.cls,
    base,
    method: 'pointBuy',
    ranks: b.ranks ? { ...b.ranks } : autoRanks(shell),
    feats: b.feats ? [...b.feats] : autoFeatPicks(shell),
    equipment,
    look: b.look ? { ...b.look } : { ...c.look, art: undefined },
    role: b.role ?? c.role,
    respecs: c.respecs + 1,
  };
  delete hero.premadeId;
  if (steps) hero.increases = [...inc];
  else delete hero.increases;
  if (!hero.look.art) delete hero.look.art;
  // Point buy was checked above, before the level-4 increases.
  const problems = validBuild({ ...hero, method: 'premade' });
  if (problems.length) throw new Error(problems.join(' '));
  const oldMax = derive(c).hpMax;
  const newMax = derive(hero).hpMax;
  hero.hp = c.hp <= 0 ? 0 : Math.max(1, Math.min(newMax, Math.round((c.hp / oldMax) * newMax)));
  return { hero, toBag };
}

/**
 * Rebuild a hero at the shrine. Keeps name, level, XP, gear (items the new class cannot use go to the bag) and the
 * share of HP left. The first rebuild is free; later ones charge 50 gp a level through session.addGold: when gold is
 * short it throws and nothing changes.
 * A premade hero becomes a custom point-buy build at the same level.
 */
export function respec(session: Session, charId: string, b: Build): Character {
  const i = session.state.party.members.findIndex((m) => m.id === charId);
  if (i < 0) throw new Error(`No hero ${charId} in the party.`);
  const c = session.state.party.members[i];
  const { hero, toBag } = previewRespec(c, b);
  const cost = respecCost(c);
  if (cost > 0) session.addGold(-cost, `${SHRINE.name}: ${c.name} rebuilt`);
  session.update((s) => {
    s.party.members[i] = hero;
    for (const id of toBag) s.party.bag[id] = (s.party.bag[id] ?? 0) + 1;
    session.logLine(`${hero.name} wakes at ${SHRINE.name} as a ${RACES[hero.race].name} ${CLASSES[hero.cls].name} ${hero.level}.`);
  });
  return hero;
}
