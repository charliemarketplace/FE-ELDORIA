/**
 * What happens to the game after a field battle ends: the pure part of main.ts endBattle.
 * No DOM, no Phaser. It takes the game state and the finished battle and gives back a new state
 * and the lines for the result window. main.ts copies the new state in with replaceState inside
 * session.update, then does the scene, window and autosave parts.
 *
 * Order (kept from the old endBattle, because story dice use the run's roll counter in this order):
 *  1. release the held battle, copy hit points and used items back, count the spell uses spent (HR-REST: they
 *     come back only with a rest; the training fight is practice and counts none)
 *  2. on a win: count the victory, give XP to every hero in the party, fallen ones too (decision D-180;
 *     it replaces D-018). On a loss nobody gets XP.
 *     Heroes who fought together grow closer (camp supports, src/rpg/camp.ts).
 *  3. downed heroes wake with 1 hit point (decision D-014)
 *  4. the battle's story events (battle_won or battle_lost), then the story XP not paid yet (story flag xp less
 *     GameState.storyXpPaid: the trial floors' diary XP, D-325) goes to every hero, fallen ones too, won or lost
 *  5. on a win: the battle's gold, the gold and items of the chests opened (D-348), the field trigger's on_win
 *     effects, the level-up line
 *  6. one log line
 */
import { lootLine } from './loot';
import type { Battle, Outcome } from '../rules/battle';
import { fire } from '../story/engine';
import type { Story } from '../story/types';
import { afterBattle } from '../world/field';
import type { World } from '../world/types';
import { battleResultLines, FIELD_BATTLES, releaseBattle, storyEventsFor } from './battles';
import { bondAfterWin } from './camp';
import { applyBattleResult, canLevelUp, derive } from './character';
import { Session } from './session';
import type { GameState } from './types';
import { partyNeedsRest, REST_HINT } from './rest';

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
  let bonds: string[] = [];
  let storyXp = 0;
  const s = new Session(JSON.parse(JSON.stringify(state)) as GameState, story);
  s.update((st) => {
    releaseBattle(st);
    applyBattleResult(st.party, battle.units, { practice: battleId === 'training' });
    if (won) {
      st.victories[battleId] = (st.victories[battleId] ?? 0) + 1;
      for (const m of st.party.members) m.xp += def.xpEach;
      // Camp supports: heroes who fought side by side grow closer (src/rpg/camp.ts).
      const changes = bondAfterWin(st, battle.units.filter((u) => u.side === 'haterades').map((u) => u.id));
      // A big party can rank up many pairs at once: one line then, so the result window stays short (D-183).
      bonds = changes.length <= 2 ? changes.map((b) => b.text) : [`${changes.length} pairs of heroes grew closer. See Camp in the menu.`];
    }
    for (const m of st.party.members) m.hp = Math.max(1, m.hp);
    // The market bet is a judged fight in town: Saldana's healers heal the whole party, won or lost (D-283).
    if (def.storyMap === 'market_duel') for (const m of st.party.members) m.hp = derive(m).hpMax;
    // A fight, won or lost, lets the party camp again (src/rpg/rest.ts).
    delete st.campedSinceFight;
    for (const e of storyEventsFor(battleId, won)) fire(story, st.story, e.map, e.on, () => s.d20());
    // Story XP (flag xp) that no hero has had yet: from this battle's story map, during the fight or at its end.
    const xp = Number(st.story.flags.xp ?? 0);
    storyXp = Math.max(0, xp - (st.storyXpPaid ?? 0));
    if (storyXp > 0) {
      for (const m of st.party.members) m.xp += storyXp;
      st.storyXpPaid = xp;
    }
  });
  const lines = battleResultLines(battleId, battle, won);
  if (storyXp > 0) lines.splice(1, 0, `Each hero gains ${storyXp} XP, fallen heroes too.`);
  if (def.storyMap === 'market_duel') lines.push(...betLines(Number(state.story.flags.duel_wager ?? 0), won), BET_HEAL_LINE);
  if (won) lines.push(...bonds);
  // Once, after the first fight that leaves a hero hurt or a spell spent: how to rest. Not after the training fight (not the party).
  if (battleId !== 'training' && !s.state.restHintShown && partyNeedsRest(s.state.party)) {
    lines.push(REST_HINT);
    s.update((st) => {
      st.restHintShown = true;
    });
  }
  let levelUp: string[] = [];
  if (won) {
    if (def.gold > 0) s.addGold(def.gold, `${def.title} victory`);
    // Chests opened in the fight or the free sweep (D-348).
    const taken = battle.lootTaken();
    if (taken.gold > 0) s.addGold(taken.gold, `${def.title} chests`);
    if (Object.keys(taken.items).length) {
      s.update((st) => {
        for (const [id, n] of Object.entries(taken.items)) st.party.bag[id] = (st.party.bag[id] ?? 0) + n;
      });
    }
    const chestLine = lootLine(taken, battle.loot.length);
    if (chestLine) lines.push(chestLine);
    if (world) afterBattle(s, world, battleId, true);
    levelUp = s.state.party.members.filter((m) => canLevelUp(m)).map((m) => m.name);
    if (levelUp.length) lines.push(`Ready to level up: ${levelUp.map((n) => n.split(' ')[0]).join(', ')}. Open the menu, then Party.`);
  }
  s.logLine(`${def.title}: ${won ? 'victory' : 'defeat'} in round ${battle.round}.`);
  const duel = def.storyMap === 'market_duel';
  const headline = duel ? (won ? 'You win the bet.' : 'You lose the bet.') : won ? (def.winHeadline ?? `${def.title} is clear.`) : `The fight at ${def.title} is lost.`;
  return { state: s.state, won, headline, lines, levelUp };
}

/**
 * Result lines for the bet with Theodogre (story map market_duel, decision D-283). The story triggers move the gold;
 * these lines say what moved. A loss gives no XP, and the story goes on.
 */
/** After the market bet, win or lose: the party is healed (D-283). */
export const BET_HEAL_LINE = 'Guild medics touch each of you with a Medallion of Health. Everyone is back to full health.';

export function betLines(wager: number, won: boolean): string[] {
  if (won) return wager > 0 ? [`You win the bet: +${wager} gp.`] : [];
  return [wager > 0 ? `You lose the bet: -${wager} gp, and no XP.` : 'No XP for a lost fight.', 'Gravewatch Ford is next.'];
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
