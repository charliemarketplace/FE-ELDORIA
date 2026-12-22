/**
 * The Tutorial Arena: an empty practice ground where the party fights waves of creatures to try the rules and
 * weapons. Opened from the menu (Arena tile). Pure logic; main.ts runs the waves and the break window
 * (src/ui/arenaView.ts) between them.
 *
 * Rules of the arena (decision D-281):
 * - Each wave beaten gives every hero 100 XP, fallen heroes too, as other wins do (D-180). No gold and no story effects.
 * - Hit points carry over between waves and out of the arena, as after any fight. Heroes downed in a won wave wake with
 *   1 hit point (D-014). Between waves the party can drink potions, change gear in the Party window and buy from the two
 *   arena merchants at list price.
 * - A lost wave ends the run: the XP of the waves already beaten stays.
 * - The party can leave after any wave. Nothing is held in the save: a reload during a wave goes back to the field.
 * - Spells are practice: each wave starts every caster with full spells, and the uses spent since the last rest stay
 *   as they were (HR-REST). Bag scrolls read in a wave are used up, as after any fight.
 */
import { BLACK_BEAR, BUGBEAR, DIRE_WOLF, GNOLL, GOBLIN, HOBGOBLIN, KOBOLD, OGRE, ORC, OWLBEAR, SKELETON, WOLF, WORG, type MonsterBase } from '../data/bestiary';
import { FIRE_BEETLE, GHOUL, monster } from '../data/roster';
import { Battle, type Outcome, type Setup } from '../rules/battle';
import { GridMap, type Pos } from '../rules/grid';
import { Rng } from '../rules/rng';
import type { UnitDef } from '../rules/units';
import { giantOwl, withSupports } from './arenas';
import { cryptMummy } from './battles';
import { applyBattleResult, canLevelUp, partyUnitDefs } from './character';
import { CONSUMABLE_RANKS, CONSUMABLE_STOCK, type Shop } from './shop';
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

/** A creature the arena can send, with its SRD challenge rating. */
export interface ArenaCreature {
  id: string;
  name: string;
  plural: string;
  /** Tag on the token, before its number (G1, G2). */
  short: string;
  /** SRD challenge rating: 1/4, 1/3, 1/2, 1, 2 ... */
  cr: number;
  def: (partySize: number, difficulty: Settings['difficulty']) => UnitDef;
}

const plain = (id: string, base: MonsterBase, name: string, plural: string, short: string, cr: number): ArenaCreature => ({
  id, name, plural, short, cr, def: () => monster(base, id, name, short),
});

/**
 * Every creature the arena can send (decision D-290): the four the story has (fire beetle, ghoul, giant owl, crypt
 * mummy) and thirteen SRD creatures from src/data/bestiary.ts, CR 1/4 to 5. The owl has no nest to guard here, so she
 * comes at the party at once; the mummy is the crypt's, with hit points that scale with the party.
 */
export const ARENA_BESTIARY: ArenaCreature[] = [
  plain('kobold', KOBOLD, 'Kobold', 'Kobolds', 'K', 1 / 4),
  plain('beetle', FIRE_BEETLE, 'Giant Fire Beetle', 'Giant Fire Beetles', 'B', 1 / 3),
  plain('goblin', GOBLIN, 'Goblin', 'Goblins', 'Gb', 1 / 3),
  plain('skeleton', SKELETON, 'Skeleton', 'Skeletons', 'Sk', 1 / 3),
  plain('hobgoblin', HOBGOBLIN, 'Hobgoblin', 'Hobgoblins', 'Hb', 1 / 2),
  plain('orc', ORC, 'Orc', 'Orcs', 'O', 1 / 2),
  plain('ghoul', GHOUL, 'Ghoul', 'Ghouls', 'G', 1),
  plain('wolf', WOLF, 'Wolf', 'Wolves', 'W', 1),
  plain('gnoll', GNOLL, 'Gnoll', 'Gnolls', 'Gn', 1),
  plain('bugbear', BUGBEAR, 'Bugbear', 'Bugbears', 'Bb', 2),
  plain('worg', WORG, 'Worg', 'Worgs', 'Wg', 2),
  plain('bear', BLACK_BEAR, 'Black Bear', 'Black Bears', 'Br', 2),
  {
    id: 'owl', name: 'Giant Owl', plural: 'Giant Owls', short: 'Owl', cr: 3,
    def: (_size, difficulty) => {
      const owl: UnitDef = { ...giantOwl(difficulty), id: 'owl' };
      delete owl.guardsWithin;
      return owl;
    },
  },
  plain('direWolf', DIRE_WOLF, 'Dire Wolf', 'Dire Wolves', 'DW', 3),
  plain('ogre', OGRE, 'Ogre', 'Ogres', 'Og', 3),
  plain('owlbear', OWLBEAR, 'Owlbear', 'Owlbears', 'Ob', 4),
  { id: 'mummy', name: 'Mummy', plural: 'Mummies', short: 'M', cr: 5, def: (size, difficulty) => cryptMummy(size, difficulty) },
];

/** An arena creature by id. Throws for an unknown id. */
export function arenaCreature(id: string): ArenaCreature {
  const c = ARENA_BESTIARY.find((x) => x.id === id);
  if (!c) throw new Error(`no arena creature ${id}`);
  return c;
}

/** "1/4", "1/3", "1/2", "1", "2" ... */
export const crText = (cr: number): string => (cr >= 1 ? String(cr) : `1/${Math.round(1 / cr)}`);

/**
 * How much one creature adds to a fight, from its challenge rating: two creatures of a CR make a fight two CRs
 * higher (the SRD encounter level rule), so each CR from 1 up is worth the square root of 2 more. Below CR 1 the
 * fraction itself: three CR 1/3 beetles make one CR 1 fight.
 */
export const crValue = (cr: number): number => (cr >= 1 ? 2 ** ((cr - 1) / 2) : cr);

/** One wave's plan: what it may cost (for four heroes on Normal), the CR range of its lead creature, and the top CR. */
export interface WavePlan {
  budget: number;
  lead: [number, number];
  maxCr: number;
}

/**
 * The waves, for a party of four on Normal. The budgets follow the old fixed waves (2 fire beetles, 3 beetles,
 * 2 ghouls, 2 ghouls and 2 beetles, the owl, 3 ghouls, the mummy), so the climb is the same: CR 1/4 to 1/3 creatures
 * first, then up to CR 1, then a CR 2 or 3 leader, then a CR 4 or 5 boss. Past the list each wave adds one more CR 1
 * worth, with a CR 3 to 5 leader.
 */
export const ARENA_WAVE_PLAN: WavePlan[] = [
  { budget: 2 / 3, lead: [1 / 4, 1 / 3], maxCr: 1 / 3 },
  { budget: 1, lead: [1 / 4, 1 / 2], maxCr: 1 / 2 },
  { budget: 2, lead: [1 / 2, 1], maxCr: 1 },
  { budget: 8 / 3, lead: [1, 1], maxCr: 1 },
  { budget: 2, lead: [2, 3], maxCr: 3 },
  { budget: 2 * Math.SQRT2, lead: [3, 4], maxCr: 4 },
  { budget: 4, lead: [5, 5], maxCr: 5 },
];

export function wavePlan(wave: number): WavePlan {
  if (!Number.isInteger(wave) || wave < 1) throw new Error(`no wave ${wave}`);
  return ARENA_WAVE_PLAN[wave - 1] ?? { budget: 4 + (wave - ARENA_WAVE_PLAN.length), lead: [4, 5], maxCr: 5 };
}

/** The budget for this party: scaled by heroes (four as planned), Story takes off 40 percent, Hard adds 40 percent. */
export function waveBudget(wave: number, partySize: number, difficulty: Settings['difficulty']): number {
  const size = Math.min(7, Math.max(1, partySize));
  const diff = difficulty === 'story' ? 0.6 : difficulty === 'hard' ? 1.4 : 1;
  return (wavePlan(wave).budget * size * diff) / 4;
}

const EPS = 1e-9;

/** The seed for one wave of a run: the same run seed and wave always give the same creatures. */
const waveSeed = (runSeed: number, wave: number): number => (runSeed ^ Math.imul(wave, 0x9e3779b1)) >>> 0;

/**
 * The creatures of wave `wave` (1 for the first), picked at random with the game's seeded dice from the run's seed:
 * - A lead creature whose CR is in the wave's lead range and fits the budget. When none fits (a small party on a boss
 *   wave), the strongest creature up to the wave's top CR that fits, else the weakest creature in the arena.
 * - Then one more kind (it may be the lead's kind again) up to the top CR, as many as the budget left pays for, and then
 *   more of the lead while the budget allows. The extra kind is strong enough to spend the budget in the squares left.
 * At least one creature, at most one per foe square, at most two kinds. Same run seed, wave, party size and difficulty:
 * same creatures, so the break window can name them before the fight.
 */
export function waveFoes(wave: number, partySize: number, difficulty: Settings['difficulty'], runSeed = 1): string[] {
  const plan = wavePlan(wave);
  const budget = waveBudget(wave, partySize, difficulty);
  const rng = new Rng(waveSeed(runSeed, wave));
  const pick = <T>(xs: T[]): T => xs[Math.floor(rng.next() * xs.length)];
  const fits = (c: ArenaCreature, left: number) => crValue(c.cr) <= left + EPS;
  const upTo = ARENA_BESTIARY.filter((c) => c.cr <= plan.maxCr + EPS);

  let leads = upTo.filter((c) => c.cr >= plan.lead[0] - EPS && c.cr <= plan.lead[1] + EPS && fits(c, budget));
  if (!leads.length) {
    const fitting = upTo.filter((c) => fits(c, budget));
    const top = Math.max(...fitting.map((c) => c.cr));
    leads = fitting.length ? fitting.filter((c) => c.cr === top) : [ARENA_BESTIARY.reduce((a, c) => (crValue(c.cr) < crValue(a.cr) ? c : a))];
  }
  const lead = pick(leads);
  const out = [lead.id];
  let left = budget - crValue(lead.cr);
  const room = ARENA_FOE_SQUARES.length;

  const cands = upTo.filter((c) => fits(c, left));
  if (cands.length && out.length < room) {
    const need = left / (room - out.length);
    const strong = cands.filter((c) => crValue(c.cr) >= need - EPS);
    const best = Math.max(...cands.map((c) => crValue(c.cr)));
    const extra = pick(strong.length ? strong : cands.filter((c) => crValue(c.cr) === best));
    for (const kind of [extra, lead]) {
      while (out.length < room && fits(kind, left)) {
        out.push(kind.id);
        left -= crValue(kind.cr);
      }
    }
  }
  return out;
}

/** Heroes who stand on the west side, the wave's creatures on the east side. Throws when every hero is down. */
export function arenaSetup(wave: number, party: Party, difficulty: Settings['difficulty'], runSeed = 1): Setup[] {
  // Practice: every wave starts with full spells and spends none of the party's real uses (HR-REST).
  const heroes = partyUnitDefs(party, { practice: true }).filter((_, i) => party.members[i].hp > 0);
  if (!heroes.length) throw new Error('every hero is down: rest at a camp first');
  const setup: Setup[] = heroes.slice(0, ARENA_HERO_SQUARES.length).map((def, i) => ({ def, pos: ARENA_HERO_SQUARES[i] }));
  const size = party.members.length;
  waveFoes(wave, size, difficulty, runSeed).forEach((id, i) => {
    const c = arenaCreature(id);
    const def = c.def(size, difficulty);
    setup.push({ def: { ...def, id: `arena_${id}${i + 1}`, name: c.name, short: `${c.short}${i + 1}` }, pos: ARENA_FOE_SQUARES[i] });
  });
  return setup;
}

/** Wave `run.wave` of a run, with the creatures the run's seed picks, as the break window named them. */
export function startArenaWave(
  run: Pick<ArenaRun, 'wave' | 'seed'>,
  party: Party,
  difficulty: Settings['difficulty'],
  seed: number,
  supports: Record<string, Record<string, number>> = {},
): Battle {
  return new Battle(TUTORIAL_ARENA, withSupports(arenaSetup(run.wave, party, difficulty, run.seed), supports), seed);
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
  /** Picks each wave's creatures (waveFoes). Set when the party enters. */
  seed: number;
}

export const newArenaRun = (seed = 1): ArenaRun => ({ wave: 1, cleared: 0, xpEach: 0, seed: seed >>> 0 });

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
  applyBattleResult(st.party, battle.units, { practice: true });
  if (won) for (const m of st.party.members) m.xp += ARENA_XP_PER_WAVE;
  for (const m of st.party.members) m.hp = Math.max(1, m.hp);
  delete st.campedSinceFight;
  const next: ArenaRun = won ? { ...run, wave: run.wave + 1, cleared: run.cleared + 1, xpEach: run.xpEach + ARENA_XP_PER_WAVE } : { ...run };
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

/** The creatures of a wave as a short line, strongest first: "1 Orc (CR 1/2), 2 Goblins (CR 1/3)". */
export function waveLine(wave: number, partySize: number, difficulty: Settings['difficulty'], runSeed = 1): string {
  const foes = waveFoes(wave, partySize, difficulty, runSeed);
  return ARENA_BESTIARY.slice()
    .reverse()
    .map((c) => [c, foes.filter((f) => f === c.id).length] as const)
    .filter(([, n]) => n > 0)
    .map(([c, n]) => `${n} ${n === 1 ? c.name : c.plural} (CR ${crText(c.cr)})`)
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
  stock: [...CONSUMABLE_STOCK],
  minRank: CONSUMABLE_RANKS,
};

export const ARENA_MERCHANTS: Shop[] = [ARENA_SMITH, ARENA_ALCHEMIST];
