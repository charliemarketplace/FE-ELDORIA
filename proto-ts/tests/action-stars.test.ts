import { describe, expect, it } from 'vitest';
import { actKey, actRows, actTabs, allActs, autoActionKeys, ringActs, starKeys, swapActStar, tabRows, toggleActStar } from '../src/game/actionBook';
import { cleanPrefs, RING_CAP } from '../src/game/spellBook';
import type { UnitDef } from '../src/rules/units';
import { at, beetle, brannoc, ilsabet, rigged, tamsin } from './helpers';

// D-359: stars for every action, one book per hero, the starred list is what L steps through.
const open = Array(9).fill('.........');
const fighter: UnitDef = { ...brannoc, rage: { uses: 1, level: 1, conMod: 2 } };
const battle = (def: UnitDef) => {
  const b = rigged(open, [{ def, pos: at(1, 4) }, { def: beetle, pos: at(7, 4) }]);
  return { b, u: b.current() };
};

describe('action keys and lists (D-359)', () => {
  it('keys: weapons by name with their setting, spells by id, abilities, the flask', () => {
    const { b, u } = battle(fighter);
    const keys = allActs(b, u).map((a) => actKey(u, a));
    expect(keys).toEqual(expect.arrayContaining(['w-longsword', 'w-longsword-power', 'w-javelin', 'a-rage']));
    const s = battle(ilsabet);
    expect(allActs(s.b, s.u).map((a) => actKey(s.u, a))).toEqual(expect.arrayContaining(['w-light-crossbow', 'magicMissile', 'acidArrow']));
  });

  it('starter stars by class group: a fighter gets weapons, Power Attack and Rage; a sorcerer spells first', () => {
    const f = battle(fighter);
    expect(autoActionKeys(f.b, f.u)).toEqual(['w-longsword', 'w-javelin', 'w-longsword-power', 'a-rage']);
    const s = battle(ilsabet);
    const keys = autoActionKeys(s.b, s.u);
    expect(keys[0]).toMatch(/magicMissile|acidArrow/);
    expect(keys).toContain('w-light-crossbow');
    expect(keys.length).toBeLessThanOrEqual(RING_CAP);
  });

  it('L steps the starred actions, any kind, in star order', () => {
    const { b, u } = battle(fighter);
    const p = { v: 2, stars: ['a-rage', 'w-javelin'] };
    expect(ringActs(b, u, p).map((a) => actKey(u, a))).toEqual(['a-rage', 'w-javelin']);
  });

  it('stars saved before D-359 (spells only) keep the weapons in front', () => {
    const s = battle(ilsabet);
    expect(starKeys(s.b, s.u, { stars: ['acidArrow'] })).toEqual(['w-light-crossbow', 'w-dagger', 'acidArrow']);
  });

  it('starring makes the list the player\'s own; a full list asks which to drop', () => {
    const { b, u } = battle(fighter);
    const off = toggleActStar(b, u, undefined, 'w-javelin');
    expect(off.prefs.v).toBe(2);
    expect(starKeys(b, u, off.prefs)).toEqual(['w-longsword', 'w-longsword-power', 'a-rage']);
    const full = { v: 2, stars: ['w-longsword', 'w-javelin', 'w-longsword-power', 'a-rage', 'x1', 'x2', 'x3', 'x4'] };
    // Unknown keys are dropped, so this list is not full.
    expect(toggleActStar(b, u, full, 'w-javelin').full).toBeFalsy();
    const swapped = swapActStar(b, u, { v: 2, stars: ['w-longsword', 'a-rage'] }, 'a-rage', 'w-javelin');
    expect(swapped.stars).toEqual(['w-longsword', 'w-javelin']);
  });

  it('the book has tabs by kind and rows for every kind', () => {
    const t = battle({ ...tamsin, music: { uses: 3, level: 3, bonus: 1 } });
    const rows = actRows(t.b, t.u, undefined, null);
    const tabs = actTabs(rows);
    expect(tabs.slice(0, 4)).toEqual(['star', 'all', 'weapons', 'abilities']);
    expect(tabs).toContain(1);
    expect(tabRows(rows, [], 'weapons', 'damage', []).every((r) => r.kind === 'weapon')).toBe(true);
    expect(rows.find((r) => r.key === 'a-sing')?.kind).toBe('ability');
  });

  it('a save keeps action keys and the version, and drops unknown keys', () => {
    expect(cleanPrefs({ v: 2, stars: ['w-longsword-power', 'a-rage', 'flask', 'magicMissile', 'nope', 'a-fly'] })).toEqual({ v: 2, stars: ['w-longsword-power', 'a-rage', 'flask', 'magicMissile'] });
    expect(cleanPrefs({ tab: 'weapons' })).toEqual({ tab: 'weapons' });
  });
});
