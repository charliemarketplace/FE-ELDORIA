import { describe, expect, it } from 'vitest';
import type { UnitDef } from '../src/rules/units';
import { at, beetle, ilsabet, OPEN, rigged, tamsin } from './helpers';

/**
 * SRD Web (D-337): anchors, movement by Strength or Escape Artist check, breaking loose, and the entangled condition.
 * Grease stays as it was (HR-GREASE), so the two spells play differently.
 */

/** A 13 x 7 field with walls 3 squares north and south of (5,3). */
const CORRIDOR = ['.....#.......', '.............', '.............', '.............', '.............', '.............', '.....#.......'];

describe('Web anchors (HR-WEB)', () => {
  it('given open ground, then Web cannot be cast, but Grease can', () => {
    const b = rigged(OPEN, [{ def: ilsabet, pos: at(0, 0) }, { def: tamsin, pos: at(0, 1) }, { def: beetle, pos: at(4, 4) }]);
    expect(b.webAnchors(at(2, 2))).toBeNull();
    expect(b.spellArea(b.unit('ilsabet'), 'web', at(2, 2))).toBeNull();
    expect(b.spellArea(b.unit('tamsin'), 'grease', at(2, 2))).not.toBeNull();
  });

  it('given a wall on one side only, then the web has nothing to hold on the other side', () => {
    const map = CORRIDOR.map((r, y) => (y === 6 ? r.replace('#', '.') : r));
    const b = rigged(map, [{ def: ilsabet, pos: at(0, 0) }, { def: beetle, pos: at(12, 3) }]);
    expect(b.webAnchors(at(5, 3))).toBeNull();
  });

  it('given walls north and south, trees on a diagonal or a coffin and a door east and west, then the web holds', () => {
    expect(rigged(CORRIDOR, [{ def: ilsabet, pos: at(0, 0) }]).webAnchors(at(5, 3))).toEqual([at(5, 0), at(5, 6)]);
    const trees = rigged(['.......', '.......', '..T....', '.......', '.......', '.....T.', '.......'], [{ def: ilsabet, pos: at(0, 0) }]);
    expect(trees.webAnchors(at(3, 3))).toEqual([at(5, 5), at(2, 2)]);
    const far = rigged(['T........', '.........', '.........', '.........', '.........', '.........', '.........', '.........', '........T'], [{ def: ilsabet, pos: at(8, 0) }]);
    expect(far.webAnchors(at(4, 4))).toBeNull(); // 4 squares out on a diagonal is 30 ft.: beyond the 20-ft. spread
    const room = rigged(['.......', 'S.....+', '.......'], [{ def: ilsabet, pos: at(0, 0) }]);
    expect(room.webAnchors(at(3, 1))).toEqual([at(6, 1), at(0, 1)]);
  });
});

describe('moving through web (SRD Web)', () => {
  /** Web cast at (5,3); the beetle 4 squares east of its edge, on its own turn. */
  function webbed(d20s: number[], def: UnitDef = beetle) {
    const b = rigged(CORRIDOR, [{ def: ilsabet, pos: at(0, 0) }, { def, pos: at(12, 3) }]);
    b.exec({ t: 'cast', spell: 'web', at: at(5, 3) });
    b.exec({ t: 'end' });
    b.rng.d20 = () => d20s.shift() ?? 10;
    return { b, t: b.unit(def.id) };
  }

  it('given a Strength check of 20, then the creature gets 10 ft. into the web this turn and no further', () => {
    const { b, t } = webbed([20]);
    expect(b.field(at(8, 3)).web).toBeDefined();
    expect(b.field(at(9, 3)).web).toBeUndefined();
    b.exec({ t: 'move', to: at(6, 3) }); // 6 squares: 2 to the edge, then 4 more through web
    expect(t.pos).toEqual(at(7, 3)); // 20 - 10 = 10: two squares, (8,3) and (7,3)
    expect(t.entangled).toBe(true);
    expect(t.stuck).toBe(false);
    expect(b.log.filter((l) => l.text.includes('pushes through the web'))).toHaveLength(1);
  });

  it('given one check a turn, then a second move the same turn spends what is left of it', () => {
    const { b, t } = webbed([25]);
    b.exec({ t: 'move', to: at(9, 3) }); // up to the edge: no check yet
    expect(b.log.some((l) => l.text.includes('pushes through the web'))).toBe(false);
    b.exec({ t: 'move', to: at(6, 3) }); // check 25: 15 ft., three web squares
    expect(t.pos).toEqual(at(6, 3));
    expect(b.log.filter((l) => l.text.includes('pushes through the web'))).toHaveLength(1);
  });

  it('given a creature that saved against the web, then it is entangled but may try to move', () => {
    const b = rigged(CORRIDOR, [{ def: ilsabet, pos: at(0, 0) }, { def: beetle, pos: at(5, 3) }], [15]);
    b.exec({ t: 'cast', spell: 'web', at: at(5, 3) });
    const t = b.unit('b');
    expect([t.entangled, t.stuck]).toEqual([true, false]);
    b.exec({ t: 'end' });
    expect(b.current().id).toBe('b');
    expect(b.moveOptions(t).size).toBeGreaterThan(0);
    expect(b.canStep(t)).toBe(false); // web stops a 5-foot step
  });

  it('given a better Escape Artist than Strength, then the creature uses Escape Artist, -2 while entangled', () => {
    const nimble: UnitDef = { ...beetle, id: 'n', name: 'Nimble beetle', short: 'N', escapeArtist: 8 };
    const { b, t } = webbed([10], nimble);
    b.exec({ t: 'move', to: at(6, 3) });
    expect(b.log.some((l) => l.text === 'N pushes through the web: Escape Artist 10+8 = 18, 5 ft.')).toBe(true);
    expect(t.pos).toEqual(at(8, 3));
  });

  it('given a stuck creature, then Escape Artist breaks it loose at DC 25 when that is the better chance', () => {
    const nimble: UnitDef = { ...beetle, id: 'n', name: 'Nimble beetle', short: 'N', escapeArtist: 12 };
    const b = rigged(CORRIDOR, [{ def: ilsabet, pos: at(0, 0) }, { def: nimble, pos: at(5, 3) }], [2, 15]);
    b.exec({ t: 'cast', spell: 'web', at: at(5, 3) });
    const t = b.unit('n');
    expect(t.stuck).toBe(true);
    b.exec({ t: 'end' });
    b.exec({ t: 'breakFree' }); // 15 + 12 - 2 = 25 vs DC 25
    expect(t.stuck).toBe(false);
    expect(b.log.some((l) => l.text === 'N Escape Artist check 15+10 = 25 vs DC 25: breaks loose')).toBe(true);
  });
});

describe('the entangled condition (SRD)', () => {
  it('given an entangled creature, then -2 on Reflex saves and -2 more on ranged attacks (-4 Dex)', () => {
    const b = rigged(CORRIDOR, [{ def: ilsabet, pos: at(0, 0) }, { def: beetle, pos: at(5, 3) }], [20]);
    b.exec({ t: 'cast', spell: 'web', at: at(5, 3) });
    const i = b.unit('ilsabet');
    i.entangled = true;
    const ranged = i.attacks.find((a) => a.mode !== 'melee')!;
    expect(ranged).toBeDefined();
    const mods = b.attackBonuses(i, b.unit('b'), ranged);
    expect(mods).toContainEqual(expect.objectContaining({ label: 'Entangled', value: -2 }));
    expect(mods).toContainEqual(expect.objectContaining({ label: 'Entangled (-4 Dex)', value: -2 }));
    const g = rigged(OPEN, [{ def: tamsin, pos: at(0, 0) }, { def: beetle, pos: at(3, 3) }], [12]);
    g.unit('b').entangled = true;
    g.exec({ t: 'cast', spell: 'grease', at: at(2, 2) });
    expect(g.log.some((l) => l.text === 'B Reflex save vs grease: 12-2 = 10 vs DC 13, failed')).toBe(true);
  });

  it('given an entangled caster, then a Concentration check (DC 15 + spell level) or the spell is lost', () => {
    const b = rigged(CORRIDOR, [{ def: ilsabet, pos: at(0, 3) }, { def: beetle, pos: at(4, 3) }], [3]);
    const i = b.unit('ilsabet');
    i.entangled = true;
    b.exec({ t: 'cast', spell: 'magicMissile', at: at(4, 3) }); // 3 + 7 = 10 vs DC 16
    expect(b.log.some((l) => l.text === 'Ilsabet casts while entangled: Concentration 3+7 = 10 vs DC 16: the spell is lost')).toBe(true);
    expect(b.unit('b').hp).toBe(b.unit('b').maxHp);
  });
});
