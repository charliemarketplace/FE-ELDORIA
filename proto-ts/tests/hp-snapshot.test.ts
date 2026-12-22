import { describe, expect, it } from 'vitest';
import type { BattleEvent } from '../src/rules/battle';
import { snapshotOf, type HpSnapshot } from '../src/game/hpSnapshot';
import { at, ghoul, ilsabet, OPEN, rigged } from './helpers';

describe('the HP bar drops hit by hit (D-343)', () => {
  it('given Magic Missile with four missiles, then each damage event keeps the hit points that hit left', () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: { ...ghoul, hp: 99 }, pos: at(4, 0) }]);
    b.unit('ilsabet').spells![0].cl = 7;
    const seen: Array<{ e: BattleEvent; snap: HpSnapshot | null }> = [];
    b.onEvent = (e) => seen.push({ e, snap: snapshotOf(b, e) });
    const start = b.unit('g').hp;
    b.exec({ t: 'cast', spell: 'magicMissile', at: at(4, 0) });
    const hits = seen.filter((x) => x.e.kind === 'damage');
    expect(hits).toHaveLength(4);
    let hp = start;
    for (const h of hits) {
      if (h.e.kind !== 'damage') throw new Error('not damage');
      hp -= h.e.amount;
      expect(h.snap).toEqual({ unit: 'g', hp, down: hp <= 0 && b.unit('g').down });
    }
    expect(hp).toBe(b.unit('g').hp);
  });

  it('given an event with no unit, then there is no snapshot', () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: ghoul, pos: at(4, 0) }]);
    expect(snapshotOf(b, { kind: 'spell', unit: 'ilsabet', spell: 'magicMissile', squares: [], lost: false })).toBeNull();
  });
});
