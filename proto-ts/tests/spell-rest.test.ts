/// <reference types="vite/client" />
// HR-REST: spell uses spent in a fight stay spent until the party rests at a campfire, with a rest coin or at the inn.
import { describe, expect, it } from 'vitest';
import { battleAftermath } from '../src/rpg/aftermath';
import { battleSetup, holdBattle, startFieldBattle } from '../src/rpg/battles';
import { applyBattleResult, partyUnitDefs, spellsLeft, startingBag, suggestedParty } from '../src/rpg/character';
import { trainingParty } from '../src/rpg/prologue';
import { campRest, coinRest, innRest, partyHurt, partyNeedsRest, partySpells, REST_HINT, spellCountText } from '../src/rpg/rest';
import { load, memoryStore, repair, save } from '../src/rpg/save';
import { newGameState } from '../src/rpg/session';
import { arenaAftermath, newArenaRun, startArenaWave } from '../src/rpg/tutorialArena';
import type { GameState, Party } from '../src/rpg/types';
import type { Battle } from '../src/rules/battle';
import type { SpellId, Unit } from '../src/rules/units';
import { fillDefaults } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import { buildWorld, ensureWorldFlags, withWorldFlags } from '../src/world/load';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);
const CLOCK = () => '2026-12-15T10:00:00.000Z';

function game(party?: Party): GameState {
  const members = suggestedParty();
  const st = newGameState(story, { seed: 7, party: party ?? { mode: 'custom', members, bag: startingBag(members) } });
  ensureWorldFlags(st.story, world);
  fillDefaults(story, st.story);
  return st;
}

const SORREL = 'hero-sorrel-vane';
/** Uses left of one spell on a unit: its own (cast or premade scroll) entries, or the bag scrolls. */
const usesOf = (u: Pick<Unit, 'spells'>, id: SpellId, scroll = false): number =>
  (u.spells ?? []).filter((s) => s.id === id && !!s.scroll === scroll).reduce((n, s) => n + s.uses, 0);
const heroUnit = (b: Battle, id: string): Unit => b.units.find((u) => u.id === id)!;

/** End a ford battle as a win: every foe down. */
function win(b: Battle): void {
  for (const u of b.units) if (u.side === 'monsters') { u.hp = -1; u.down = true; }
}

/** One ford battle where Sorrel casts `cast` Magic Missiles (as Battle.cast does: one use each). */
function fordFight(st: GameState, cast: number, seed = 1): { state: GameState; lines: string[]; startUses: number } {
  holdBattle(st, 'gravewatch_ford');
  const b = startFieldBattle('gravewatch_ford', st.party, 'normal', seed);
  const sorrel = heroUnit(b, SORREL);
  const startUses = usesOf(sorrel, 'magicMissile');
  sorrel.spells!.find((s) => s.id === 'magicMissile')!.uses -= cast;
  win(b);
  const r = battleAftermath(st, story, world, 'gravewatch_ford', b.outcome(), b);
  return { state: r.state, lines: r.lines, startUses };
}

const fullMissiles = (): number => spellsLeft(suggestedParty()[2]).find((s) => s.id === 'magicMissile')!.max;

describe('spells between rests (HR-REST)', () => {
  it('given Sorrel spent a Magic Missile in battle 1, then battle 2 starts with one fewer, and so on until a rest', () => {
    const max = fullMissiles();
    expect(max).toBeGreaterThanOrEqual(2);
    const one = fordFight(game(), 1);
    expect(one.startUses).toBe(max);
    const sorrel = one.state.party.members.find((m) => m.name === 'Sorrel Vane')!;
    expect(sorrel.spentSpells).toEqual({ magicMissile: 1 });
    const two = fordFight(one.state, 1, 2);
    expect(two.startUses).toBe(max - 1);
    expect(two.state.party.members.find((m) => m.name === 'Sorrel Vane')!.spentSpells).toEqual({ magicMissile: 2 });
    expect(fordFight(two.state, 0, 3).startUses).toBe(max - 2);
  });

  it('given every use spent, then the spell stays in the list with 0 uses, and nothing goes below 0', () => {
    const st = game();
    const sorrel = st.party.members.find((m) => m.name === 'Sorrel Vane')!;
    sorrel.spentSpells = { magicMissile: 99 };
    const def = partyUnitDefs(st.party).find((d) => d.id === SORREL)!;
    expect(usesOf(def, 'magicMissile')).toBe(0);
    expect(def.spells!.some((s) => s.id === 'magicMissile')).toBe(true);
    expect(spellsLeft(sorrel).find((s) => s.id === 'magicMissile')!.left).toBe(0);
  });

  it.each([
    ['a campfire rest that makes its Heal check', (st: GameState) => campRest(st, () => 20)],
    ['a campfire rest that misses its Heal check', (st: GameState) => campRest(st, () => 1)],
    ['a rest coin', (st: GameState) => { st.story.flags.rest_coins = 1; return coinRest(st); }],
    ['a night at the Lantern Inn', (st: GameState) => { st.story.flags.gold = 500; return innRest(st); }],
  ])('given spent spells, then %s brings every use back', (_what, rest) => {
    const { state } = fordFight(game(), 2);
    expect(partyNeedsRest(state.party)).toBe(true);
    const r = rest(state);
    expect(r.lines.join(' ')).toContain('Spells are prepared again');
    expect(state.party.members.every((m) => !m.spentSpells)).toBe(true);
    expect(partyNeedsRest(state.party)).toBe(partyHurt(state.party));
    expect(fordFight(state, 0, 3).startUses).toBe(fullMissiles());
  });

  it("given Ilsabet read her own Melf's Acid Arrow scroll, then it stays read until a rest, and the bag's scroll is used up for good", () => {
    const st = game({ ...trainingParty(), bag: { scrollAcidArrow: 1 } });
    holdBattle(st, 'gravewatch_ford');
    const b = startFieldBattle('gravewatch_ford', st.party, 'normal', 1);
    const ilsabet = heroUnit(b, 'ilsabet');
    expect(usesOf(ilsabet, 'acidArrow', true)).toBe(2);
    // Battle.spell takes the first entry with a use left: her own scroll, then the bag's.
    ilsabet.spells!.filter((s) => s.id === 'acidArrow').forEach((s) => { s.uses = 0; });
    win(b);
    const r = battleAftermath(st, story, world, 'gravewatch_ford', b.outcome(), b);
    const hero = r.state.party.members.find((m) => m.premadeId === 'ilsabet')!;
    expect(hero.spentSpells).toEqual({ 'scroll:acidArrow': 1 });
    expect(r.state.party.bag.scrollAcidArrow ?? 0).toBe(0);
    const next = partyUnitDefs(r.state.party).find((d) => d.id === 'ilsabet')!;
    expect(usesOf(next, 'acidArrow', true)).toBe(0);
    campRest(r.state, () => 20);
    expect(usesOf(partyUnitDefs(r.state.party).find((d) => d.id === 'ilsabet')!, 'acidArrow', true)).toBe(1);
    expect(r.state.party.bag.scrollAcidArrow ?? 0).toBe(0);
  });

  it('given Ilsabet read only her own scroll, then the bag keeps its scroll', () => {
    const party: Party = { ...trainingParty(), bag: { scrollAcidArrow: 1 } };
    const defs = partyUnitDefs(party);
    const units = defs.map((d) => ({ id: d.id, hp: d.hp, down: false, alchemistsFire: d.alchemistsFire, spells: d.spells?.map((s) => ({ ...s })) }));
    units.find((u) => u.id === 'ilsabet')!.spells!.find((s) => s.id === 'acidArrow')!.uses = 0;
    applyBattleResult(party, units);
    expect(party.bag.scrollAcidArrow).toBe(1);
    expect(party.members.find((m) => m.premadeId === 'ilsabet')!.spentSpells).toEqual({ 'scroll:acidArrow': 1 });
  });

  it('given only spells spent, then a rest is still worth taking and the result window says how to rest, once', () => {
    const { state, lines } = fordFight(game(), 1);
    expect(partyHurt(state.party)).toBe(false);
    expect(partyNeedsRest(state.party)).toBe(true);
    expect(lines).toContain(REST_HINT);
  });

  it('the rest window lists each caster with the uses left', () => {
    const { state } = fordFight(game(), 1);
    const rows = partySpells(state.party);
    // The suggested party's casters: Sorrel (wizard) and, since clerics cast in battle (D-295), Hild (cleric).
    expect(rows.map((r) => r.name)).toEqual(['Sorrel Vane', 'Hild Stonebrow']);
    const max = fullMissiles();
    expect(spellCountText(rows[0].spells)).toContain(`Magic Missile ${max - 1} of ${max}`);
    expect(rows[1].spells.every((s) => s.left === s.max)).toBe(true);
  });
});

describe('practice fights keep the real spell uses', () => {
  it('given spent spells, then a Tutorial Arena wave starts full and leaves the spent uses as they were', () => {
    const st = game();
    const sorrel = st.party.members.find((m) => m.name === 'Sorrel Vane')!;
    sorrel.spentSpells = { magicMissile: 2 };
    st.party.bag.scrollGrease = 1;
    const b = startArenaWave(newArenaRun(21), st.party, 'normal', 3);
    const u = heroUnit(b, SORREL);
    expect(usesOf(u, 'magicMissile')).toBe(fullMissiles());
    u.spells!.find((s) => s.id === 'magicMissile')!.uses = 0;
    u.spells!.filter((s) => s.id === 'grease' && s.scroll).forEach((s) => { s.uses = 0; });
    const r = arenaAftermath(st, newArenaRun(21), 'haterades', b);
    expect(r.state.party.members.find((m) => m.name === 'Sorrel Vane')!.spentSpells).toEqual({ magicMissile: 2 });
    // A bag scroll read in the arena is used up, as after any fight.
    expect(r.state.party.bag.scrollGrease ?? 0).toBe(0);
  });

  it('the new-game training fight is practice: full spells, nothing counted', () => {
    const party = trainingParty();
    party.members.find((m) => m.premadeId === 'ilsabet')!.spentSpells = { magicMissile: 6 };
    const ilsabet = battleSetup('training', party, 'normal').find((s) => s.def.id === 'ilsabet')!.def;
    expect(usesOf(ilsabet, 'magicMissile')).toBe(6);
    expect(usesOf(battleSetup('gravewatch_ford', party, 'normal').find((s) => s.def.id === 'ilsabet')!.def, 'magicMissile')).toBe(0);
  });
});

describe('saves keep spent spell uses', () => {
  it('given spent spells, then a save and load keeps them', () => {
    const { state } = fordFight(game(), 2);
    const store = memoryStore();
    save(store, 'slot1', state, CLOCK);
    const back = load(store, 'slot1');
    expect(back.party.members.find((m) => m.name === 'Sorrel Vane')!.spentSpells).toEqual({ magicMissile: 2 });
    expect(back).toEqual(state);
  });

  it('given an old save with no record, then every caster loads with full spells', () => {
    const { state } = fordFight(game(), 2);
    for (const m of state.party.members) delete m.spentSpells;
    const store = memoryStore();
    store.set('save:slot1', JSON.stringify({ game: 'fe-eldoria', version: state.version, savedAt: CLOCK(), state }));
    const back = load(store, 'slot1');
    expect(back.party.members.every((m) => !('spentSpells' in m))).toBe(true);
    expect(usesOf(partyUnitDefs(back.party).find((d) => d.id === SORREL)!, 'magicMissile')).toBe(fullMissiles());
    expect(partyNeedsRest(back.party)).toBe(false);
  });

  it('given a hand-edited record, then repair keeps whole counts for known spells and drops the rest', () => {
    const raw = {
      story: {},
      party: {
        bag: {},
        members: [
          { look: { color: '#123456', shape: 'circle' }, spentSpells: { magicMissile: 2, 'scroll:acidArrow': 1, fireball: 3, grease: -1, web: 1, lightningBolt: 1.5, toString: 1 } },
          { look: { color: '#123456', shape: 'circle' }, spentSpells: 'lots' },
          { look: { color: '#123456', shape: 'circle' }, spentSpells: { grease: 0 } },
        ],
      },
    } as Record<string, unknown>;
    repair(raw);
    const members = (raw.party as { members: Array<Record<string, unknown>> }).members;
    expect(members[0].spentSpells).toEqual({ magicMissile: 2, 'scroll:acidArrow': 1, fireball: 3 });
    expect('spentSpells' in members[1]).toBe(false);
    expect('spentSpells' in members[2]).toBe(false);
  });
});
