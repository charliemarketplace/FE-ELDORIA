import { describe, expect, it } from 'vitest';
import { AMBUSH_HERO_SQUARES, AMBUSH_SQUARES, BANDIT_ARCHER, BANDIT_CUTTHROAT, BANDIT_LEADER, BANDIT_THUG, BANDIT_WITCH, ROAD_AMBUSH } from '../src/data/bandits';
import { BANDIT_BATTLES, banditCount, banditFoes, BANDS } from '../src/rpg/bandits';
import { battleSetup, FIELD_BATTLES, mapFor } from '../src/rpg/battles';
import { startingBag, suggestedParty } from '../src/rpg/character';
import { unitFigure } from '../src/rpg/castSprites';

const key = (p: { x: number; y: number }): string => `${p.x},${p.y}`;
const crValue = (cr: number): number => (cr >= 1 ? 2 ** ((cr - 1) / 2) : cr);
const CR: Record<string, number> = { leader: 2, cutthroat: 0.5, archer: 0.5, thug: 1, witch: 1 };

describe('road bandits (D-345)', () => {
  it('the stat blocks follow the SRD warrior and adept: CR by NPC level, attack = base attack + Str or Dex (+1 Weapon Focus)', () => {
    expect(BANDIT_CUTTHROAT.label).toContain('CR 1/2');
    expect(BANDIT_CUTTHROAT.attacks[0].bonus).toBe(1 + 1 + 1);
    expect(BANDIT_ARCHER.prefersRanged).toBe(true);
    expect(BANDIT_ARCHER.attacks[0]).toMatchObject({ mode: 'projectile', rangeIncrement: 60, bonus: 2 });
    expect(BANDIT_THUG.label).toContain('CR 1');
    expect(BANDIT_LEADER.label).toContain('CR 2');
    expect(BANDIT_LEADER.attacks[0].bonus).toBe(3 + 1 + 1);
    expect(BANDIT_WITCH.spells?.map((s) => s.id)).toEqual(['bless', 'cureLightWounds']);
    for (const b of [BANDIT_CUTTHROAT, BANDIT_ARCHER, BANDIT_THUG, BANDIT_LEADER, BANDIT_WITCH]) expect(unitFigure(b as never)).toBe('bandit');
  });

  it('every hero and bandit square is open ground on the road ambush map, and no two share a square', () => {
    const all = [...AMBUSH_HERO_SQUARES, ...Object.values(AMBUSH_SQUARES).flat()];
    for (const p of all) expect(ROAD_AMBUSH.passable(p), key(p)).toBe(true);
    expect(new Set(all.map(key)).size).toBe(all.length);
  });

  it('each band fits its squares, scales with the party, and grows from band to band', () => {
    const els: number[] = [];
    for (const id of BANDIT_BATTLES) {
      const used: Record<string, number> = {};
      for (const k of BANDS[id].kinds) used[k] = (used[k] ?? 0) + 1;
      for (const [k, n] of Object.entries(used)) expect(n, `${id} ${k}`).toBeLessThanOrEqual(AMBUSH_SQUARES[k as keyof typeof AMBUSH_SQUARES].length);
      expect(banditCount(id, 4, 'normal')).toBe(BANDS[id].four);
      expect(banditCount(id, 2, 'normal')).toBeLessThan(BANDS[id].four);
      expect(banditCount(id, 4, 'hard')).toBeGreaterThan(banditCount(id, 4, 'normal'));
      expect(banditCount(id, 4, 'story')).toBeLessThan(banditCount(id, 4, 'normal'));
      const sum = BANDS[id].kinds.slice(0, BANDS[id].four).reduce((n, k) => n + crValue(CR[k]), 0);
      els.push(1 + 2 * Math.log2(sum));
    }
    expect(els[0]).toBeLessThan(els[1]);
    expect(els[1]).toBeLessThan(els[2]);
  });

  it('a bandit fight is a field battle on the road ambush map, with the party on the road and the band to the east', () => {
    const members = suggestedParty();
    for (const id of BANDIT_BATTLES) {
      // The band's gold is in its purses now (D-354): a loot bag on each fallen bandit, not victory gold.
      expect(FIELD_BATTLES[id].gold).toBe(0);
      expect(mapFor(id)).toBe(ROAD_AMBUSH);
      const setup = battleSetup(id, { mode: 'custom', members, bag: startingBag(members) }, 'normal');
      const foes = setup.filter((s) => s.def.side === 'monsters');
      expect(foes.length).toBe(BANDS[id].four);
      expect(foes.every((f) => f.pos.x >= 8)).toBe(true);
      expect(setup.filter((s) => s.def.side === 'haterades').every((h) => h.pos.x <= 2)).toBe(true);
      expect(new Set(banditFoes(id, 4, 'hard').map((f) => f.def.id)).size).toBe(banditCount(id, 4, 'hard'));
    }
  });
});
