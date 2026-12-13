import { describe, expect, it } from 'vitest';
import { heroActs } from '../src/game/actionBar';
import { squareMenu } from '../src/game/squareMenu';
import { at, beetle, brannoc, ilsabet, rigged, tamsin } from './helpers';

// D-271: A on a square opens a short menu of what the hero can do there.
describe('square menu', () => {
  const opts = { mode: 'move' as const, weapon: 0, avoid: false };
  const sword = { kind: 'weapon' as const, index: 0, power: false };

  it('a foe in reach: Attack first, then Details and Danger area', () => {
    const b = rigged(Array(9).fill('.........'), [{ def: brannoc, pos: at(1, 4) }, { def: beetle, pos: at(2, 4) }]);
    const u = b.current();
    const items = squareMenu(b, u, at(2, 4), opts, sword);
    expect(items.map((i) => i.id)).toEqual(['attack', 'details', 'danger']);
    expect(items[0].plan).toMatchObject({ kind: 'attack', target: 'b' });
    expect(items[0].act).toEqual(sword);
    expect(items[1].plan).toEqual(items[0].plan);
  });

  it('an open square in reach: Move here; a far one: Double move here; one step: 5-foot step', () => {
    const b = rigged(Array(9).fill('.........'), [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(8, 8) }]);
    const u = b.current();
    expect(squareMenu(b, u, at(3, 1), opts, sword)[0]).toMatchObject({ id: 'move', label: 'Move here' });
    expect(squareMenu(b, u, at(7, 1), opts, sword)[0]).toMatchObject({ id: 'move', label: 'Double move here' });
    expect(squareMenu(b, u, at(2, 2), opts, sword)[0]).toMatchObject({ id: 'move', label: '5-foot step here' });
  });

  it("the hero's own square: Withdraw says what it does (D-282)", () => {
    const b = rigged(Array(9).fill('.........'), [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(8, 8) }]);
    const u = b.current();
    const w = squareMenu(b, u, u.pos, opts, sword).find((i) => i.id === 'withdraw');
    expect(w).toMatchObject({ label: 'Withdraw (retreat)' });
    expect(w?.sub).toMatch(/Whole turn/);
    expect(w?.sub).toMatch(/no free attacks/);
  });

  it("the hero's own square: End turn last", () => {
    const b = rigged(Array(9).fill('.........'), [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(8, 8) }]);
    const u = b.current();
    const ids = squareMenu(b, u, u.pos, opts, sword).map((i) => i.id);
    expect(ids[ids.length - 1]).toBe('end');
    expect(ids).not.toContain('attack');
  });

  it("the hero's own square after a move: End turn first, as Wait in Fire Emblem (D-276)", () => {
    const b = rigged(Array(9).fill('.........'), [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(8, 8) }]);
    const u = b.current();
    b.exec({ t: 'move', to: at(1, 3) });
    const ids = squareMenu(b, u, u.pos, opts, sword).map((i) => i.id);
    expect(ids[0]).toBe('end');
    expect(ids).toContain('undo');
  });

  it('the action used last comes first when it reaches the foe', () => {
    const b = rigged(Array(9).fill('.........'), [{ def: ilsabet, pos: at(1, 4) }, { def: beetle, pos: at(5, 4) }]);
    const u = b.current();
    const spell = heroActs(b, u).find((a) => a.kind === 'spell' && a.id === 'magicMissile')!;
    expect(spell).toBeTruthy();
    const items = squareMenu(b, u, at(5, 4), opts, spell);
    expect(items[0]).toMatchObject({ id: 'attack', act: spell, plan: { kind: 'cast', spell: 'magicMissile' } });
  });

  it('an open square: an area spell that lands there is offered after Move', () => {
    const b = rigged(Array(9).fill('.........'), [{ def: tamsin, pos: at(1, 4) }, { def: beetle, pos: at(8, 8) }]);
    const u = b.current();
    const items = squareMenu(b, u, at(3, 4), opts, sword);
    expect(items.map((i) => i.id)).toEqual(['move', 'cast']);
    expect(items[1]).toMatchObject({ label: 'Cast Grease here', plan: { kind: 'cast', spell: 'grease' } });
  });

  it('a square nobody can reach and no spell lands on gives the map menu (D-275)', () => {
    const b = rigged(Array(20).fill('....................'), [{ def: brannoc, pos: at(1, 1) }, { def: beetle, pos: at(19, 19) }]);
    const u = b.current();
    expect(squareMenu(b, u, at(18, 1), opts, sword).map((i) => i.id)).toEqual(['hero', 'units', 'status', 'danger', 'options', 'end']);
  });

  it('an ally square gives the map menu, with Undo once there is something to undo', () => {
    const b = rigged(Array(9).fill('.........'), [{ def: brannoc, pos: at(1, 1) }, { def: tamsin, pos: at(2, 1) }, { def: beetle, pos: at(8, 8) }]);
    const u = b.current();
    const ally = b.units.find((x) => x.side === u.side && x !== u)!;
    expect(squareMenu(b, u, ally.pos, opts, sword).map((i) => i.id)).toEqual(['hero', 'units', 'status', 'danger', 'options', 'end']);
    b.exec({ t: 'move', to: at(1, 3) });
    expect(squareMenu(b, u, ally.pos, opts, sword).map((i) => i.id)).toEqual(['hero', 'units', 'status', 'danger', 'options', 'undo', 'end']);
  });
});
