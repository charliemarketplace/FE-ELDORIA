/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import {
  bondAfterWin,
  bondOf,
  campOf,
  campPairs,
  CAMP_RANKS,
  ensureCamp,
  isCampState,
  nextRank,
  pairKey,
  parseCampTalks,
  RANK_AT,
  rankFor,
  seeTalk,
  seenKey,
  supportBonus,
  supportTable,
  talkLines,
  talkProblems,
  type TalkSet,
} from '../src/rpg/camp';
import { partyUnitDefs, premadeParty, startingBag, suggestedParty } from '../src/rpg/character';
import { newGameState } from '../src/rpg/session';
import type { GameState, Party } from '../src/rpg/types';
import type { Story } from '../src/story/types';

const EMPTY_STORY: Story = { flags: {}, choices: [], quests: [], cutscenes: [], maps: [] };
const campFiles = import.meta.glob('../story/camp/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const TALKS = parseCampTalks(campFiles);

const custom = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};
const premade = (): Party => ({ mode: 'haterades', members: premadeParty(), bag: {} });
const game = (party: Party = custom()): GameState => newGameState(EMPTY_STORY, { seed: 7, party });
const ids = (s: GameState): string[] => s.party.members.map((m) => m.id);

describe('bonds', () => {
  it('a pair key is the same either way round', () => {
    expect(pairKey('b', 'a')).toBe(pairKey('a', 'b'));
    expect(pairKey('a', 'b')).not.toBe(pairKey('a', 'c'));
  });

  it('a new game has no bonds, and reading does not add the camp field', () => {
    const s = game();
    expect(campOf(s)).toEqual({ bonds: {}, seen: [] });
    expect('camp' in s).toBe(false);
    const [a, b] = ids(s);
    expect(bondOf(s, a, b)).toBe(0);
  });

  it('the type guard rejects broken camp data, and campOf falls back to empty', () => {
    expect(isCampState({ bonds: {}, seen: [] })).toBe(true);
    expect(isCampState({ bonds: { x: 'two' }, seen: [] })).toBe(false);
    expect(isCampState({ bonds: {}, seen: 'no' })).toBe(false);
    expect(isCampState(null)).toBe(false);
    const s = game();
    (s as unknown as { camp: unknown }).camp = { bonds: 5 }; // broken data from an old or edited save
    expect(campOf(s)).toEqual({ bonds: {}, seen: [] });
    expect(ensureCamp(s)).toEqual({ bonds: {}, seen: [] });
  });

  it('ranks come at the thresholds, in order C, B, A', () => {
    expect(CAMP_RANKS).toEqual(['C', 'B', 'A']);
    expect(RANK_AT.C).toBeLessThan(RANK_AT.B);
    expect(RANK_AT.B).toBeLessThan(RANK_AT.A);
    expect(rankFor(0)).toBeNull();
    expect(rankFor(RANK_AT.C)).toBe('C');
    expect(rankFor(RANK_AT.B - 1)).toBe('C');
    expect(rankFor(RANK_AT.B)).toBe('B');
    expect(rankFor(RANK_AT.A + 10)).toBe('A');
    expect(nextRank(0)).toEqual({ rank: 'C', at: RANK_AT.C });
    expect(nextRank(RANK_AT.B)).toEqual({ rank: 'A', at: RANK_AT.A });
    expect(nextRank(RANK_AT.A)).toBeNull();
  });

  it('a won battle adds 1 to every pair of heroes who took part, fallen or not', () => {
    const s = game();
    const units = partyUnitDefs(s.party).map((d) => d.id);
    const [a, b, c, d] = ids(s);
    const changes = bondAfterWin(s, units.slice(0, 3));
    expect(bondOf(s, a, b)).toBe(1);
    expect(bondOf(s, b, c)).toBe(1);
    expect(bondOf(s, a, c)).toBe(1);
    expect(bondOf(s, a, d)).toBe(0);
    // Each pair that reached a new rank is reported once, with the heroes' short names.
    expect(changes.map((x) => x.rank)).toEqual(['C', 'C', 'C']);
    expect(changes[0].text).toMatch(/Maren and Nim/);
    expect(bondAfterWin(s, units.slice(0, 3))).toEqual([]); // 2 is still rank C
    expect(bondOf(s, a, b)).toBe(2);
  });

  it('unknown unit ids (foes) and a lone duelist give no bonds', () => {
    const s = game();
    const [hero] = partyUnitDefs(s.party).map((d) => d.id);
    expect(bondAfterWin(s, [hero, 'g', 'mummy'])).toEqual([]);
    expect(campOf(s).bonds).toEqual({});
  });

  it('premade heroes are matched by their stat-block unit ids', () => {
    const s = game(premade());
    bondAfterWin(s, ['brannoc', 'gorza']);
    expect(bondOf(s, 'brannoc', 'gorza')).toBe(1);
  });
});

describe('support bonus', () => {
  const bonds = (n: number): Record<string, number> => ({ [pairKey('a', 'b')]: n, [pairKey('a', 'c')]: RANK_AT.C });

  it('is 0 with nobody adjacent or below rank C', () => {
    expect(supportBonus(bonds(5), 'a', [])).toBe(0);
    expect(supportBonus({}, 'a', ['b'])).toBe(0);
    expect(supportBonus(bonds(RANK_AT.C - 1), 'a', ['b'])).toBe(0);
  });

  it('is +1 at rank C and B, +2 at rank A, and the best ally counts (no stacking)', () => {
    expect(supportBonus(bonds(RANK_AT.C), 'a', ['b'])).toBe(1);
    expect(supportBonus(bonds(RANK_AT.B), 'a', ['b'])).toBe(1);
    expect(supportBonus(bonds(RANK_AT.A), 'a', ['b'])).toBe(2);
    expect(supportBonus(bonds(RANK_AT.A), 'a', ['c', 'b'])).toBe(2);
    expect(supportBonus(bonds(RANK_AT.C), 'a', ['b', 'c'])).toBe(1);
    expect(supportBonus(bonds(RANK_AT.A), 'b', ['a'])).toBe(2);
  });

  it('reads bonds from a game state too', () => {
    const s = game();
    const [a, b] = ids(s);
    ensureCamp(s).bonds[pairKey(a, b)] = RANK_AT.A;
    expect(supportBonus(s, a, [b])).toBe(2);
    expect(supportBonus(s, a, [a])).toBe(0);
  });

  it('the battle table is keyed by unit id and lists only allies with a bonus', () => {
    const s = game();
    const [a, b] = ids(s);
    const [ua, ub, uc] = partyUnitDefs(s.party).map((d) => d.id);
    ensureCamp(s).bonds[pairKey(a, b)] = RANK_AT.A;
    const t = supportTable(s.party, s);
    expect(t[ua]).toEqual({ [ub]: 2 });
    expect(t[ub]).toEqual({ [ua]: 2 });
    expect(t[uc]).toBeUndefined();
  });
});

describe('camp talks', () => {
  it('loads at least 6 talks from story/camp', () => {
    const count = TALKS.reduce((n, t) => n + CAMP_RANKS.filter((r) => t.ranks[r].length).length, 0);
    expect(TALKS.length).toBeGreaterThanOrEqual(3);
    expect(count).toBeGreaterThanOrEqual(6);
  });

  it('every talk names real party members, and every rank has text', () => {
    expect(talkProblems(TALKS, { custom: suggestedParty(), haterades: premadeParty() })).toEqual([]);
    for (const t of TALKS) {
      for (const r of CAMP_RANKS) {
        expect(t.ranks[r].length, `${t.id} ${r}`).toBeGreaterThanOrEqual(2);
        for (const l of t.ranks[r]) {
          expect(t.pair, `${t.id} ${r}`).toContain(l.by);
          expect(l.text.trim().length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('both the suggested party and the Haterades have talks', () => {
    expect(campPairs(game(), TALKS).filter((p) => p.set).length).toBeGreaterThanOrEqual(3);
    expect(campPairs(game(premade()), TALKS).filter((p) => p.set).length).toBeGreaterThanOrEqual(3);
  });

  it('talk ids are unique', () => {
    expect(new Set(TALKS.map((t) => t.id)).size).toBe(TALKS.length);
  });

  it('the checker catches a bad speaker, an unknown hero and a missing rank', () => {
    const bad: TalkSet[] = [
      { id: 'x', party: 'custom', pair: ['lead', 'bard'], ranks: { C: [{ by: 'lead', text: 'Hi.' }], B: [], A: [{ by: 'cook', text: 'Hm.' }] } },
    ];
    const p = talkProblems(bad, { custom: suggestedParty(), haterades: premadeParty() });
    expect(p.join('\n')).toMatch(/bard/);
    expect(p.join('\n')).toMatch(/rank B/);
    expect(p.join('\n')).toMatch(/cook/);
  });

  it('the parser refuses a file with a line that has no speaker', () => {
    expect(() => parseCampTalks({ '/camp/x.yaml': 'id: x\nparty: custom\npair: [lead, scout]\nC:\n  - "no speaker"\nB: []\nA: []\n' })).toThrow(/x/);
  });
});

describe('camp list and talks', () => {
  it('lists every pair; a talk is ready at rank C, then gone once seen, and seeing it adds 1 bond', () => {
    const s = game();
    const pairs = campPairs(s, TALKS);
    expect(pairs.length).toBe(6); // 4 heroes
    expect(pairs.every((p) => p.ready === null && p.rank === null)).toBe(true);
    bondAfterWin(s, partyUnitDefs(s.party).map((d) => d.id));
    const ready = campPairs(s, TALKS).filter((p) => p.ready);
    expect(ready.length).toBeGreaterThanOrEqual(3);
    const first = ready[0];
    expect(first.ready).toBe('C');
    seeTalk(s, first.key, 'C');
    expect(campOf(s).seen).toContain(seenKey(first.key, 'C'));
    const after = campPairs(s, TALKS).find((p) => p.key === first.key)!;
    expect(after.bond).toBe(2);
    expect(after.ready).toBeNull();
    // Seeing it twice changes nothing.
    seeTalk(s, first.key, 'C');
    expect(bondOf(s, after.a.id, after.b.id)).toBe(2);
  });

  it('ready pairs come first in the list', () => {
    const s = game();
    const units = partyUnitDefs(s.party).map((d) => d.id);
    bondAfterWin(s, units);
    const pairs = campPairs(s, TALKS);
    const firstNotReady = pairs.findIndex((p) => !p.ready);
    expect(pairs.slice(firstNotReady).every((p) => !p.ready)).toBe(true);
  });

  it('among the rest, pairs with talks come before pairs without', () => {
    const pairs = campPairs(game(premade()), TALKS);
    const firstBare = pairs.findIndex((p) => !p.set);
    expect(firstBare).toBeGreaterThan(0);
    expect(pairs.slice(firstBare).every((p) => !p.set)).toBe(true);
  });

  it('the lowest unseen rank is offered first, then the next', () => {
    const s = game();
    const pair = campPairs(s, TALKS).find((p) => p.set)!;
    ensureCamp(s).bonds[pair.key] = RANK_AT.A;
    expect(campPairs(s, TALKS).find((p) => p.key === pair.key)!.ready).toBe('C');
    seeTalk(s, pair.key, 'C');
    expect(campPairs(s, TALKS).find((p) => p.key === pair.key)!.ready).toBe('B');
    seeTalk(s, pair.key, 'B');
    seeTalk(s, pair.key, 'A');
    const done = campPairs(s, TALKS).find((p) => p.key === pair.key)!;
    expect(done.ready).toBeNull();
    expect(done.progress).toBe(1);
    expect(done.next).toBeNull();
  });

  it('progress runs from 0 to 1 along the whole road to rank A, so rank C is never an empty bar (D-236)', () => {
    const s = game();
    const pair = campPairs(s, TALKS)[0];
    expect(pair.progress).toBe(0);
    ensureCamp(s).bonds[pair.key] = RANK_AT.C;
    const p = campPairs(s, TALKS)[0];
    expect(p.rank).toBe('C');
    expect(p.progress).toBeCloseTo(RANK_AT.C / RANK_AT.A);
    expect(p.progress).toBeGreaterThan(0);
  });

  it('talk lines name the speaker and fill in the other hero', () => {
    const s = game();
    const pair = campPairs(s, TALKS).find((p) => p.set)!;
    const lines = talkLines(pair, 'C');
    expect(lines.length).toBeGreaterThan(1);
    const names = [pair.aName, pair.bName];
    for (const l of lines) {
      expect(names).toContain(l.name);
      expect(l.text).not.toMatch(/[{}]/);
    }
  });

  it('Durgan goes by his short name', () => {
    const s = game(premade());
    const p = campPairs(s, TALKS).find((x) => x.a.id === 'brother' || x.b.id === 'brother')!;
    expect([p.aName, p.bName]).toContain('Durgan');
  });

  it('the camp survives a save round trip as plain JSON', () => {
    const s = game();
    bondAfterWin(s, partyUnitDefs(s.party).map((d) => d.id));
    const back = JSON.parse(JSON.stringify(s)) as GameState;
    expect(campOf(back)).toEqual(campOf(s));
  });
});
