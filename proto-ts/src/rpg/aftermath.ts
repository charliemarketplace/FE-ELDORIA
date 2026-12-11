/**
 * What happens to the game after a field battle ends: the pure part of main.ts endBattle.
 * No DOM, no Phaser. It takes the game state and the finished battle and gives back a new state
 * and the lines for the result window. main.ts copies the new state in with replaceState inside
 * session.update, then does the scene, window and autosave parts.
 *
 * Order (kept from the old endBattle, because story dice use the run's roll counter in this order):
 *  1. release the held battle, copy hit points and used items back
 *  2. on a win: count the victory, give XP to every hero in the party, fallen ones too (decision D-180;
 *     it replaces D-018). On a loss nobody gets XP.
 *  3. downed heroes wake with 1 hit point (decision D-014)
 *  4. the battle's story events (battle_won or battle_lost)
 *  5. on a win: the battle's gold, the field trigger's on_win effects, the level-up line
 *  6. one log line
 */
import type { Battle, Outcome } from '../rules/battle';
import { fire } from '../story/engine';
import type { Story } from '../story/types';
import { afterBattle } from '../world/field';
import type { World } from '../world/types';
import { battleResultLines, FIELD_BATTLES, releaseBattle, storyEventsFor } from './battles';
import { applyBattleResult, canLevelUp } from './character';
import { Session } from './session';
import type { GameState } from './types';

export interface BattleAftermath {
  /** The game after the battle. A new object: the state passed in is not changed. */
  state: GameState;
  won: boolean;
  /** First line of the result window ("Gravewatch Ford is clear."). */
  headline: string;
  /** The other lines of the result window, in order. */
  lines: string[];
  /** Full names of heroes who can level up now (only after a win). */
  levelUp: string[];
}

/** The result of a finished field battle. `battle` is only read (its units, round, and duel terms). */
export function battleAftermath(state: GameState, story: Story, world: World | null, battleId: string, outcome: Outcome, battle: Battle): BattleAftermath {
  const def = FIELD_BATTLES[battleId];
  if (!def) throw new Error(`no field battle "${battleId}"`);
  const won = outcome === 'haterades';
  // Work on a copy, through a Session with no listeners, so story effects and dice behave as in play.
  const s = new Session(JSON.parse(JSON.stringify(state)) as GameState, story);
  s.update((st) => {
    releaseBattle(st);
    applyBattleResult(st.party, battle.units);
    if (won) {
      st.victories[battleId] = (st.victories[battleId] ?? 0) + 1;
      for (const m of st.party.members) m.xp += def.xpEach;
    }
    for (const m of st.party.members) m.hp = Math.max(1, m.hp);
    for (const e of storyEventsFor(battleId, won)) fire(story, st.story, e.map, e.on, () => s.d20());
  });
  const lines = battleResultLines(battleId, battle, won);
  let levelUp: string[] = [];
  if (won) {
    if (def.gold > 0) s.addGold(def.gold, `${def.title} victory`);
    if (world) afterBattle(s, world, battleId, true);
    levelUp = s.state.party.members.filter((m) => canLevelUp(m)).map((m) => m.name);
    if (levelUp.length) lines.push(`Ready to level up: ${levelUp.map((n) => n.split(' ')[0]).join(', ')}. Open the menu, then Party.`);
  }
  s.logLine(`${def.title}: ${won ? 'victory' : 'defeat'} in round ${battle.round}.`);
  const duel = def.storyMap === 'market_duel';
  const headline = duel ? (won ? 'You win the duel.' : 'You lose the duel.') : won ? `${def.title} is clear.` : `The fight at ${def.title} is lost.`;
  return { state: s.state, won, headline, lines, levelUp };
}

/**
 * Make `live` equal to `next` in place: keys `next` lacks (such as a released pendingBattle) are removed.
 * Use inside session.update so views holding the session see the new state.
 */
export function replaceState(live: GameState, next: GameState): void {
  const target = live as unknown as Record<string, unknown>;
  for (const k of Object.keys(target)) if (!(k in next)) delete target[k];
  Object.assign(live, next);
}
