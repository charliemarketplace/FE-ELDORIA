/// <reference types="vite/client" />
// Round 2 fixes: the stat change before equipping, and undo for a purchase.
import { describe, expect, it } from 'vitest';
import { derive, suggestedParty } from '../src/rpg/character';
import { Session, newGameState } from '../src/rpg/session';
import { buy, equip, equipChanges, formatChange, undoBuy, VERAS_STALL } from '../src/rpg/shop';
import type { Party } from '../src/rpg/types';
import { buildStory } from '../src/story/load';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);

function session(gold = 150): Session {
  const p: Party = { mode: 'custom', members: suggestedParty(), bag: {} };
  const s = new Session(newGameState(story, { seed: 99, party: p }), story);
  s.state.story.flags.gold = gold;
  return s;
}

describe('stat change before equipping', () => {
  it('padded armor on Maren: AC 18 -> 14 (worse), speed 20 -> 30 (better), check -7 -> -2 (better)', () => {
    const [maren] = suggestedParty();
    const ch = equipChanges(maren, 'padded');
    const ac = ch.find((c) => c.stat === 'AC')!;
    expect(ac).toMatchObject({ before: 18, after: 14, worse: true });
    expect(formatChange(ac)).toBe('AC 18 → 14');
    expect(ch.find((c) => c.stat === 'Speed')).toMatchObject({ before: 20, after: 30, worse: false });
    expect(ch.find((c) => c.stat === 'Check penalty')).toMatchObject({ before: -7, after: -2, worse: false });
    // Nothing that stays the same is listed.
    expect(ch.find((c) => c.stat === 'Melee')).toBeUndefined();
  });

  it('a weapon shows the attack change; a two-hander also shows the shield coming off', () => {
    const [maren] = suggestedParty();
    const ch = equipChanges(maren, 'greatsword');
    const melee = ch.find((c) => c.stat === 'Melee')!;
    expect(melee.text).toMatch(/2d6/);
    expect(ch.find((c) => c.stat === 'AC')).toMatchObject({ before: 18, after: 16, worse: true });
  });

  it('a ranged weapon compares the ranged attack', () => {
    const [maren] = suggestedParty();
    const ch = equipChanges(maren, 'longbow');
    expect(ch.find((c) => c.stat === 'Ranged')).toBeDefined();
  });

  it('gives nothing for an item the hero cannot use', () => {
    const sorrel = suggestedParty()[2];
    expect(equipChanges(sorrel, 'chainmail')).toEqual([]);
  });

  it('matches what equip really does', () => {
    const s = session(500);
    const maren = s.state.party.members[0];
    const ch = equipChanges(maren, 'padded');
    buy(s, 'padded', VERAS_STALL);
    equip(s, maren.id, 'padded');
    expect(ch.find((c) => c.stat === 'AC')!.after).toBe(14);
    // The preview must equal the sheet after the real equip, not only the expected number.
    const sheet = derive(s.state.party.members[0]);
    expect(sheet.ac.total).toBe(ch.find((c) => c.stat === 'AC')!.after);
    expect(sheet.speed).toBe(ch.find((c) => c.stat === 'Speed')!.after);
  });
});

describe('undo a purchase', () => {
  it('refunds the full price and takes the item out of the bag', () => {
    const s = session(150);
    const price = buy(s, 'chainShirt', VERAS_STALL);
    expect(s.gold).toBe(50);
    undoBuy(s, 'chainShirt', price);
    expect(s.gold).toBe(150);
    expect(s.state.party.bag.chainShirt).toBeUndefined();
  });

  it('keeps other copies in the bag', () => {
    const s = session(150);
    buy(s, 'dagger', VERAS_STALL);
    const p = buy(s, 'dagger', VERAS_STALL);
    undoBuy(s, 'dagger', p);
    expect(s.state.party.bag.dagger).toBe(1);
    expect(s.gold).toBe(148);
  });

  it('refuses when the item has left the bag', () => {
    const s = session(150);
    const p = buy(s, 'padded', VERAS_STALL);
    equip(s, s.state.party.members[0].id, 'padded');
    s.state.party.bag = {};
    expect(() => undoBuy(s, 'padded', p)).toThrow(/bag/);
  });
});
