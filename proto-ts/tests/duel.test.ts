/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { FORGE_CART, MARKET_SQUARE, marketSquare, theodogre, ARENAS } from '../src/data/arenas';
import { DUEL_ROUNDS, DuelBattle, duelLead, duelResultLines, duelSetup, duelTerms, judgeDuel } from '../src/rpg/arenas';
import { battleResultLines, battleSetup, FIELD_BATTLES, startFieldBattle, storyEventsFor } from '../src/rpg/battles';
import { premadeParty, startingBag, suggestedParty } from '../src/rpg/character';
import type { Party, Settings } from '../src/rpg/types';
import { autoBattle } from '../src/rules/ai';
import { fromKey, GridMap, key, neighbors, Pos } from '../src/rules/grid';
import { TERRAIN } from '../src/rules/terrain';
import { choose, fire, newState } from '../src/story/engine';
import { buildStory } from '../src/story/load';

const custom = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};
const premade = (): Party => ({ mode: 'haterades', members: premadeParty(), bag: {} });
const DIFFS: Settings['difficulty'][] = ['story', 'normal', 'hard'];

/** A short stable hash of the whole battle log. */
const logHash = (b: { log: Array<{ round: number; text: string }> }): number => {
  let h = 2166136261;
  for (const c of b.log.map((l) => `${l.round}|${l.text}`).join('\n')) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
};

const wins = (party: () => Party, d: Settings['difficulty'], seeds = 50): number => {
  let n = 0;
  for (let s = 1; s <= seeds; s++) if (autoBattle(startFieldBattle('market_duel', party(), d, s)) === 'haterades') n++;
  return n;
};

describe('market square arena', () => {
  it('is about 10 x 8, every square known, every open square reachable', () => {
    for (const map of [...ARENAS, marketSquare({ forgeCart: false })]) {
      expect([map.width, map.height]).toEqual([10, 8]);
      for (const p of map.squares()) expect(TERRAIN[map.terrainId(p)], key(p)).toBeDefined();
      const open = [...map.squares()].filter((p) => map.passable(p));
      const seen = new Set([key(open[0])]);
      const stack: Pos[] = [open[0]];
      while (stack.length) {
        const p = stack.pop()!;
        for (const n of neighbors(p)) if (map.passable(n) && !seen.has(key(n))) {
          seen.add(key(n));
          stack.push(n);
        }
      }
      for (const p of open) expect(seen.has(key(p)), key(p)).toBe(true);
    }
  });

  it('has stalls for cover, a fountain and cobbles', () => {
    const ids = new Set([...MARKET_SQUARE.squares()].map((p) => MARKET_SQUARE.terrainId(p)));
    for (const id of ['road', 'woodwall', 'water'] as const) expect(ids.has(id), id).toBe(true);
  });

  it('loses the forge cart when the party brought the evidence', () => {
    expect(MARKET_SQUARE.passable(FORGE_CART)).toBe(false);
    expect(marketSquare({ forgeCart: false }).passable(FORGE_CART)).toBe(true);
    expect(startFieldBattle('market_duel', custom(), 'normal', 1, { mapActions: ['remove_forge_cart'] }).map.passable(FORGE_CART)).toBe(true);
    expect(startFieldBattle('market_duel', custom(), 'normal', 1).map.passable(FORGE_CART)).toBe(false);
  });
});

describe('market duel setup', () => {
  it('is a field battle tied to the story map market_duel', () => {
    const d = FIELD_BATTLES.market_duel;
    expect(d).toMatchObject({ id: 'market_duel', storyMap: 'market_duel', gold: 0 });
    expect(d.title.length).toBeGreaterThan(0);
    expect(d.xpEach).toBeGreaterThan(0);
  });

  for (const [name, party] of [['custom', custom], ['premade', premade]] as const) {
    it(`puts the ${name} lead and Theodogre on their own open squares`, () => {
      for (const d of DIFFS) {
        for (const mapActions of [[], ['remove_forge_cart'], ['lethal_duel']]) {
          const b = startFieldBattle('market_duel', party(), d, 3, { mapActions });
          expect(b).toBeInstanceOf(DuelBattle);
          const keys = b.units.map((u) => key(u.pos));
          expect(new Set(keys).size).toBe(2);
          for (const u of b.units) expect(b.map.passable(u.pos), `${u.id} at ${key(u.pos)}`).toBe(true);
          expect(b.units.filter((u) => u.side === 'haterades').map((u) => u.id)).toEqual([party().members[0].id]);
          expect(b.units.filter((u) => u.side === 'monsters').map((u) => u.id)).toEqual(['theodogre']);
        }
      }
    });
  }

  it('Theodogre is a level-3 human fighter with a greataxe, weaker on Story and stronger on Hard', () => {
    const n = theodogre('normal');
    expect(n.label).toMatch(/Human Fighter 3/);
    expect(n.attacks[0].name).toMatch(/Greataxe/);
    const s = theodogre('story');
    const h = theodogre('hard');
    expect(s.hp).toBeLessThan(n.hp);
    expect(h.hp).toBeGreaterThan(n.hp);
    expect(s.attacks[0].bonus).toBeLessThanOrEqual(n.attacks[0].bonus);
    expect(h.attacks[0].bonus).toBeGreaterThanOrEqual(n.attacks[0].bonus);
  });

  it('picks the lead, else the first standing hero, and keeps the hero hurt', () => {
    const p = custom();
    expect(duelLead(p)).toBe(0);
    p.members[0].hp = 0;
    expect(duelLead(p)).toBe(1);
    const q = custom();
    q.members.forEach((m) => (m.role = undefined));
    q.members[0].hp = 0;
    expect(duelLead(q)).toBe(1);
    const r = custom();
    r.members[0].hp = 7;
    const u = startFieldBattle('market_duel', r, 'normal', 1).unit(r.members[0].id);
    expect(u.hp).toBe(7);
    expect(u.maxHp).toBeGreaterThan(7);
    for (const m of r.members) m.hp = 0;
    expect(() => duelSetup(r, 'normal')).toThrow(/rest/);
    expect(() => battleSetup('market_duel', r, 'normal')).toThrow(/rest/);
  });

  it('reads the duel terms from the story map actions', () => {
    expect(duelTerms([])).toEqual({ lethal: false, forgeCart: true });
    expect(duelTerms(['lethal_duel', 'remove_forge_cart'])).toEqual({ lethal: true, forgeCart: false });
    expect((startFieldBattle('market_duel', custom(), 'normal', 1, { mapActions: ['lethal_duel'] }) as DuelBattle).terms.lethal).toBe(true);
  });
});

describe('market duel play', () => {
  it('is deterministic: same seed, same log', () => {
    const a = startFieldBattle('market_duel', custom(), 'normal', 42);
    const b = startFieldBattle('market_duel', custom(), 'normal', 42);
    autoBattle(a);
    autoBattle(b);
    expect(logHash(a)).toBe(logHash(b));
    const hashes = new Set([1, 2, 3, 4, 5].map((s) => {
      const c = startFieldBattle('market_duel', custom(), 'normal', s);
      autoBattle(c);
      return logHash(c);
    }));
    expect(hashes.size).toBeGreaterThan(1);
  });

  it('ends by yield or by Saldana after round 6, never as a draw, and nobody dies', () => {
    for (let s = 1; s <= 20; s++) {
      const b = startFieldBattle('market_duel', premade(), 'normal', s) as DuelBattle;
      const out = autoBattle(b);
      expect(out === 'haterades' || out === 'monsters').toBe(true);
      expect(b.round).toBeLessThanOrEqual(DUEL_ROUNDS + 1);
      if (b.judged) expect(b.units.every((u) => !u.down)).toBe(true);
      else expect(b.units.filter((u) => u.down).length).toBe(1);
    }
  });

  it('Saldana judges by the share of hit points left, ties to Theodogre', () => {
    const u = (side: 'haterades' | 'monsters', hp: number, maxHp: number) => ({ side, hp, maxHp, down: false });
    expect(judgeDuel([u('haterades', 10, 20), u('monsters', 5, 30)])).toBe('haterades');
    expect(judgeDuel([u('haterades', 5, 30), u('monsters', 10, 20)])).toBe('monsters');
    expect(judgeDuel([u('haterades', 10, 20), u('monsters', 15, 30)])).toBe('monsters');
  });

  it('undo keeps the duel rules', () => {
    const b = startFieldBattle('market_duel', custom(), 'normal', 5) as DuelBattle;
    const [to] = [...b.moveOptions(b.current()).entries()].filter(([, r]) => r.cost > 0).map(([k]) => fromKey(k));
    b.exec({ t: 'move', to });
    expect(b.canUndo()).toBe(true);
    const c = b.undo();
    expect(c).toBeInstanceOf(DuelBattle);
    expect((c as DuelBattle).terms).toEqual(b.terms);
    expect(c.history.length).toBe(b.history.length - 1);
  });

  it('result lines name the winner and how it ended', () => {
    const b = startFieldBattle('market_duel', custom(), 'normal', 9) as DuelBattle;
    const won = autoBattle(b) === 'haterades';
    const lines = duelResultLines(b, won);
    expect(lines.join(' ')).toMatch(/Theodogre/);
    expect(battleResultLines('market_duel', b, won).slice(0, lines.length)).toEqual(lines);
  });

  for (const [name, party] of [['Maren Holt (suggested lead)', custom], ['Brannoc Hale (premade first fighter)', premade]] as const) {
    it(`${name} wins 55-80% on Normal, more on Story, fewer on Hard (50 seeds)`, () => {
      const normal = wins(party, 'normal');
      expect(normal).toBeGreaterThanOrEqual(28);
      expect(normal).toBeLessThanOrEqual(40);
      expect(wins(party, 'story')).toBeGreaterThan(normal);
      expect(wins(party, 'hard')).toBeLessThan(normal);
    });
  }
});

describe('market duel and the story', () => {
  it('tells the lead which story events to fire', () => {
    expect(storyEventsFor('market_duel', true)).toEqual([{ map: 'market_duel', on: 'battle_won' }]);
    expect(storyEventsFor('market_duel', false)).toEqual([{ map: 'market_duel', on: 'battle_lost' }]);
    expect(storyEventsFor('market_duel', 'start')).toEqual([{ map: 'market_duel', on: 'battle_start' }]);
    expect(storyEventsFor('gravewatch_ford', true)).toEqual([]);
  });

  it('a won duel sets duel_result and Saldana stops offering the terms', () => {
    const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const story = buildStory(files);
    const st = newState(story);
    st.flags.theodogre_case = 'witnessed';
    st.flags.gold = 150;
    choose(story, st, 'duel_terms', 'match_wager', () => 10);
    expect(st.battles).toEqual(['market_duel']);
    for (const e of storyEventsFor('market_duel', 'start')) fire(story, st, e.map, e.on, () => 10);
    const b = startFieldBattle('market_duel', custom(), 'normal', 1, { mapActions: st.mapActions });
    expect(b.map.passable(FORGE_CART)).toBe(false);
    for (const e of storyEventsFor('market_duel', true)) fire(story, st, e.map, e.on, () => 10);
    expect(st.flags.duel_result).toBe('won');
    expect(st.flags.gold).toBe(250);
    expect(() => choose(story, st, 'duel_terms', 'match_wager', () => 10)).toThrow(/not offered/);
  });
});

describe('Gravewatch Ford is unchanged', () => {
  it('still builds a plain battle on the ford map with no story map', () => {
    const b = startFieldBattle('gravewatch_ford', custom(), 'normal', 1);
    expect(b).not.toBeInstanceOf(DuelBattle);
    expect(b.map.name).toBe('Gravewatch Ford');
    expect(FIELD_BATTLES.gravewatch_ford.storyMap).toBeUndefined();
    expect(b.map).toBeInstanceOf(GridMap);
  });
});
