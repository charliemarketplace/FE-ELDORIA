/**
 * Loot bags on fallen foes and the new end of the free sweep (D-354): a foe with a purse leaves its body and a bag;
 * a hero takes the bag by stepping on it or from the next square; with nothing left to take the last foe's fall ends
 * the fight; with loot left, the fight ends when it is all taken or a hero walks onto an exit square.
 */
import { describe, expect, it } from 'vitest';
import { battleSetup } from '../src/rpg/battles';
import { startingBag, suggestedParty } from '../src/rpg/character';
import { purseFor } from '../src/rpg/purses';
import type { Party } from '../src/rpg/types';
import { autoBattle } from '../src/rules/ai';
import { Battle, type Setup } from '../src/rules/battle';
import { GridMap } from '../src/rules/grid';
import { at, brannoc, ghoul } from './helpers';

const OPEN = ['........', '........', '........', '........'];
const purse = (gold: number): Setup['purse'] => ({ gold, items: {}, text: `${gold} gp` });
const fight = (foePurse?: Setup['purse'], foeAt = at(3, 0)): Battle =>
  new Battle(new GridMap('open', OPEN), [{ def: brannoc, pos: at(0, 0) }, { def: ghoul, pos: foeAt, purse: foePurse }], 1);
const heroTurn = (b: Battle): void => {
  while (b.current().id !== 'brannoc') b.exec({ t: 'end' });
};
const drop = (b: Battle): void => {
  for (const u of b.units) if (u.side === 'monsters') Object.assign(u, { hp: -1, down: true });
};

describe('loot bags on fallen foes (D-354)', () => {
  it('a foe with no purse leaves nothing, and its fall ends the fight at once', () => {
    const b = fight();
    drop(b);
    expect(b.bodyLoot()).toEqual([]);
    expect(b.carries(b.unit('g'))).toBe(false);
    expect(b.outcome()).toBe('haterades');
  });

  it('a fallen foe with a purse leaves a bag on its square; the free sweep goes on until it is taken', () => {
    const b = fight(purse(40));
    expect(b.bodyLoot()).toEqual([]); // still standing
    drop(b);
    expect(b.closedLoot()).toEqual([{ id: 'body-g', pos: at(3, 0), gold: 40, items: {}, text: '40 gp' }]);
    expect(b.sweeping()).toBe(true);
    expect(b.outcome()).toBeNull();
  });

  it('stepping onto the bag takes it with no action, and taking the last loot wins the fight', () => {
    const b = fight(purse(40));
    heroTurn(b);
    drop(b);
    b.exec({ t: 'move', to: at(3, 0) });
    expect(b.opened.has('body-g')).toBe(true);
    expect(b.carries(b.unit('g'))).toBe(false);
    expect(b.lootTaken()).toEqual({ gold: 40, items: {}, text: ['40 gp'] });
    expect(b.outcome()).toBe('haterades');
    expect(b.log.some((l) => /takes the loot: 40 gp/.test(l.text))).toBe(true);
  });

  it('a hero can take a bag from the next square as a move action', () => {
    const b = fight(purse(15), at(1, 0));
    heroTurn(b);
    drop(b);
    expect(b.canOpen(b.unit('brannoc'), at(1, 0))).toBe(true);
    b.exec({ t: 'open', at: at(1, 0) });
    expect(b.budget.move).toBe(false);
    expect(b.outcome()).toBe('haterades');
  });

  it('with loot left, a hero who ends a move on an exit square (a start square) walks off the field and wins', () => {
    const b = fight(purse(40), at(7, 3));
    heroTurn(b);
    expect(b.exitSquares).toEqual([at(0, 0)]);
    drop(b);
    b.exec({ t: 'move', to: at(1, 1) });
    expect(b.outcome()).toBeNull();
    b.exec({ t: 'end' });
    heroTurn(b);
    b.exec({ t: 'move', to: at(0, 0) });
    expect(b.left).toBe(true);
    expect(b.outcome()).toBe('haterades');
    expect(b.lootTaken().gold).toBe(0);
    expect(b.log.some((l) => /walks off the field\. The party leaves 1 loot bag behind/.test(l.text))).toBe(true);
  });

  it('standing on an exit square when the last foe falls does not leave: only a move onto it does', () => {
    const b = fight(purse(40));
    drop(b);
    expect(b.isExit(b.unit('brannoc').pos)).toBe(true);
    expect(b.sweeping()).toBe(true);
    expect(b.outcome()).toBeNull();
  });

  it('on the AI the heroes take every bag and do not walk off over an exit square', () => {
    const b = new Battle(new GridMap('open', OPEN), [
      { def: brannoc, pos: at(0, 0) },
      { def: ghoul, pos: at(6, 3), purse: purse(10) },
    ], 3);
    expect(autoBattle(b, 60)).toBe('haterades');
    expect(b.opened.has('body-g')).toBe(true);
    expect(b.left).toBe(false);
  });

  it('undo keeps the purses', () => {
    const b = fight(purse(40));
    heroTurn(b);
    drop(b);
    b.exec({ t: 'move', to: at(2, 1) });
    const back = b.undo();
    drop(back);
    expect(back.closedLoot().map((l) => l.id)).toEqual(['body-g']);
  });

  it('an old save that left with the Leave command still replays', () => {
    const b = fight(purse(40));
    drop(b);
    b.exec({ t: 'leave' });
    expect(b.outcome()).toBe('haterades');
  });
});

describe('who carries what (D-354)', () => {
  const party = (): Party => {
    const members = suggestedParty();
    return { mode: 'custom', members, bag: startingBag(members) };
  };

  it('bandits carry about what the road fights used to pay out, spread over the band', () => {
    const total = (id: string) => battleSetup(id, party(), 'normal').reduce((n, s) => n + (s.purse?.gold ?? 0), 0);
    expect(total('bandits_north_road')).toBeGreaterThanOrEqual(60);
    expect(total('bandits_north_road')).toBeLessThanOrEqual(100);
    expect(total('bandits_approach')).toBeGreaterThan(total('bandits_north_road'));
    expect(total('bandits_fortress_road')).toBeGreaterThan(total('bandits_approach'));
  });

  it('the bandit leader carries a potion; the heroes carry nothing', () => {
    const setup = battleSetup('bandits_north_road', party(), 'normal');
    const leader = setup.find((s) => s.def.id === 'leader1')!;
    expect(leader.purse).toMatchObject({ gold: 30, items: { potionCureLight: 1 } });
    expect(setup.filter((s) => s.def.side === 'haterades').every((s) => !s.purse)).toBe(true);
  });

  it('goblins carry coins; ghouls and the crypt mummy carry nothing', () => {
    expect(battleSetup('fortress_keep', party(), 'normal').find((s) => s.def.id === 'goblin_chief')!.purse?.gold).toBe(60);
    expect(battleSetup('gravewatch_ford', party(), 'normal').some((s) => s.purse)).toBe(false);
    expect(battleSetup('gravewatch_crypt', party(), 'normal').some((s) => s.purse)).toBe(false);
    expect(purseFor('gravewatch_ford', { id: 'leader1' } as never)).toBeUndefined();
  });
});
