/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { derive, premadeParty, suggestedParty } from '../src/rpg/character';
import { atShrine, priceText, respec, respecCost, SHRINE, toBagLine } from '../src/rpg/respec';
import { Session, newGameState } from '../src/rpg/session';
import type { Party } from '../src/rpg/types';
import { buildStory } from '../src/story/load';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);

function session(party: Party, gold: number): Session {
  const s = new Session(newGameState(story, { seed: 5, party }), story);
  s.state.story.flags.gold = gold;
  return s;
}

const ROGUE_BUILD = {
  race: 'halfling' as const, cls: 'rogue' as const,
  base: { str: 10, dex: 16, con: 12, int: 14, wis: 10, cha: 9 },
};

describe('respec shrine', () => {
  it('has an original name and a place', () => {
    expect(SHRINE.name).toBeTruthy();
    expect(SHRINE.map).toBeTruthy();
  });

  it('the first rebuild of each hero is free; later ones cost 50 gp a level', () => {
    const [lead] = suggestedParty();
    expect(lead.respecs).toBe(0);
    expect(respecCost(lead)).toBe(0);
    expect(respecCost({ ...lead, respecs: 1 })).toBe(150);
    expect(respecCost({ ...lead, respecs: 3, level: 7 })).toBe(350);
    expect(priceText(lead)).toMatch(/free/i);
    expect(priceText({ ...lead, respecs: 1 })).toBe('150 gp');
  });

  it('a new party with 150 gp can rebuild every hero once', () => {
    const party: Party = { mode: 'custom', members: suggestedParty(), bag: {} };
    const s = session(party, 150);
    const after = respec(s, party.members[1].id, ROGUE_BUILD);
    expect(s.gold).toBe(150);
    expect(after.respecs).toBe(1);
    expect(respecCost(after)).toBe(150);
    respec(s, after.id, ROGUE_BUILD);
    expect(s.gold).toBe(0);
  });

  it('says where items go in one line', () => {
    expect(toBagLine([])).toBe('');
    expect(toBagLine(['chainmail', 'heavySteelShield'])).toBe('These go in the bag: Chainmail, Heavy Steel Shield.');
    expect(toBagLine(['chainmail'])).toBe('This goes in the bag: Chainmail.');
  });

  it('rebuilds a hero and keeps name, level, XP, gear and HP ratio', () => {
    const party: Party = { mode: 'custom', members: suggestedParty(), bag: {} };
    const s = session(party, 500);
    const before = s.state.party.members[0];
    before.respecs = 2;
    before.xp = 4200;
    before.hp = Math.floor(derive(before).hpMax / 2);
    const ratio = before.hp / derive(before).hpMax;
    const after = respec(s, before.id, { race: 'dwarf', cls: 'barbarian', base: { str: 16, dex: 13, con: 14, int: 10, wis: 10, cha: 8 } });
    expect(s.gold).toBe(350);
    expect(after.name).toBe(before.name);
    expect(after.level).toBe(3);
    expect(after.xp).toBe(4200);
    expect(after.race).toBe('dwarf');
    expect(after.cls).toBe('barbarian');
    expect(after.respecs).toBe(3);
    expect(after.equipment.weapon).toBe(before.equipment.weapon);
    expect(Math.abs(after.hp / derive(after).hpMax - ratio)).toBeLessThan(0.1);
    expect(s.state.party.members[0]).toBe(after);
  });

  it('fails cleanly when gold is short', () => {
    const party: Party = { mode: 'custom', members: suggestedParty(), bag: {} };
    party.members[0].respecs = 1;
    const s = session(party, 149);
    const before = JSON.stringify(s.state.party);
    expect(() => respec(s, party.members[0].id, ROGUE_BUILD)).toThrow(/gold/);
    expect(JSON.stringify(s.state.party)).toBe(before);
    expect(s.gold).toBe(149);
  });

  it('refuses a build over the point-buy budget without charging', () => {
    const party: Party = { mode: 'custom', members: suggestedParty(), bag: {} };
    const s = session(party, 1000);
    expect(() => respec(s, party.members[0].id, { ...ROGUE_BUILD, base: { str: 18, dex: 18, con: 14, int: 10, wis: 10, cha: 8 } })).toThrow(/points/);
    expect(s.gold).toBe(1000);
  });

  it('gear the new class cannot use goes back to the bag', () => {
    const party: Party = { mode: 'custom', members: suggestedParty(), bag: {} };
    const s = session(party, 1000);
    const lead = party.members[0];
    const armor = lead.equipment.armor!;
    const after = respec(s, lead.id, { race: 'elf', cls: 'wizard', base: { str: 8, dex: 14, con: 12, int: 16, wis: 11, cha: 10 } });
    expect(after.equipment.armor).toBeUndefined();
    expect(s.state.party.bag[armor]).toBe(1);
  });

  it('a premade hero becomes a custom build at the same level', () => {
    const party: Party = { mode: 'haterades', members: premadeParty(), bag: {} };
    const s = session(party, 300);
    const pell = party.members.find((m) => m.premadeId === 'pell')!;
    const after = respec(s, pell.id, ROGUE_BUILD);
    expect(after.method).toBe('pointBuy');
    expect(after.premadeId).toBeUndefined();
    expect(after.level).toBe(3);
    expect(after.name).toBe('Pell Underbough');
    expect(s.gold).toBe(300); // first rebuild is free
  });

  it('needs ability increases at level 4', () => {
    const party: Party = { mode: 'custom', members: suggestedParty().map((m) => ({ ...m, level: 4, xp: 6000 })), bag: {} };
    const s = session(party, 1000);
    expect(() => respec(s, party.members[1].id, ROGUE_BUILD)).toThrow(/ability/);
    party.members[1].respecs = 1;
    const after = respec(s, party.members[1].id, { ...ROGUE_BUILD, increases: ['dex'] });
    expect(after.base.dex).toBe(17);
    expect(s.gold).toBe(800);
  });

  it('knows when the party stands at the shrine', () => {
    const party: Party = { mode: 'custom', members: suggestedParty(), bag: {} };
    const s = session(party, 0);
    s.state.world.map = 'nowhere';
    expect(atShrine(s)).toBe(false);
    s.state.world.map = SHRINE.map;
    expect(atShrine(s)).toBe(true);
  });
});
