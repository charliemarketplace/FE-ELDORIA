/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import {
  BIG_SAVE_BYTES,
  exportSave,
  formatPlayTime,
  importSave,
  list,
  load,
  localStore,
  memoryStore,
  newest,
  remove,
  save,
  SLOTS,
  upgrade,
} from '../src/rpg/save';
import { newGameState, Session } from '../src/rpg/session';
import type { Character, GameState } from '../src/rpg/types';
import { SAVE_VERSION } from '../src/rpg/types';
import { buildStory } from '../src/story/load';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);

function hero(id: string, name: string, level: number): Character {
  return {
    id, name, race: 'human', cls: 'fighter', level, xp: 0,
    base: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 },
    method: 'pointBuy', ranks: { climb: 4 }, feats: ['powerAttack'], equipment: { weapon: 'longsword', armor: 'chainmail' },
    role: 'lead', look: { color: '#c44', shape: 'circle' }, hp: 12, respecs: 0,
  };
}

function game(seed = 7): GameState {
  return newGameState(story, { seed, party: { mode: 'custom', members: [hero('a', 'Ada', 3), hero('b', 'Bram', 5)], bag: { potionCureLight: 2 } } });
}

const clock = (iso: string) => () => iso;
const T1 = '2026-12-11T10:00:00.000Z';
const T2 = '2026-12-11T11:30:00.000Z';

describe('save and load', () => {
  it('load gives back an equal state that is a separate copy', () => {
    const store = memoryStore();
    const s = game();
    s.log.push('Choice: a → b');
    save(store, 'slot1', s, clock(T1));
    s.party.members[0].name = 'Changed after save';
    s.story.flags.gold = 9999;
    const a = load(store, 'slot1');
    expect(a.party.members[0].name).toBe('Ada');
    expect(a.story.flags.gold).toBe(150);
    a.party.bag.potionCureLight = 0;
    const b = load(store, 'slot1');
    expect(b.party.bag.potionCureLight).toBe(2);
    expect(b).not.toBe(a);
    const fresh = game();
    fresh.log.push('Choice: a → b');
    expect(b).toEqual(fresh);
  });

  it('a played game (NPC memory, wins, story flags, dice counter, gold, a hurt hero, a held battle) comes back exactly', () => {
    const store = memoryStore();
    const session = new Session(game(11), story);
    session.d20();
    session.d20();
    session.battleSeed();
    session.addGold(75, 'test reward');
    session.unlock('npc.theodogre');
    session.update((st) => {
      st.npcs.veras = { met: 3, standing: 2, lastPlace: 'north_road', seen: ['road.hello', 'road.apology.0'] };
      st.npcs.oswin = { met: 1, standing: -1, seen: [] };
      st.victories.market_duel = 1;
      st.victories.gravewatch_ford = 2;
      st.story.flags.ford_cleared = true;
      st.story.flags.duel_result = 'won';
      st.story.quests[story.quests[0].id] = 'done';
      st.party.members[0].hp = 3;
      st.party.members[1].xp = 4321;
      st.world = { map: 'north_road', x: 4, y: 9, facing: 'left' };
      st.tutorial = { status: 'active', step: 4, tipsShown: ['move'] };
      st.playSeconds = 754;
      st.pendingBattle = 'gravewatch_ford';
    });
    const played = session.state;
    expect(played.rolls).toBe(3);
    save(store, 'slot2', played, clock(T1));
    const back = load(store, 'slot2');

    expect(back.npcs).toEqual(played.npcs);
    expect(back.victories).toEqual({ market_duel: 1, gravewatch_ford: 2 });
    expect(back.rolls).toBe(3);
    expect(back.seed).toBe(played.seed);
    expect(back.story.flags).toEqual(played.story.flags);
    expect(back.story.flags.gold).toBe(225);
    expect(back.story.quests).toEqual(played.story.quests);
    expect(back.party.members.map((m) => [m.hp, m.xp])).toEqual([[3, 0], [12, 4321]]);
    expect(back.pendingBattle).toBe('gravewatch_ford');
    expect(back.codex).toEqual(['npc.theodogre']);
    for (const k of Object.keys(played) as Array<keyof GameState>) expect(back[k], k).toEqual(played[k]);
    expect(Object.keys(back).sort()).toEqual(Object.keys(played).sort());

    // The dice carry on from where they were: the loaded game rolls what the saved game would roll next.
    const next = new Session(back, story).d20();
    expect(next).toBe(session.d20());
  });

  it('lists each slot with its place, party, level, gold and play time', () => {
    const store = memoryStore();
    const a = game();
    a.playSeconds = 3725;
    save(store, 'slot1', a, clock(T1));
    const b = game(9);
    b.world.map = 'guild_hall';
    b.story.flags.gold = 42;
    b.party.members.pop();
    save(store, 'slot3', b, clock(T2));
    const rows = list(store);
    expect(rows.map((r) => r.slot)).toEqual([...SLOTS]);
    expect(rows[0]).toEqual({ slot: 'auto', meta: null });
    expect(rows[1].meta).toEqual({
      slot: 'slot1', savedAt: T1, version: SAVE_VERSION, place: 'Eldoria Market', partyNames: ['Ada', 'Bram'], level: 5, gold: 150, playSeconds: 3725,
    });
    expect(rows[2].meta).toBeNull();
    expect(rows[3].meta).toMatchObject({ slot: 'slot3', place: 'Guild Hall', partyNames: ['Ada'], level: 3, gold: 42, savedAt: T2 });
    expect(newest(store)).toBe('slot3');
  });

  it('uses a place-name lookup when one is given', () => {
    const store = memoryStore();
    save(store, 'auto', game(), clock(T1));
    expect(list(store, (id) => (id === 'eldoria_market' ? 'The Market' : id))[0].meta?.place).toBe('The Market');
  });

  it('marks a damaged slot and refuses to load it', () => {
    const store = memoryStore();
    store.set('save:slot2', '{not json');
    const row = list(store).find((r) => r.slot === 'slot2');
    expect(row?.meta).toBeNull();
    expect(row?.error).toMatch(/could not be read/i);
    expect(() => load(store, 'slot2')).toThrow(/could not be read/i);
    expect(newest(store)).toBeNull();
  });

  it('says a slot is empty, and rejects unknown slot names', () => {
    const store = memoryStore();
    expect(() => load(store, 'slot1')).toThrow(/Slot 1 is empty/);
    expect(() => save(store, 'slot9' as never, game(), clock(T1))).toThrow(/no save slot/i);
  });

  it('deletes a slot', () => {
    const store = memoryStore();
    save(store, 'slot2', game(), clock(T1));
    remove(store, 'slot2');
    expect(list(store)[2].meta).toBeNull();
    expect(store.keys()).toEqual([]);
  });

  it('warns when a save is bigger than 1 MB', () => {
    const store = memoryStore();
    const s = game();
    expect(save(store, 'slot1', s, clock(T1)).warning).toBeUndefined();
    s.log.push('x'.repeat(BIG_SAVE_BYTES));
    const r = save(store, 'slot1', s, clock(T1));
    expect(r.bytes).toBeGreaterThan(BIG_SAVE_BYTES);
    expect(r.warning).toMatch(/MB/);
  });
});

describe('export and import', () => {
  it('writes a header and reads the file back', () => {
    const s = game();
    const text = exportSave(s, clock(T2));
    const raw = JSON.parse(text);
    expect(raw).toMatchObject({ game: 'fe-eldoria', version: SAVE_VERSION, savedAt: T2 });
    expect(importSave(text)).toEqual(s);
  });

  it('rejects a bad file and says why: not JSON, another game, no header, newer version, broken shape (names the part)', () => {
    const newer = { ...game(), version: SAVE_VERSION + 1 };
    const noParty = game() as unknown as Record<string, unknown>;
    delete noParty.party;
    const rows: Array<[string, string, RegExp]> = [
      ['not JSON', 'hello', /not a save file/i],
      ['another game', JSON.stringify({ game: 'other-rpg', version: 1, savedAt: T1, state: game() }), /another game/i],
      ['no header', JSON.stringify(game()), /no FE-ELDORIA header/i],
      ['newer version', JSON.stringify({ game: 'fe-eldoria', version: SAVE_VERSION + 1, savedAt: T1, state: newer }), /newer version/i],
      ['broken shape', JSON.stringify({ game: 'fe-eldoria', version: SAVE_VERSION, savedAt: T1, state: noParty }), /damaged.*party/i],
    ];
    for (const [name, text, err] of rows) expect(() => importSave(text), name).toThrow(err);
  });

  it('fills missing settings with the defaults', () => {
    const s = game() as unknown as { settings: Record<string, unknown> };
    delete s.settings.tips;
    const text = JSON.stringify({ game: 'fe-eldoria', version: SAVE_VERSION, savedAt: T1, state: s });
    expect(importSave(text).settings.tips).toBe(true);
  });
});

describe('upgrade', () => {
  it('turns a version 0 save (no victories) into version 1', () => {
    const v0 = game() as unknown as Record<string, unknown>;
    delete v0.victories;
    v0.version = 0;
    const up = upgrade(v0);
    expect(up.version).toBe(1);
    expect(up.victories).toEqual({});
    const text = JSON.stringify({ game: 'fe-eldoria', version: 0, savedAt: T1, state: v0 });
    expect(importSave(text).victories).toEqual({});
  });

  it('treats a save with no version as version 0', () => {
    const v0 = game() as unknown as Record<string, unknown>;
    delete v0.victories;
    delete v0.version;
    expect(upgrade(v0).version).toBe(SAVE_VERSION);
  });

  it('refuses to downgrade a newer save', () => {
    expect(() => upgrade({ ...game(), version: 99 })).toThrow(/newer version/i);
  });
});

describe('stores', () => {
  it('local store prefixes keys and hides the prefix', () => {
    const backing = fakeStorage();
    backing.setItem('other-site', 'x');
    const s = localStore(backing);
    s.set('save:slot1', 'v');
    expect(backing.getItem('fe-eldoria:save:slot1')).toBe('v');
    expect(s.keys()).toEqual(['save:slot1']);
    expect(s.note).toBeUndefined();
  });

  it('local store gives a clear message when the browser is full', () => {
    const backing = fakeStorage();
    backing.setItem = () => {
      throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
    };
    expect(() => localStore(backing).set('save:slot1', 'v')).toThrow(/no room left/i);
  });

  it('falls back to memory with a note when storage is blocked', () => {
    const s = localStore(null);
    s.set('k', 'v');
    expect(s.get('k')).toBe('v');
    expect(s.note).toMatch(/Export/);
  });
});

describe('formatPlayTime', () => {
  it('shows hours and minutes', () => {
    expect(formatPlayTime(0)).toBe('0:00');
    expect(formatPlayTime(59)).toBe('0:00');
    expect(formatPlayTime(3725)).toBe('1:02');
    expect(formatPlayTime(36000 + 600)).toBe('10:10');
  });
});

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}

describe('repair and checks on hand-edited saves', () => {
  const raw = (fn: (s: Record<string, any>) => void): unknown => {
    const s = JSON.parse(JSON.stringify(game())) as Record<string, any>;
    fn(s);
    return s;
  };
  it('fills missing story lists and tutorial fields', () => {
    const s = upgrade(raw((x) => {
      delete x.story.cutscenes;
      delete x.story.battles;
      delete x.tutorial.tipsShown;
    }));
    expect(s.story.cutscenes).toEqual([]);
    expect(s.story.battles).toEqual([]);
    expect(s.tutorial.tipsShown).toEqual([]);
  });
  it('spell picker prefs (D-286): a save without them loads; bad ones are cleaned or dropped', () => {
    const plain = upgrade(raw(() => {}));
    expect(plain.party.members[0]).not.toHaveProperty('spellPicker');
    const s = upgrade(raw((x) => {
      x.party.members[0].spellPicker = { stars: ['fireball', 'notASpell'], sort: 'level', schools: ['evo', 'x'] };
      x.party.members[1].spellPicker = 'junk';
    }));
    expect(s.party.members[0].spellPicker).toEqual({ stars: ['fireball'], sort: 'level', schools: ['evo'] });
    expect(s.party.members[1]).not.toHaveProperty('spellPicker');
  });
  it('loads an older save that holds camp bonds and talks, and drops them (D-350)', () => {
    const s = upgrade(raw((x) => {
      x.camp = { bonds: { 'a+b': 3 }, seen: ['a+b@C'] };
    }));
    expect(s).not.toHaveProperty('camp');
    expect(s.party.members.length).toBeGreaterThan(0);
  });
  it('replaces a hero colour that is not plain hex and drops unknown bag items', () => {
    const s = upgrade(raw((x) => {
      x.party.members[0].look.color = 'red;background:url(https://example.invalid/x)';
      x.party.bag.notAThing = 3;
    }));
    expect(s.party.members[0].look.color).toBe('#888888');
    expect(s.party.bag).not.toHaveProperty('notAThing');
  });
  it('names a hero with an unknown race or no hit points', () => {
    expect(() => upgrade(raw((x) => (x.party.members[0].race = 'dragon')))).toThrow(/Ada has an unknown race/);
    expect(() => upgrade(raw((x) => delete x.party.members[1].hp))).toThrow(/Bram has bad hit points/);
    expect(() => upgrade(raw((x) => (x.party.members = [])))).toThrow(/no heroes/);
  });
});
