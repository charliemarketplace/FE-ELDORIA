import { describe, expect, it } from 'vitest';
import { battleAftermath } from '../src/rpg/aftermath';
import { FIELD_BATTLES, holdBattle, mapFor, startFieldBattle } from '../src/rpg/battles';
import { startingBag, suggestedParty } from '../src/rpg/character';
import { BATTLE_LOOT, lootFor, lootLine, lootText } from '../src/rpg/loot';
import { newGameState } from '../src/rpg/session';
import type { GameState, Party } from '../src/rpg/types';
import { autoBattle } from '../src/rules/ai';
import { Battle, type LootSpot } from '../src/rules/battle';
import { GridMap, key } from '../src/rules/grid';
import { fillDefaults } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import { buildWorld, ensureWorldFlags, withWorldFlags } from '../src/world/load';
import { at, brannoc, ghoul } from './helpers';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);
const party = (): Party => {
  const members = suggestedParty();
  return { mode: 'custom', members, bag: startingBag(members) };
};
function game(): GameState {
  const st = newGameState(story, { seed: 99, party: party() });
  ensureWorldFlags(st.story, world);
  fillDefaults(story, st.story);
  holdBattle(st, 'gravewatch_ford');
  return st;
}

const OPEN = ['........', '........', '........', '........'];
const chest = (id: string, x: number, y: number, gold = 10): LootSpot => ({ id, pos: at(x, y), gold, items: { potionCureLight: 1 }, text: `${gold} gp` });
const small = (loot: LootSpot[]): Battle => new Battle(new GridMap('open', OPEN), [{ def: brannoc, pos: at(0, 0) }, { def: ghoul, pos: at(1, 0) }], 1, loot);
const downAll = (b: Battle): void => {
  for (const u of b.units) if (u.side === 'monsters') Object.assign(u, { hp: -1, down: true });
};

describe('the free sweep (D-348)', () => {
  it('starts only when the last foe falls with a chest still closed; the fight is not won until the chests are open or the party leaves', () => {
    const none = small([]);
    downAll(none);
    expect(none.outcome()).toBe('haterades');
    const b = small([chest('a', 5, 2), chest('b', 7, 3)]);
    expect(b.sweeping()).toBe(false);
    downAll(b);
    expect(b.sweeping()).toBe(true);
    expect(b.outcome()).toBeNull();
    b.exec({ t: 'leave' });
    expect(b.outcome()).toBe('haterades');
    expect(b.lootTaken().gold).toBe(0);
  });

  it('a chest opens from its square or the next one, as a move action; opening the last one wins', () => {
    const b = small([chest('a', 1, 1, 30)]);
    while (b.current().id !== 'brannoc') b.exec({ t: 'end' });
    expect(b.canOpen(b.unit('brannoc'), at(3, 3))).toBe(false);
    downAll(b);
    expect(b.canOpen(b.unit('brannoc'), at(1, 1))).toBe(true);
    b.exec({ t: 'open', at: at(1, 1) });
    expect(b.budget.move).toBe(false);
    expect(b.outcome()).toBe('haterades');
    expect(b.lootTaken()).toEqual({ gold: 30, items: { potionCureLight: 1 }, text: ['30 gp'] });
    expect(b.log.some((l) => /opens the chest: 30 gp/.test(l.text))).toBe(true);
  });

  it('a chest can be opened during the fight too, and leaving is only for the sweep', () => {
    const b = small([chest('a', 0, 1), chest('b', 7, 3)]);
    while (b.current().id !== 'brannoc') b.exec({ t: 'end' });
    b.exec({ t: 'open', at: at(0, 1) });
    expect(b.opened.has('a')).toBe(true);
    expect(() => b.exec({ t: 'leave' })).toThrow(/after the fight/);
  });

  it('undo keeps the chests', () => {
    const b = small([chest('a', 0, 1)]);
    while (b.current().id !== 'brannoc') b.exec({ t: 'end' });
    b.exec({ t: 'open', at: at(0, 1) });
    const back = b.undo();
    expect(back.loot.length).toBe(1);
    expect(back.opened.size).toBe(0);
  });

  it('on the AI the heroes open every chest in the sweep', () => {
    const b = small([chest('a', 6, 0), chest('b', 0, 3), chest('c', 7, 3)]);
    expect(autoBattle(b, 40)).toBe('haterades');
    expect(b.opened.size).toBe(3);
  });
});

describe('chests on the battle maps (D-348)', () => {
  it('every chest stands on an open square of its map that a hero can walk to, two to a battle', () => {
    for (const [id, chests] of Object.entries(BATTLE_LOOT)) {
      expect(FIELD_BATTLES[id], id).toBeDefined();
      expect(chests.length, id).toBe(2);
      const map = mapFor(id);
      for (const c of chests) expect(map.passable(c.pos), `${id} ${key(c.pos)}`).toBe(true);
    }
  });

  it('each field battle with chests takes them in, and a win on the AI opens them all', () => {
    let wins = 0;
    for (const id of Object.keys(BATTLE_LOOT)) {
      for (let seed = 1; seed <= 3; seed++) {
        const b = startFieldBattle(id, party(), 'normal', seed);
        expect(b.loot.length, id).toBe(2);
        const out = autoBattle(b, 60);
        expect(out, `${id} seed ${seed}`).not.toBe('draw');
        if (out === 'haterades') {
          wins += 1;
          // Chests only: loot bags on bodies (D-354) are counted in tests/loot-bags.test.ts.
          expect([...b.opened].filter((o) => !o.startsWith('body-')).length, `${id} seed ${seed}`).toBe(2);
        }
      }
    }
    expect(wins).toBeGreaterThanOrEqual(3);
  });

  it('names the contents for the log and the result window', () => {
    expect(lootText(120, { potionCureLight: 1 })).toBe('120 gp and Potion of Cure Light Wounds');
    expect(lootText(80, { alchemistsFire: 2 })).toBe("80 gp and 2 x Alchemist's Fire");
    expect(lootFor('gravewatch_ford')[0]).toMatchObject({ id: 'gravewatch_ford-chest1', gold: 120 });
    expect(lootLine({ gold: 0, items: {}, text: [] }, 2)).toBe('2 chests or loot bags were left behind.');
    expect(lootLine({ gold: 120, items: { potionCureLight: 1 }, text: ['x'] }, 2)).toBe('From the loot: 120 gp and Potion of Cure Light Wounds. 1 left behind.');
    expect(lootFor('gravewatch_ford')[0].text).toBe('120 gp, Potion of Cure Light Wounds and Chain Shirt');
  });

  it('after a win the opened chests add their gold and items to the party, once', () => {
    const st = game();
    const b = startFieldBattle('gravewatch_ford', st.party, 'normal', 1);
    for (const u of b.units) if (u.side === 'monsters') Object.assign(u, { hp: -1, down: true });
    b.opened.add('gravewatch_ford-chest1');
    b.left = true;
    const gold = Number(st.story.flags.gold);
    const potions = st.party.bag.potionCureLight ?? 0;
    const r = battleAftermath(st, story, world, 'gravewatch_ford', b.outcome(), b);
    expect(Number(r.state.story.flags.gold)).toBe(gold + FIELD_BATTLES.gravewatch_ford.gold + 120);
    expect(r.state.party.bag.potionCureLight).toBe(potions + 1);
    expect(r.state.party.bag.chainShirt).toBe(1);
    expect(r.lines).toContain('From the loot: 120 gp, Potion of Cure Light Wounds and Chain Shirt. 1 left behind.');
  });
});

describe('early gear and battle gold (D-349)', () => {
  it('the first chests hold one step up from the starting kits, mundane only', () => {
    const found = Object.values(BATTLE_LOOT).flat().flatMap((c) => Object.keys(c.items ?? {}));
    for (const id of ['chainShirt', 'longbow', 'breastplate', 'heavyCrossbow', 'bandedMail']) expect(found, id).toContain(id);
    expect(BATTLE_LOOT.gravewatch_ford.some((c) => (c.items?.chainShirt ?? 0) > 0)).toBe(true);
  });

  it('story battles pay more gold, in step with rune work prices', () => {
    expect([FIELD_BATTLES.gravewatch_ford.gold, FIELD_BATTLES.gravewatch_crypt.gold, FIELD_BATTLES.fortress_yard.gold, FIELD_BATTLES.fortress_keep.gold]).toEqual([300, 400, 600, 800]);
    // Through the crypt: battle gold plus chest gold reach the first +1 rune (2,000 gp) with the sales of old gear.
    const chestGold = (id: string) => BATTLE_LOOT[id].reduce((n, c) => n + c.gold, 0);
    expect(300 + 400 + chestGold('gravewatch_ford') + chestGold('gravewatch_crypt')).toBe(1300);
  });
});
