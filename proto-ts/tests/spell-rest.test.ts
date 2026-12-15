import { describe, expect, it } from 'vitest';
import { applyBattleResult, partyUnitDefs, spentKey, suggestedParty, type BattleSurvivor } from '../src/rpg/character';
import { campRest, coinRest, innRest, partyNeedsRest, partySpent, prepareSpells } from '../src/rpg/rest';
import { repair } from '../src/rpg/save';
import type { GameState, Party } from '../src/rpg/types';
import type { UnitDef } from '../src/rules/units';

/** The suggested party (fighter, rogue, wizard, cleric) with no bag. */
const party = (): Party => ({ mode: 'custom', members: suggestedParty(), bag: {} });

/** A bare game state: only the fields the rest functions read. */
const state = (p: Party, flags: Record<string, unknown> = {}): GameState => ({ party: p, story: { flags: { gold: 100, ...flags } } } as unknown as GameState);

/** Survivors of a fight in which `cast` gives the uses each hero spent, by spell id. */
function fight(p: Party, cast: Record<string, number>): BattleSurvivor[] {
  return partyUnitDefs(p).map((d: UnitDef) => ({
    id: d.id,
    hp: d.hp,
    down: false,
    spells: d.spells?.map((s) => ({ ...s, uses: s.scroll ? s.uses : Math.max(0, s.uses - (cast[s.id] ?? 0)) })),
  }));
}

const wizardUses = (p: Party, id: string): number => partyUnitDefs(p)[2].spells?.find((s) => s.id === id && !s.scroll)?.uses ?? -1;

describe('spells per day last until a rest (D-292)', () => {
  it('given a wizard who casts Magic Missile, when the next fight starts, then the spent use is still gone', () => {
    const p = party();
    const before = wizardUses(p, 'magicMissile');
    expect(before).toBeGreaterThan(1);
    applyBattleResult(p, fight(p, { magicMissile: 1 }));
    expect(wizardUses(p, 'magicMissile')).toBe(before - 1);
    expect(p.members[2].spent?.[spentKey({ id: 'magicMissile', level: 1 })]).toBe(1);
  });

  it('given two fights with no rest, when the uses run out, then the spell stays at 0 and is not negative', () => {
    const p = party();
    const all = wizardUses(p, 'magicMissile');
    applyBattleResult(p, fight(p, { magicMissile: all }));
    applyBattleResult(p, fight(p, { magicMissile: 5 }));
    expect(wizardUses(p, 'magicMissile')).toBe(0);
    expect(partySpent(p)).toBe(true);
  });

  it('given a fight with no spell cast, then nothing is recorded as spent', () => {
    const p = party();
    applyBattleResult(p, fight(p, {}));
    expect(partySpent(p)).toBe(false);
    expect(p.members.every((m) => m.spent === undefined)).toBe(true);
  });

  for (const [name, rest] of [
    ['a campfire', (st: GameState) => campRest(st, () => 1)],
    ['the inn', (st: GameState) => innRest(st)],
    ['a rest coin', (st: GameState) => coinRest(st)],
  ] as const) {
    it(`given spent spells, when the party rests at ${name}, then every use comes back`, () => {
      const p = party();
      const all = wizardUses(p, 'magicMissile');
      applyBattleResult(p, fight(p, { magicMissile: 2, grease: 1 }));
      const st = state(p, { rest_coins: 1 });
      const r = rest(st);
      expect(wizardUses(p, 'magicMissile')).toBe(all);
      expect(partySpent(p)).toBe(false);
      expect(r.lines.join(' ')).toContain('Spells are prepared again');
    });
  }

  it('given a missed Heal check at a campfire, then spells are still prepared again', () => {
    const p = party();
    applyBattleResult(p, fight(p, { magicMissile: 1 }));
    for (const m of p.members) m.hp = 1;
    const r = campRest(state(p), () => 1);
    expect(r.check?.success).toBe(false);
    expect(partySpent(p)).toBe(false);
  });

  it('given a party at full hit points with spent spells, then it still needs a rest', () => {
    const p = party();
    expect(partyNeedsRest(p)).toBe(false);
    applyBattleResult(p, fight(p, { grease: 1 }));
    expect(partyNeedsRest(p)).toBe(true);
    prepareSpells(p);
    expect(partyNeedsRest(p)).toBe(false);
  });

  it('given a save with a broken spent record, when it loads, then only whole positive counts for spell keys stay', () => {
    const p = party();
    (p.members[2] as unknown as { spent: unknown }).spent = { 'spell:magicMissile:1': 2, 'spell:grease:1': -1, junk: 3, 'spell:web:2': 1.5 };
    (p.members[0] as unknown as { spent: unknown }).spent = 'bad';
    repair({ party: p } as unknown as Record<string, unknown>);
    expect(p.members[2].spent).toEqual({ 'spell:magicMissile:1': 2 });
    expect(p.members[0].spent).toBeUndefined();
  });
});
