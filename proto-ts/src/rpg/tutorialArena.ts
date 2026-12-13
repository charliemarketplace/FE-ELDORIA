/**
 * The Tutorial Arena: an empty practice ground where the party fights waves of creatures to try the rules and
 * weapons. Opened from the menu (Arena tile). Pure logic; main.ts runs the waves and the break window
 * (src/ui/arenaView.ts) between them.
 *
 * Rules of the arena (decision D-279):
 * - Each wave beaten gives every hero 100 XP, fallen heroes too, as other wins do (D-180). No gold and no story effects.
 * - Hit points carry over between waves and out of the arena, as after any fight. Heroes downed in a won wave wake with
 *   1 hit point (D-014). Between waves the party can drink potions, change gear in the Party window and buy from the two
 *   arena merchants at list price.
 * - A lost wave ends the run: the XP of the waves already beaten stays.
 * - The party can leave after any wave. Nothing is held in the save: a reload during a wave goes back to the field.
 */
import { FIRE_BEETLE, GHOUL, monster } from '../data/roster';
import { Battle, type Outcome, type Setup } from '../rules/battle';
import { GridMap, type Pos } from '../rules/grid';
import type { UnitDef } from '../rules/units';
import { giantOwl, withSupports } from './arenas';
import { cryptMummy } from './battles';
import { applyBattleResult, canLevelUp, partyUnitDefs } from './character';
import type { Shop } from './shop';
import type { GameState, Party, Settings } from './types';

export const ARENA_ID = 'tutorial_arena';
export const ARENA_TITLE = 'Tutorial Arena';
export const ARENA_XP_PER_WAVE = 100;

/**
 * An open sand ring with grass inside and nothing else: no cover, no high ground, no doors, so every square plays the
 * same and the fight is only the creatures and the gear. 12 x 10. Heroes start in the west, creatures in the east.
 */
const ROWS = [
  '============',
  '=..........=',
  '=..........=',
  '=..........=',
  '=..........=',
  '=..........=',
  '=..........=',
  '=..........=',
  '=..........=',
  '============',
];

export const TUTORIAL_ARENA = new GridMap(ARENA_TITLE, ROWS);

/** Where the heroes stand, best first (the middle of the west side). */
export const ARENA_HERO_SQUARES: Pos[] = [
  { x: 2, y: 4 }, { x: 2, y: 5 }, { x: 2, y: 3 }, { x: 2, y: 6 }, { x: 1, y: 4 }, { x: 1, y: 5 }, { x: 1, y: 3 },
];

/** Where the creatures stand, first first (the middle of the east side). */
export const ARENA_FOE_SQUARES: Pos[] = [
  { x: 9, y: 4 }, { x: 9, y: 5 }, { x: 9, y: 3 }, { x: 9, y: 6 }, { x: 10, y: 4 }, { x: 10, y: 5 }, { x: 10, y: 3 }, { x: 10, y: 6 },
];

export type ArenaFoe = 'beetle' | 'ghoul' | 'owl' | 'mummy';

/**
 * The waves, for a party of four on Normal. They start with what the training fight showed (fire beetles), then bring
 * each creature the story has: ghouls (paralysis), the giant owl (one fast hard hitter), the mummy (despair, damage
 * reduction, weak to fire). Past the last wave the mummy comes back with one more ghoul each wave.
 */
export const ARENA_WAVES: ArenaFoe[][] = [
  ['beetle', 'beetle'],
  ['beetle', 'beetle', 'beetle'],
  ['ghoul', 'ghoul'],
  ['ghoul', 'ghoul', 'beetle', 'beetle'],
  ['owl'],
  ['ghoul', 'ghoul', 'ghoul'],
  ['mummy'],
];

const PACK: ReadonlySet<ArenaFoe> = new Set(['beetle', 'ghoul']);

/**
 * The creatures of wave `wave` (1 for the first) for this party size and difficulty. Beetles and ghouls scale with the
 * party (4 heroes as listed; Story takes off 40 percent, Hard adds one); the owl and the mummy come alone, and the
 * mummy's hit points scale as in the crypt. At least one creature, at most one per foe square.
 */
export function waveFoes(wave: number, partySize: number, difficulty: Settings['difficulty']): ArenaFoe[] {
  if (!Number.isInteger(wave) || wave < 1) throw new Error(`no wave ${wave}`);
  const base = wave <= ARENA_WAVES.length ? ARENA_WAVES[wave - 1] : (['mummy', ...Array<ArenaFoe>(wave - ARENA_WAVES.length).fill('ghoul')] as ArenaFoe[]);
  const solo = base.filter((f) => !PACK.has(f));
  const out: ArenaFoe[] = [...solo];
  const size = Math.min(7, Math.max(1, partySize));
  for (const kind of ['ghoul', 'beetle'] as const) {
    const n = base.filter((f) => f === kind).length;
    if (!n) continue;
    let k = Math.round((n * size) / 4);
    if (difficulty === 'story') k = Math.round(k * 0.6);
    if (difficulty === 'hard') k += 1;
    out.push(...Array<ArenaFoe>(Math.max(1, k)).fill(kind));
  }
  return out.slice(0, ARENA_FOE_SQUARES.length);
}

function foeDef(kind: ArenaFoe, i: number, partySize: number, difficulty: Settings['difficulty']): UnitDef {
  switch (kind) {
    case 'beetle':
      return monster(FIRE_BEETLE, `arena_beetle${i}`, 'Giant Fire Beetle', `B${i}`);
    case 'ghoul':
      return monster(GHOUL, `arena_ghoul${i}`, 'Ghoul', `G${i}`);
    case 'owl': {
      // In the arena she has no nest to guard, so she comes at the party at once.
      const owl: UnitDef = { ...giantOwl(difficulty), id: `arena_owl${i}` };
      delete owl.guardsWithin;
      return owl;
    }
    case 'mummy':
      return { ...cryptMummy(partySize, difficulty), id: `arena_mummy${i}`, short: `M${i}` };
  }
}

/** Heroes who stand on the west side, the wave's creatures on the east side. Throws when every hero is down. */
export function arenaSetup(wave: number, party: Party, difficulty: Settings['difficulty']): Setup[] {
  const heroes = partyUnitDefs(party).filter((_, i) => party.members[i].hp > 0);
  if (!heroes.length) throw new Error('every hero is down: rest at a camp first');
  const setup: Setup[] = heroes.slice(0, ARENA_HERO_SQUARES.length).map((def, i) => ({ def, pos: ARENA_HERO_SQUARES[i] }));
  waveFoes(wave, party.members.length, difficulty).forEach((kind, i) => {
    setup.push({ def: foeDef(kind, i + 1, party.members.length, difficulty), pos: ARENA_FOE_SQUARES[i] });
  });
  return setup;
}

export function startArenaWave(wave: number, party: Party, difficulty: Settings['difficulty'], seed: number, supports: Record<string, Record<string, number>> = {}): Battle {
  return new Battle(TUTORIAL_ARENA, withSupports(arenaSetup(wave, party, difficulty), supports), seed);
}

/** Why the party cannot go to the arena now, or null. */
export function arenaBlocked(state: GameState): string | null {
  if (state.prologue) return 'The arena opens once your heroes have picked their classes.';
  if (!state.party.members.length) return 'There is no party to fight yet.';
  if (!state.party.members.some((m) => m.hp > 0)) return 'Every hero is down. Rest at a camp or the inn first.';
  return null;
}

/** One run of the arena: the next wave to fight and what the run has given so far. */
export interface ArenaRun {
  /** The wave that is next (or running). Starts at 1. */
  wave: number;
  /** Waves beaten this run. */
  cleared: number;
  /** XP each hero has got from this run. */
  xpEach: number;
}

export const newArenaRun = (): ArenaRun => ({ wave: 1, cleared: 0, xpEach: 0 });

export interface ArenaAftermath {
  /** The game after the wave. A new object: the state passed in is not changed. */
  state: GameState;
  /** The run after the wave. A new object. */
  run: ArenaRun;
  won: boolean;
  headline: string;
  lines: string[];
  /** Full names of heroes who can level up now. */
  levelUp: string[];
}

/**
 * What a finished wave does to the game: hit points and used flasks and scrolls copy back (as after any fight), a win
 * gives every hero 100 XP, downed heroes wake with 1 hit point, and the party may camp again (a fight was fought).
 */
export function arenaAftermath(state: GameState, run: ArenaRun, outcome: Outcome, battle: Battle): ArenaAftermath {
  const won = outcome === 'haterades';
  const st = JSON.parse(JSON.stringify(state)) as GameState;
  applyBattleResult(st.party, battle.units);
  if (won) for (const m of st.party.members) m.xp += ARENA_XP_PER_WAVE;
  for (const m of st.party.members) m.hp = Math.max(1, m.hp);
  delete st.campedSinceFight;
  const next: ArenaRun = won ? { wave: run.wave + 1, cleared: run.cleared + 1, xpEach: run.xpEach + ARENA_XP_PER_WAVE } : { ...run };
  const levelUp = won ? st.party.members.filter((m) => canLevelUp(m)).map((m) => m.name) : [];
  const lines: string[] = [];
  if (won) {
    lines.push(`Each hero gains ${ARENA_XP_PER_WAVE} XP, fallen heroes too.`);
    if (next.cleared > 1) lines.push(`This run: ${next.cleared} waves, ${next.xpEach} XP each.`);
    if (levelUp.length) lines.push(`Ready to level up: ${levelUp.map((n) => n.split(' ')[0]).join(', ')}. Open Party.`);
  } else {
    lines.push(next.cleared ? `The run ends after ${next.cleared} wave${next.cleared === 1 ? '' : 's'}: ${next.xpEach} XP each, kept.` : 'The run ends before the first wave is beaten.');
    lines.push('The arena hands bring the fallen out. Everyone wakes with at least 1 hit point.');
  }
  st.log.push(`${ARENA_TITLE} wave ${run.wave}: ${won ? 'won' : 'lost'} in round ${battle.round}.`);
  if (st.log.length > 200) st.log.splice(0, st.log.length - 200);
  const headline = won ? `Wave ${run.wave} beaten.` : `Wave ${run.wave} is lost.`;
  return { state: st, run: next, won, headline, lines, levelUp };
}

/** The creatures of a wave as a short line: "3 Ghouls, 2 Giant Fire Beetles". */
export function waveLine(wave: number, partySize: number, difficulty: Settings['difficulty']): string {
  const names: Record<ArenaFoe, [string, string]> = {
    beetle: ['Giant Fire Beetle', 'Giant Fire Beetles'],
    ghoul: ['Ghoul', 'Ghouls'],
    owl: ['Giant Owl', 'Giant Owls'],
    mummy: ['Mummy', 'Mummies'],
  };
  const foes = waveFoes(wave, partySize, difficulty);
  const order: ArenaFoe[] = ['mummy', 'owl', 'ghoul', 'beetle'];
  return order
    .map((k) => [k, foes.filter((f) => f === k).length] as const)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => (n === 1 ? `1 ${names[k][0]}` : `${n} ${names[k][1]}`))
    .join(', ');
}

/** The arena smith: every weapon, armor and shield in the game, at list price, to try between waves. */
export const ARENA_SMITH: Shop = {
  id: 'arena_smith',
  name: 'Arena Smith',
  keeper: 'Oda the arena smith',
  stock: [
    'dagger', 'club', 'quarterstaff', 'spear', 'lightMace', 'heavyMace', 'morningstar', 'handaxe', 'shortSword', 'longsword', 'rapier', 'scimitar',
    'greatsword', 'greataxe', 'sling', 'javelin', 'lightCrossbow', 'heavyCrossbow', 'shortbow', 'longbow',
    'padded', 'leather', 'studdedLeather', 'chainShirt', 'hide', 'scaleMail', 'chainmail', 'breastplate', 'bandedMail',
    'buckler', 'lightWoodenShield', 'lightSteelShield', 'heavyWoodenShield', 'heavySteelShield',
  ],
};

/** The arena alchemist: potions, fire flasks and scrolls, at list price. */
export const ARENA_ALCHEMIST: Shop = {
  id: 'arena_alchemist',
  name: 'Arena Alchemist',
  keeper: 'Pim the arena alchemist',
  stock: ['potionCureLight', 'alchemistsFire', 'scrollGrease', 'scrollWeb'],
};

export const ARENA_MERCHANTS: Shop[] = [ARENA_SMITH, ARENA_ALCHEMIST];
