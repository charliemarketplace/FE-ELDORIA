/**
 * The hit points a unit had right after one battle event (D-343). The rules work out a whole action (a full attack,
 * Rapid Shot, Magic Missile) before the battle screen plays it, one event at a time. Each damage number must move the
 * HP bar by its own amount, so the screen keeps the hit points that the event left, not the unit's hit points at the
 * end of the action. Pure: no Phaser. Tests: tests/hp-snapshot.test.ts.
 */
import type { Battle, BattleEvent } from '../rules/battle';

export interface HpSnapshot {
  unit: string;
  hp: number;
  down: boolean;
}

/** The unit an event changes the hit points or the conditions of, if any. */
export function eventUnit(e: BattleEvent): string | null {
  if (e.kind === 'attack') return e.result.target;
  if (e.kind === 'damage' || e.kind === 'heal' || e.kind === 'status') return e.unit;
  return null;
}

/** Call when the event is emitted: the rules have already applied it, so the unit's hit points are the ones after it. */
export function snapshotOf(b: Battle, e: BattleEvent): HpSnapshot | null {
  const id = eventUnit(e);
  const u = id ? b.units.find((x) => x.id === id) : undefined;
  return u ? { unit: u.id, hp: u.hp, down: u.down } : null;
}
