/**
 * The opening of a new game (decision D-241). Pure game state: no DOM, no Phaser.
 *
 *  1. The player picks four figures (src/rpg/sprites.ts) and names them. No race, class or scores yet.
 *  2. Training fight: the player commands four Haterades against three fire beetles at the ford. The battle tutorial
 *     runs here when the player wants hints. The recruits wait in GameState.prologue.
 *  3. Each recruit picks a class and levels up to level 3. The party becomes the player's own (mode 'custom'), so the
 *     Haterades are rivals in the story from then on.
 */
import { defaultRole, levelUp, newCharacter, premadeParty, sameName, startingBag, suggestedBase, xpForLevel, heroId } from './character';
import { spriteDef } from './sprites';
import { declineTutorial } from './tutorial';
import { CLASSES, START_LEVEL } from './srd';
import type { Character, ClassId, GameState, Party, PartyRole, Prologue, Recruit } from './types';

export const PARTY_SIZE = 4;

/** The four Haterades who run the training fight: one for each story role. */
export const TRAINING_HATERADES = ['brannoc', 'pell', 'ilsabet', 'brother'];

/** "Pick for me" on the new-party screen. The first four of the suggested party, as figures. */
export const SUGGESTED_RECRUITS: Recruit[] = [
  { name: 'Maren Holt', sprite: 'human-1' },
  { name: 'Nim Ashbrook', sprite: 'halfling-1' },
  { name: 'Sorrel Vane', sprite: 'elf-2' },
  { name: 'Barra Coalhand', sprite: 'dwarf-2' },
];

/** Classes "Suggested classes" gives, by place in the party: lead, scout, caster, healer. */
export const SUGGESTED_CLASSES: ClassId[] = ['fighter', 'rogue', 'wizard', 'cleric'];

/** What stops these recruits from starting, in plain words. Empty when they can start. */
export function recruitProblems(recruits: Recruit[]): string[] {
  const out: string[] = [];
  if (recruits.length !== PARTY_SIZE) out.push(`Pick ${PARTY_SIZE} heroes (${recruits.length} so far).`);
  recruits.forEach((r, i) => {
    if (!spriteDef(r.sprite)) out.push(`Hero ${i + 1} needs a figure.`);
    if (!r.name.trim()) out.push(`Hero ${i + 1} needs a name.`);
    else if (recruits.some((o, j) => j < i && sameName(o.name, r.name))) out.push(`Two heroes are called ${r.name.trim()}. Pick another name.`);
  });
  return out;
}

/** The party for the training fight: four Haterades, in role order. */
export function trainingParty(): Party {
  const all = premadeParty();
  return { mode: 'haterades', members: TRAINING_HATERADES.map((id) => all.find((c) => c.premadeId === id)!), bag: {} };
}

/** A new game's party and prologue for these recruits. */
export function startPrologue(recruits: Recruit[]): { party: Party; prologue: Prologue } {
  const problems = recruitProblems(recruits);
  if (problems.length) throw new Error(problems[0]);
  return { party: trainingParty(), prologue: { stage: 'training', recruits: recruits.map((r) => ({ name: r.name.trim(), sprite: r.sprite })) } };
}

/** Story roles for these classes: each hero gets its class's usual role, or the first role nobody has yet. */
export function assignRoles(classes: ClassId[]): PartyRole[] {
  const all: PartyRole[] = ['lead', 'scout', 'caster', 'healer'];
  const out: Array<PartyRole | undefined> = classes.map(() => undefined);
  const used = new Set<PartyRole>();
  classes.forEach((cls, i) => {
    const r = defaultRole(cls);
    if (!used.has(r)) {
      out[i] = r;
      used.add(r);
    }
  });
  return out.map((r) => {
    if (r) return r;
    const free = all.find((x) => !used.has(x)) ?? 'lead';
    used.add(free);
    return free;
  });
}

/** Feat choices for one hero's level-ups: level -> feat names (empty or missing: picked for you). */
export type LevelFeats = Partial<Record<number, string[]>>;

/** A recruit as a level-1 hero of this class, holding the training's XP (enough for level 3). The figure sets race and look. */
export function heroAtLevel1(r: Recruit, cls: ClassId, opts: { role?: PartyRole; takenIds?: string[] } = {}): Character {
  const def = spriteDef(r.sprite);
  if (!def) throw new Error(`${r.name} has no figure.`);
  return newCharacter({
    id: heroId(r.name, opts.takenIds ?? []),
    name: r.name.trim(),
    race: def.race,
    cls,
    level: 1,
    xp: xpForLevel(START_LEVEL),
    base: suggestedBase(def.race, cls),
    method: 'pointBuy',
    role: opts.role ?? defaultRole(cls),
    look: { color: def.clothes, shape: 'circle', sprite: def.id },
  });
}

/**
 * A recruit as a level-3 hero of this class: made at level 1, then levelled up one level at a time with the same
 * rules as the party window (src/rpg/character.ts levelUp). Feats not chosen are picked for you.
 */
export function heroFromRecruit(r: Recruit, cls: ClassId, opts: { role?: PartyRole; feats?: LevelFeats; takenIds?: string[] } = {}): Character {
  let c = heroAtLevel1(r, cls, opts);
  for (let level = 2; level <= START_LEVEL; level++) {
    const picked = opts.feats?.[level]?.filter((f) => !!f);
    c = levelUp(c, { feats: picked && picked.length ? picked : undefined, ability: level % 4 === 0 ? CLASSES[cls].keyAbilities[0] : undefined });
  }
  return c;
}

/** All four heroes, with roles shared out so the story can call on a lead, a scout, a caster and a healer. */
export function heroesFromRecruits(recruits: Recruit[], classes: ClassId[], feats: LevelFeats[] = []): Character[] {
  const roles = assignRoles(classes);
  const ids: string[] = [];
  return recruits.map((r, i) => {
    const c = heroFromRecruit(r, classes[i], { role: roles[i], feats: feats[i], takenIds: ids });
    ids.push(c.id);
    return c;
  });
}

/**
 * The prologue is over: the heroes become the party and the training leaves no trace (no Haterade camp bonds,
 * no training win). Changes `state` in place, so call it inside Session.update.
 */
export function finishPrologue(state: GameState, heroes: Character[]): void {
  state.party = { mode: 'custom', members: heroes, bag: startingBag(heroes) };
  delete state.prologue;
  delete state.camp;
  delete state.victories.training;
  delete state.pendingBattle;
}

/** A loaded prologue that can go on: the right stage and four recruits with figures and names. */
export function validPrologue(p: unknown): p is Prologue {
  if (!p || typeof p !== 'object') return false;
  const q = p as Prologue;
  return (q.stage === 'training' || q.stage === 'classes') && Array.isArray(q.recruits) && recruitProblems(q.recruits).length === 0;
}

/**
 * The default squad (decision D-282): the four heroes the player made in their own playthrough, so a replay can start
 * with the same party in one tap. Each hero is built the way the opening builds a recruit: figure and name, class,
 * then level 1 to 3 with these feats at each level-up. Level-1 feats are the ones the game picks.
 */
export const DEFAULT_SQUAD: { name: string; recruits: Recruit[]; classes: ClassId[]; feats: LevelFeats[] } = {
  name: "Puncho's party",
  recruits: [
    { name: 'Puncho', sprite: 'human-1' },
    { name: 'Frieren', sprite: 'elf-2' },
    { name: 'Fern', sprite: 'human-2' },
    { name: 'Clerico', sprite: 'dwarf-1' },
  ],
  classes: ['fighter', 'sorcerer', 'sorcerer', 'cleric'],
  feats: [
    { 2: ['Combat Reflexes'], 3: ['Point Blank Shot'] },
    { 3: ['Combat Casting'] },
    { 3: ['Combat Casting'] },
    { 3: ['Power Attack'] },
  ],
};

/** The default squad's heroes at the starting level, with full hit points. */
export function defaultSquadHeroes(): Character[] {
  return heroesFromRecruits(DEFAULT_SQUAD.recruits, DEFAULT_SQUAD.classes, DEFAULT_SQUAD.feats);
}

/**
 * A new game with the default squad. `state` is a new game started with `startPrologue(DEFAULT_SQUAD.recruits)`, as
 * the new-party screen does. This does what the opening does when the player skips training ("I know d20 games") and
 * picks these classes and feats: the party becomes the player's own (mode 'custom'), so the Haterades are rivals.
 * Changes `state` in place.
 */
export function startWithDefaultSquad(state: GameState): Character[] {
  if (!state.prologue) throw new Error('The default squad starts from a new game in its opening.');
  const heroes = defaultSquadHeroes();
  declineTutorial(state.tutorial);
  finishPrologue(state, heroes);
  state.log.push(`The party sets out: ${heroes.map((c) => c.name).join(', ')}.`);
  return heroes;
}
