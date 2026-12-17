/**
 * The guild trials in the Sanctioned Depths: five floors under the Guild Hall (decision D-325). Lyra Keswick, by the
 * guild door, sends the party down one floor at a time (world/dialogue/lyra.yaml). The maps and monsters are in
 * src/data/depths.ts, the foes for a party in src/rpg/battles.ts, the story of each floor in story/maps.
 *
 * A trial floor is won in one of three ways:
 * - every foe is down (the normal battle rule);
 * - a standing hero ends a move on the floor exit. Floor 2 opens its exit only once the first crocodile is down;
 * - on floor 5, the mummy commander is down.
 * The rules here only read the battle. Pure: no DOM, no Phaser. Tests: tests/trials.test.ts.
 */
import { Battle, Outcome, Setup } from '../rules/battle';
import type { GridMap, Pos } from '../rules/grid';
import type { Unit } from '../rules/units';

export interface TrialRules {
  /** Squares that end the trial when a standing hero stands on one. */
  exits: Pos[];
  /** Unit ids that must all be down before the exit counts (floor 2: the first crocodile). */
  exitAfter?: string[];
  /** Unit ids whose fall wins the trial (floor 5: the mummy commander). */
  winWhenDown?: string[];
}

/** What a floor is, for the player: its number, its goal and the lines that open it. */
export interface TrialFloor {
  floor: number;
  /** One line: how to win the floor. Shown when the fight starts. */
  goal: string;
  /** Battle log lines when the fight starts. */
  intro: string[];
  /** Battle log line when the pamphlet marked the exit (map action reveal_exit). */
  pamphlet: string;
}

export const TRIAL_FLOORS: Record<string, TrialFloor> = {
  storm_cavern: {
    floor: 1,
    goal: 'Floor 1: get one hero to the door in the east wall, or defeat every foe.',
    intro: [
      'The Ledger: The monsters in the Sanctioned Depths did not grow there. Trappers caught them and carried them down in carts. Three trapper families now have statues in the square.',
      'Rain falls from the cavern roof. Lightning jumps between the stone spires.',
    ],
    pamphlet: 'The pamphlet was right: the exit is the door in the east wall, past the bridge.',
  },
  fungal_mire: {
    floor: 2,
    goal: 'Floor 2: defeat the crocodile in the east pit. Then the door in the north-east corner opens.',
    intro: ['Green fog drifts over the mud. Something large waits in the east pit. Something else lies very still in the west pit.'],
    pamphlet: 'The pamphlet marks the exit in the north-east corner. It opens when the first crocodile is dead.',
  },
  frozen_hall: {
    floor: 3,
    goal: 'Floor 3: get one hero to the door in the north wall, or defeat every mephit.',
    intro: ['Snow blows through the hall. The ice mephits hang in the air and watch. They do not move until you come close.'],
    pamphlet: 'The pamphlet marks the exit: the door in the middle of the north wall.',
  },
  ember_rift: {
    floor: 4,
    goal: 'Floor 4: cross the rift and get one hero to the door in the east wall, or defeat every thoqqua.',
    intro: ['Ash covers the floor, warm under your boots. A rift of black rock splits the cavern. It opens in one place, in the middle.'],
    pamphlet: 'The pamphlet marks the exit: the door in the east wall, across the rift.',
  },
  sandstorm_crypt: {
    floor: 5,
    goal: 'Floor 5: defeat the mummy commander, or get one hero through the True Exit in the north wall.',
    intro: [
      'Sand pours through the broken ceiling. Three gates stand in the north wall of the hall: A to the west, B in the middle, C to the east.',
      'The Ledger: The mummy commander had watched every floor. It knew where each of them would stand. Somebody had given it a good memory.',
    ],
    pamphlet: 'The pamphlet says nothing about floor 5. Its last page is torn out.',
  },
};

export const isTrial = (battleId: string): boolean => battleId in TRIAL_FLOORS;

const onSquare = (squares: readonly Pos[], p: Pos): boolean => squares.some((q) => q.x === p.x && q.y === p.y);

export class TrialBattle extends Battle {
  constructor(map: GridMap, setup: Setup[], seed: number, readonly rules: TrialRules) {
    super(map, setup, seed);
  }

  /** The exit counts: every unit it waits for is down (or it waits for none). */
  get exitOpen(): boolean {
    return (this.rules?.exitAfter ?? []).every((id) => this.units.find((u) => u.id === id)?.down ?? true);
  }

  /** The standing hero on the floor exit, if any (and the exit is open). */
  get escaped(): Unit | undefined {
    if (!this.rules || !this.exitOpen) return undefined;
    return this.units.find((u) => u.side === 'haterades' && !u.down && onSquare(this.rules.exits, u.pos));
  }

  /** Every unit whose fall wins the trial is down. False when the floor has none. */
  get leaderDown(): boolean {
    const ids = this.rules?.winWhenDown ?? [];
    return ids.length > 0 && ids.every((id) => this.units.find((u) => u.id === id)?.down ?? false);
  }

  outcome(): Outcome {
    const out = super.outcome();
    if (out) return out;
    // During the constructor (first turn) the rules are not set yet.
    if (!this.rules) return null;
    return this.escaped || this.leaderDown ? 'haterades' : null;
  }

  /** Same as Battle.undo, but the copy keeps the trial rules. */
  undo(): Battle {
    if (!this.canUndo()) throw new Error('nothing to undo this turn');
    const b = new TrialBattle(this.mapSource(), this.setup, this.seed, this.rules);
    for (const c of this.history.slice(0, -1)) b.exec(c);
    return b;
  }
}

/**
 * What the game tells the player as the fight on a floor starts, after its choices (main.ts shows them in one toast):
 * the goal, and on floor 5 the way the scout found when the party chose to send it.
 */
export function trialGoalNotes(battleId: string, flags: Readonly<Record<string, unknown>>): string[] {
  const f = TRIAL_FLOORS[battleId];
  if (!f) return [];
  const scout = battleId === 'sandstorm_crypt' && flags.crypt_strategy === 'true_exit';
  return [f.goal, ...(scout ? ['Your scout found the way: through Gate A, then the door north. Gate B opens on the ghoul hall.'] : [])];
}

/** Battle log lines when a floor starts: the intro, and the pamphlet's note when it marked the exit. */
export function trialStartLines(battleId: string, mapActions: readonly string[] = []): string[] {
  const f = TRIAL_FLOORS[battleId];
  if (!f) return [];
  return [...f.intro, ...(mapActions.includes('reveal_exit') ? [f.pamphlet] : [])];
}

/** Result window lines after a trial floor, after the outcome line. */
export function trialResultLines(battleId: string, b: Battle, won: boolean): string[] {
  const f = TRIAL_FLOORS[battleId];
  if (!won) {
    return [
      'Guild medics pull the party out through the trial barrier. Everyone wakes in the Guild Hall, hurt but alive.',
      `Floor ${f?.floor ?? ''} waits. Rest at a camp, then talk to Lyra to go back down.`,
    ];
  }
  const t = b instanceof TrialBattle ? b : null;
  const hero = t?.escaped;
  const lines = [hero ? `${hero.name} reaches the floor exit. The trial barrier opens and lets the party through.` : t?.leaderDown ? 'The mummy commander falls. Its battalion stands still with no orders.' : 'Every foe on the floor is down.'];
  lines.push(f && f.floor < 5 ? `Floor ${f.floor} is clear. Talk to Lyra to go down to floor ${f.floor + 1}.` : 'The fifth floor is clear. The trials are over.');
  return lines;
}
