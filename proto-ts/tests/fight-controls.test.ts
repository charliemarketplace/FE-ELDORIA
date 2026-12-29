import { describe, expect, it } from 'vitest';
import { openingSpell, padHintParts, targetOrder, undoPress } from '../src/game/actionBar';
import { squareMenu } from '../src/game/squareMenu';
import { POTIONS, type SpellKnown, type UnitDef } from '../src/rules/units';
import { at, beetle, brannoc, ilsabet, rigged } from './helpers';

// D-356: the fight controls after the review of 2026-12-29.
describe('B undoes only on a second press (D-356)', () => {
  it('arms on the first press, undoes on a second within the time, arms again after it', () => {
    expect(undoPress(0, 1000)).toBe('arm');
    expect(undoPress(1000, 2500)).toBe('undo');
    expect(undoPress(1000, 4000)).toBe('arm');
    expect(undoPress(1000, 1000 + 2999, 3000)).toBe('undo');
  });
});

describe('a caster opens on a damage spell (D-356)', () => {
  const dmg = (id: string): boolean => id === 'magicMissile' || id === 'fireball';
  const ready = (): boolean => true;
  it('a sorcerer or wizard starts on the first starred damage spell', () => {
    expect(openingSpell('Human Sorcerer 6', ['grease', 'magicMissile', 'fireball'], dmg, ready)).toBe('magicMissile');
    expect(openingSpell('Elf Wizard 3', ['fireball'], dmg, ready)).toBe('fireball');
  });
  it('anyone else, or a caster with no damage spell ready, keeps the weapon', () => {
    expect(openingSpell('Dwarf Cleric 3', ['magicMissile'], dmg, ready)).toBeNull();
    expect(openingSpell('Human Sorcerer 6', ['grease'], dmg, ready)).toBeNull();
    expect(openingSpell('Human Sorcerer 6', ['magicMissile'], dmg, () => false)).toBeNull();
  });
});

describe('the pad line has three parts at most (D-356)', () => {
  const base = { menu: false, preview: false, armed: false, a: 'Act', act: 'Longsword', foes: 2, place: 1 };
  it('browse: A, L, R with the foe count', () => {
    expect(padHintParts(base)).toEqual([['A', 'Act'], ['L', 'Longsword'], ['R', 'Foe 1/2']]);
    expect(padHintParts({ ...base, place: 0 })[2]).toEqual(['R', 'Next foe']);
  });
  it('a preview: A, B, L; armed undo: B first; the menu: A, B, cross', () => {
    expect(padHintParts({ ...base, preview: true, a: 'Attack' })).toEqual([['A', 'Attack'], ['B', 'Back'], ['L', 'Longsword']]);
    expect(padHintParts({ ...base, armed: true })[0]).toEqual(['B', 'Undo now']);
    expect(padHintParts({ ...base, menu: true })).toEqual([['A', 'Choose'], ['B', 'Close'], ['✚', 'Move']]);
    for (const s of [base, { ...base, preview: true }, { ...base, armed: true }, { ...base, menu: true }]) expect(padHintParts(s).length).toBeLessThanOrEqual(3);
  });
  it('targets go nearest first', () => {
    expect(targetOrder({ x: 0, y: 0 }, [{ x: 5, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }])).toEqual([{ x: 1, y: 1 }, { x: 2, y: 0 }, { x: 5, y: 0 }]);
  });
});

describe('square menu changes (D-356)', () => {
  const opts = { mode: 'move' as const, weapon: 0, avoid: false };
  const sword = { kind: 'weapon' as const, index: 0, power: false };
  const potion = (id: keyof typeof POTIONS): SpellKnown => ({ id, uses: 1, dc: 0, level: POTIONS[id].level, cl: POTIONS[id].cl, potion: true });
  const withSpells = (def: UnitDef, spells: SpellKnown[]): UnitDef => ({ ...def, spells: [...(def.spells ?? []), ...spells] });

  it("the hero's own menu offers every potion it carries as Drink, Enlarge Person too", () => {
    const b = rigged(Array(9).fill('.........'), [{ def: withSpells(brannoc, [potion('potionCureLight'), potion('potionEnlarge')]), pos: at(1, 1) }, { def: beetle, pos: at(8, 8) }]);
    const u = b.current();
    const labels = squareMenu(b, u, u.pos, opts, sword).map((i) => i.label);
    expect(labels).toContain('Drink Potion of Cure Light Wounds');
    expect(labels).toContain('Drink Potion of Enlarge Person');
  });

  it('an ally square offers no potion', () => {
    const b = rigged(Array(9).fill('.........'), [
      { def: withSpells(brannoc, [potion('potionCureLight')]), pos: at(1, 1) },
      { def: { ...ilsabet, side: brannoc.side }, pos: at(2, 1) },
      { def: beetle, pos: at(8, 8) },
    ]);
    const u = b.current();
    const ally = b.units.find((x) => x !== u && x.side === u.side)!;
    expect(squareMenu(b, u, ally.pos, opts, sword).some((i) => /Potion/.test(i.label))).toBe(false);
  });

  it("a foe's menu names a spell as Cast, not Attack", () => {
    const b = rigged(Array(9).fill('.........'), [{ def: ilsabet, pos: at(1, 4) }, { def: beetle, pos: at(5, 4) }]);
    const u = b.current();
    const items = squareMenu(b, u, at(5, 4), opts, { kind: 'spell', id: 'magicMissile' });
    expect(items[0]).toMatchObject({ id: 'attack', label: 'Cast Magic Missile' });
  });
});
