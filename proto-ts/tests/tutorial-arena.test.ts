/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { autoBattle } from '../src/rules/ai';
import { drAgainst, drText, weaponDamageType } from '../src/rules/units';
import type { Battle } from '../src/rules/battle';
import { partyUnitDefs, startingBag, suggestedParty } from '../src/rpg/character';
import { unitFigure } from '../src/rpg/castSprites';
import { entry, monsterEntryId } from '../src/rpg/codex';
import { ITEMS } from '../src/rpg/items';
import { newGameState, Session } from '../src/rpg/session';
import { buy, buyPrice, VERAS_STALL } from '../src/rpg/shop';
import {
  ARENA_ALCHEMIST,
  ARENA_FOE_SQUARES,
  ARENA_HERO_SQUARES,
  ARENA_BESTIARY,
  ARENA_SMITH,
  ARENA_WAVE_PLAN,
  arenaAftermath,
  arenaBlocked,
  arenaCreature,
  arenaSetup,
  crText,
  crValue,
  newArenaRun,
  startArenaWave,
  TUTORIAL_ARENA,
  waveBudget,
  waveFoes,
  waveLine,
  wavePlan,
} from '../src/rpg/tutorialArena';
import type { GameState, Party } from '../src/rpg/types';
import { buildStory } from '../src/story/load';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);

const party = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};
const game = (p: Party = party()): GameState => newGameState(story, { seed: 99, party: p });
const key = (p: { x: number; y: number }): string => `${p.x},${p.y}`;

/** End the battle by hand: every foe down (a win) or every hero down (a loss). */
function finish(b: Battle, won: boolean): void {
  for (const u of b.units) {
    if ((u.side === 'monsters') === won) {
      u.hp = -1;
      u.down = true;
    }
  }
  expect(b.outcome()).toBe(won ? 'haterades' : 'monsters');
}

describe('tutorial arena: the map', () => {
  it('is an open 12 x 10 ring: every square passable, nothing gives cover or high ground, start squares distinct', () => {
    expect([TUTORIAL_ARENA.width, TUTORIAL_ARENA.height]).toEqual([12, 10]);
    for (const p of TUTORIAL_ARENA.squares()) {
      const t = TUTORIAL_ARENA.terrain(p);
      expect(t.passable && !t.blocksSight && !t.high && t.concealment === 0 && t.cost === 1, key(p)).toBe(true);
    }
    const starts = [...ARENA_HERO_SQUARES, ...ARENA_FOE_SQUARES].map(key);
    expect(new Set(starts).size).toBe(starts.length);
    expect(ARENA_HERO_SQUARES.length).toBe(7);
  });
});

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 3);
const PARTIES = [1, 2, 4, 7];
const DIFFS = ['story', 'normal', 'hard'] as const;
const value = (ids: string[]): number => ids.reduce((n, id) => n + crValue(arenaCreature(id).cr), 0);

describe('tutorial arena: the bestiary', () => {
  it('has seventeen creatures in CR order, 1/4 to 5, each with a short tag, an Encyclopedia entry and a pixel figure', () => {
    expect(ARENA_BESTIARY.length).toBe(17);
    const crs = ARENA_BESTIARY.map((c) => c.cr);
    expect(crs).toEqual([...crs].sort((a, b) => a - b));
    expect([crs[0], crs[crs.length - 1]]).toEqual([1 / 4, 5]);
    expect(new Set(ARENA_BESTIARY.map((c) => c.id)).size).toBe(17);
    expect(new Set(ARENA_BESTIARY.map((c) => c.short)).size).toBe(17);
    for (const c of ARENA_BESTIARY) {
      const d = c.def(4, 'normal');
      expect(d.side, c.id).toBe('monsters');
      expect(d.hp > 0 && d.attacks.length > 0, c.id).toBe(true);
      expect(entry(monsterEntryId(d.race))?.category, d.race).toBe('monsters');
      expect(unitFigure({ id: `arena_${c.id}1`, race: d.race, art: d.art, type: d.type }), d.race).not.toBe('npc-foe');
    }
    expect(() => arenaCreature('dragon')).toThrow();
  });

  it('writes CRs as the SRD does and values them by the encounter-level rule (two of a CR are one of CR + 2)', () => {
    expect([1 / 4, 1 / 3, 1 / 2, 1, 2, 5].map(crText)).toEqual(['1/4', '1/3', '1/2', '1', '2', '5']);
    expect(crValue(1 / 3)).toBeCloseTo(1 / 3);
    expect(crValue(1)).toBe(1);
    expect(crValue(3)).toBe(2);
    expect(crValue(5)).toBe(4);
    expect(2 * crValue(2)).toBeCloseTo(crValue(4));
  });

  it('the giant owl has no nest to guard here; the skeleton takes 5 less from slashing and piercing, not from a mace', () => {
    const owl = arenaCreature('owl').def(4, 'normal');
    expect(owl.guardsWithin).toBeUndefined();
    const sk = arenaCreature('skeleton').def(4, 'normal');
    expect([sk.damageReduction, sk.drBypass]).toEqual([5, 'bludgeoning']);
    expect(drText(sk)).toBe('DR 5/bludgeoning');
    expect(drAgainst(sk, { dmgType: weaponDamageType('Heavy Mace') })).toBe(0);
    expect(drAgainst(sk, { dmgType: weaponDamageType('Morningstar') })).toBe(0);
    expect(drAgainst(sk, { dmgType: weaponDamageType('Longsword') })).toBe(5);
    expect(drAgainst(sk, { dmgType: weaponDamageType('Shortbow') })).toBe(5);
    expect(drAgainst(sk, {})).toBe(5);
    const mummy = arenaCreature('mummy').def(4, 'normal');
    expect(drAgainst(mummy, { dmgType: 'bludgeoning' })).toBe(mummy.damageReduction ?? 0);
  });

  it('every weapon the heroes can carry has a damage type', () => {
    for (const def of partyUnitDefs(party())) for (const a of def.attacks) expect(a.dmgType, `${def.name}: ${a.name}`).toBeTruthy();
  });
});

describe('tutorial arena: waves', () => {
  it('the same run seed, wave, party size and difficulty always give the same creatures', () => {
    for (const seed of SEEDS.slice(0, 10)) for (let w = 1; w <= 9; w++) expect(waveFoes(w, 4, 'normal', seed)).toEqual(waveFoes(w, 4, 'normal', seed));
    expect(() => waveFoes(0, 4, 'normal')).toThrow(/no wave/);
    expect(() => waveFoes(1.5, 4, 'normal')).toThrow(/no wave/);
  });

  it('different run seeds give different waves', () => {
    for (let w = 1; w <= 6; w++) {
      const kinds = new Set(SEEDS.map((s) => waveFoes(w, 4, 'normal', s).join('+')));
      expect(kinds.size, `wave ${w}`).toBeGreaterThan(2);
    }
  });

  it('for every seed, party size and difficulty: one to eight creatures, at most two kinds, none above the wave top CR', () => {
    for (const seed of SEEDS) {
      for (const size of PARTIES) {
        for (const diff of DIFFS) {
          for (let w = 1; w <= 12; w++) {
            const foes = waveFoes(w, size, diff, seed);
            const where = `seed ${seed}, ${size} heroes, ${diff}, wave ${w}: ${foes.join('+')}`;
            expect(foes.length, where).toBeGreaterThanOrEqual(1);
            expect(foes.length, where).toBeLessThanOrEqual(ARENA_FOE_SQUARES.length);
            expect(new Set(foes).size, where).toBeLessThanOrEqual(2);
            for (const id of foes) expect(arenaCreature(id).cr, where).toBeLessThanOrEqual(wavePlan(w).maxCr + 1e-9);
          }
        }
      }
    }
  });

  it('keeps to the budget, and with four heroes on Normal the lead comes from the wave lead range', () => {
    for (const seed of SEEDS) {
      for (const size of PARTIES) {
        for (const diff of DIFFS) {
          for (let w = 1; w <= 12; w++) {
            const foes = waveFoes(w, size, diff, seed);
            const budget = waveBudget(w, size, diff);
            const weakest = Math.min(...ARENA_BESTIARY.map((c) => crValue(c.cr)));
            if (foes.length > 1 || crValue(arenaCreature(foes[0]).cr) > weakest) expect(value(foes), `${seed} ${size} ${diff} ${w}`).toBeLessThanOrEqual(budget + 1e-9);
          }
        }
      }
      for (let w = 1; w <= ARENA_WAVE_PLAN.length; w++) {
        const lead = arenaCreature(waveFoes(w, 4, 'normal', seed)[0]).cr;
        const [lo, hi] = wavePlan(w).lead;
        expect(lead >= lo - 1e-9 && lead <= hi + 1e-9, `seed ${seed} wave ${w}: CR ${lead}`).toBe(true);
      }
    }
  });

  it('spends most of the budget when the squares allow it', () => {
    for (const seed of SEEDS) for (let w = 1; w <= ARENA_WAVE_PLAN.length; w++) {
      const foes = waveFoes(w, 4, 'normal', seed);
      if (foes.length < ARENA_FOE_SQUARES.length) expect(value(foes), `seed ${seed} wave ${w}`).toBeGreaterThan(waveBudget(w, 4, 'normal') * 0.6);
    }
  });

  it('sends more for a bigger party and on Hard, less on Story', () => {
    const total = (w: number, size: number, diff: (typeof DIFFS)[number]) => SEEDS.reduce((n, s) => n + value(waveFoes(w, size, diff, s)), 0);
    for (let w = 1; w <= ARENA_WAVE_PLAN.length; w++) {
      expect(total(w, 7, 'normal'), `wave ${w}`).toBeGreaterThan(total(w, 2, 'normal'));
      expect(total(w, 4, 'hard'), `wave ${w}`).toBeGreaterThan(total(w, 4, 'story'));
    }
    expect(waveFoes(1, 1, 'story', 5)).toEqual(['kobold']);
  });

  it('wave 1 is CR 1/4 and 1/3 only; wave 7 for four heroes on Normal is the crypt mummy; the owlbear can come on wave 6', () => {
    for (const s of SEEDS) for (const id of waveFoes(1, 4, 'normal', s)) expect(arenaCreature(id).cr).toBeLessThanOrEqual(1 / 3);
    for (const s of SEEDS) expect(waveFoes(7, 4, 'normal', s)).toEqual(['mummy']);
    expect(SEEDS.some((s) => waveFoes(6, 4, 'normal', s).includes('owlbear'))).toBe(true);
    const seen = new Set(SEEDS.flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8].flatMap((w) => waveFoes(w, 4, 'normal', s))));
    expect([...seen].sort()).toEqual(ARENA_BESTIARY.map((c) => c.id).sort());
  });

  it('names the wave strongest first, with each CR', () => {
    for (const s of SEEDS.slice(0, 10)) {
      const line = waveLine(3, 4, 'normal', s);
      const foes = waveFoes(3, 4, 'normal', s);
      for (const id of new Set(foes)) {
        const c = arenaCreature(id);
        const n = foes.filter((f) => f === id).length;
        expect(line).toContain(`${n} ${n === 1 ? c.name : c.plural} (CR ${crText(c.cr)})`);
      }
    }
    expect(waveLine(7, 4, 'normal', 1)).toBe('1 Mummy (CR 5)');
  });

  it('puts standing heroes west and the wave east as waveFoes picks it; a downed hero sits out; all down cannot fight', () => {
    const p = party();
    p.members[1].hp = 0;
    const setup = arenaSetup(4, p, 'normal', 11);
    const ids = setup.map((s) => s.def.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(setup.filter((s) => s.def.side === 'haterades').length).toBe(3);
    const foes = setup.filter((s) => s.def.side === 'monsters');
    expect(foes.map((s) => s.def.name)).toEqual(waveFoes(4, 4, 'normal', 11).map((id) => arenaCreature(id).name));
    expect(foes.map((s) => key(s.pos))).toEqual(ARENA_FOE_SQUARES.slice(0, foes.length).map(key));
    expect(arenaSetup(7, party(), 'normal', 11).find((s) => s.def.side === 'monsters')!.def.race).toBe('Mummy');
    for (const m of p.members) m.hp = 0;
    expect(() => arenaSetup(1, p, 'normal')).toThrow(/every hero is down/);
  });

  it('plays a wave to the end on the arena map (seeded, both sides by the computer)', () => {
    const st = game();
    for (const wave of [1, 3, 5]) {
      const b = startArenaWave({ wave, seed: 7 }, st.party, 'normal', 7);
      expect(b.map.name).toBe('Tutorial Arena');
      expect(b.units.filter((u) => u.side === 'monsters').map((u) => u.name)).toEqual(waveFoes(wave, 4, 'normal', 7).map((id) => arenaCreature(id).name));
      expect(autoBattle(b), `wave ${wave}`).not.toBe('draw');
    }
  });
});

describe('tutorial arena: after a wave', () => {
  it('a win gives every hero 100 XP, fallen heroes too, wakes them with 1 HP and moves the run on; the old state is unchanged', () => {
    const st = game();
    const before = st.party.members.map((m) => m.xp);
    const b = startArenaWave(newArenaRun(21), st.party, 'normal', 3);
    const fallen = b.unit(partyUnitDefs(st.party)[0].id);
    finish(b, true);
    fallen.hp = -2;
    fallen.down = true;
    st.campedSinceFight = true;
    const r = arenaAftermath(st, newArenaRun(21), 'haterades', b);
    expect(r.won).toBe(true);
    expect(r.state.party.members.map((m) => m.xp)).toEqual(before.map((x) => x + 100));
    expect(r.state.party.members[0].hp).toBe(1);
    expect(r.run).toEqual({ wave: 2, cleared: 1, xpEach: 100, seed: 21 });
    expect(r.lines[0]).toBe('Each hero gains 100 XP, fallen heroes too.');
    expect(r.state.campedSinceFight).toBeUndefined();
    expect(Number(r.state.story.flags.gold)).toBe(Number(st.story.flags.gold));
    expect(st.party.members.map((m) => m.xp)).toEqual(before);
    const r2 = arenaAftermath(r.state, r.run, 'haterades', startArenaWave(r.run, r.state.party, 'normal', 4));
    expect(r2.run).toEqual({ wave: 3, cleared: 2, xpEach: 200, seed: 21 });
    expect(r2.lines).toContain('This run: 2 waves, 200 XP each.');
  });

  it('a loss gives no XP, keeps the run where it was and says the XP already won is kept', () => {
    const st = game();
    const before = st.party.members.map((m) => m.xp);
    const run = { wave: 3, cleared: 2, xpEach: 200, seed: 9 };
    const b = startArenaWave(run, st.party, 'normal', 5);
    finish(b, false);
    const r = arenaAftermath(st, run, 'monsters', b);
    expect(r.won).toBe(false);
    expect(r.state.party.members.map((m) => m.xp)).toEqual(before);
    expect(r.state.party.members.every((m) => m.hp === 1)).toBe(true);
    expect(r.run).toEqual(run);
    expect(r.lines[0]).toBe('The run ends after 2 waves: 200 XP each, kept.');
  });

  it('a used fire flask leaves the bag, as after any fight', () => {
    const p = party();
    p.bag.alchemistsFire = 2;
    const st = game(p);
    const b = startArenaWave(newArenaRun(), st.party, 'normal', 3);
    const thrower = b.units.find((u) => u.side === 'haterades' && (u.alchemistsFire ?? 0) > 0)!;
    thrower.alchemistsFire = (thrower.alchemistsFire ?? 0) - 1;
    finish(b, true);
    expect(arenaAftermath(st, newArenaRun(), 'haterades', b).state.party.bag.alchemistsFire).toBe(1);
  });
});

describe('tutorial arena: who can go in', () => {
  it('not during the opening, and not with every hero down', () => {
    const st = game();
    expect(arenaBlocked(st)).toBeNull();
    st.prologue = { stage: 'classes', recruits: [] };
    expect(arenaBlocked(st)).toMatch(/picked their classes/);
    delete st.prologue;
    for (const m of st.party.members) m.hp = 0;
    expect(arenaBlocked(st)).toMatch(/Every hero is down/);
  });
});

describe('tutorial arena: merchants', () => {
  it('between them they sell all that Veras sells: the smith the gear, the alchemist the consumables, at list price', () => {
    for (const id of [...ARENA_SMITH.stock, ...ARENA_ALCHEMIST.stock]) expect(ITEMS[id], id).toBeDefined();
    expect(ARENA_SMITH.stock.every((id) => ITEMS[id].kind !== 'consumable')).toBe(true);
    expect(ARENA_ALCHEMIST.stock.every((id) => ITEMS[id].kind === 'consumable')).toBe(true);
    expect([...ARENA_SMITH.stock, ...ARENA_ALCHEMIST.stock].sort()).toEqual([...VERAS_STALL.stock].sort());
    expect(ARENA_SMITH.discountFlag).toBeUndefined();
    expect(ARENA_ALCHEMIST.discountFlag).toBeUndefined();
  });

  it('buying takes the list price from the party gold, even when Veras likes the party', () => {
    const s = new Session(game(), story);
    s.state.story.flags.veras_relation = 1;
    const g = s.gold;
    expect(buy(s, 'longsword', ARENA_SMITH)).toBe(buyPrice(ITEMS.longsword));
    expect(s.gold).toBe(g - 15);
    expect(() => buy(s, 'longsword', ARENA_ALCHEMIST)).toThrow(/does not sell/);
  });
});
