// Feat gaps from docs/feats.md "Known gaps" (D-305 to D-309): Weapon Focus in the pickers, every feat of a level,
// fighter bonus slots at level up, Track, Endurance, Scribe Scroll, and Combat Reflexes when flat-footed.
import { describe, expect, it } from 'vitest';
import {
  derive, featChoices, featProblem, featSlotsAtLevel, featText, focusWeapons, levelUp, newCharacter, partySkills, validBuild, xpForLevel,
} from '../src/rpg/character';
import { foeList, readTrail, scribeChoices, scribeScroll, scrollCost, TRAILS } from '../src/rpg/feats';
import { ITEMS } from '../src/rpg/items';
import { CLASS_FEATS, FEATS, XP_TABLE } from '../src/rpg/srd';
import type { Abilities, Character, GameState, Party } from '../src/rpg/types';
import { aooLines, at, beetle, brannoc, OPEN, rigged } from './helpers';

const TEN: Abilities = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
const STRONG: Abilities = { str: 15, dex: 13, con: 14, int: 10, wis: 10, cha: 8 };

const fighter = (level: number, feats?: string[]): Character =>
  newCharacter({ name: 'Maren Holt', race: 'human', cls: 'fighter', level, base: STRONG, method: 'pointBuy', feats, xp: XP_TABLE[level],
    equipment: { weapon: 'longsword', ranged: 'longbow', armor: 'chainmail' } });
const party = (...members: Character[]): Party => ({ mode: 'custom', members, bag: {} });

describe('feat slots at level up (D-306)', () => {
  it('fighter 6 gives a general slot and a fighter bonus slot; fighter 4 only a bonus slot', () => {
    const c = fighter(5);
    expect(featSlotsAtLevel(c, 6)).toEqual(['general', 'combat']);
    expect(featSlotsAtLevel(c, 4)).toEqual(['combat']);
    expect(featSlotsAtLevel(c, 3)).toEqual(['general']);
    expect(featSlotsAtLevel(newCharacter({ name: 'W', race: 'elf', cls: 'wizard', level: 4, base: TEN, method: 'pointBuy' }), 5)).toEqual(['general']);
  });

  it('level up takes both feats a level gives, and the build stays legal', () => {
    const up = levelUp(fighter(5), { feats: ['Iron Will', 'Combat Reflexes'] });
    expect(up.feats.slice(-2)).toEqual(['Iron Will', 'Combat Reflexes']);
    expect(up.feats).toHaveLength(fighter(5).feats.length + 2);
    expect(validBuild(up)).toEqual([]);
  });

  it('a fighter bonus slot takes only a combat feat, so validBuild never reports a level up as wrong', () => {
    // Three general picks (human, level 3) all spent on non-combat feats, two bonus picks on combat feats.
    const c = fighter(3, ['Iron Will', 'Great Fortitude', 'Lightning Reflexes', 'Power Attack', 'Dodge']);
    expect(validBuild(c)).toEqual([]);
    expect(() => levelUp(c, { ability: 'str', feats: ['Alertness'] })).toThrow(/fighter bonus feat/);
    const up = levelUp(c, { ability: 'str', feats: ['Cleave'] });
    expect(validBuild(up)).toEqual([]);
    // With a general slot spent on a combat feat, a later bonus pick may be a general feat (validBuild counts totals).
    const loose = fighter(3, ['Iron Will', 'Great Fortitude', 'Improved Initiative', 'Power Attack', 'Dodge']);
    const up2 = levelUp(loose, { ability: 'str', feats: ['Alertness'] });
    expect(validBuild(up2)).toEqual([]);
  });

  it('"Pick for me" in one slot still fills it legally', () => {
    const up = levelUp(fighter(5), { feats: ['Iron Will'] });
    expect(up.feats).toHaveLength(fighter(5).feats.length + 2);
    expect(validBuild(up)).toEqual([]);
  });
});

describe('Weapon Focus in the pickers (D-305)', () => {
  it('offers the equipped weapons first, then bag weapons the hero is trained with', () => {
    const c = fighter(1);
    expect(focusWeapons(c, ['greataxe', 'dagger', 'potionCureLight', 'longsword'])).toEqual(['longsword', 'longbow', 'greataxe', 'dagger']);
    const wiz = newCharacter({ name: 'W', race: 'human', cls: 'wizard', level: 1, base: TEN, method: 'pointBuy' });
    expect(focusWeapons(wiz, ['longsword'])).not.toContain('longsword');
  });

  it('the level-up choices name each weapon, and the pick gives +1 to hit with that weapon', () => {
    const c = fighter(1, ['Power Attack', 'Dodge', 'Improved Initiative']);
    const sim = { ...c, level: 2 };
    const list = featChoices(sim, c.feats, { combatOnly: true, weapons: focusWeapons(c) });
    expect(list).toContain('Weapon Focus (longsword)');
    expect(list).toContain('Weapon Focus (longbow)');
    expect(list).not.toContain('Iron Will');
    expect(list.filter((f) => featProblem(sim, f, c.feats))).toEqual([]);
    const before = derive({ ...c, level: 2 }).attacks.find((a) => a.itemId === 'longbow')!.bonus;
    const up = levelUp(c, { feats: ['Weapon Focus (longbow)'] });
    const bow = derive(up).attacks.find((a) => a.itemId === 'longbow')!;
    expect(bow.bonus).toBe(before + 1);
    expect(bow.parts.some((p) => p.label === 'Weapon Focus')).toBe(true);
    expect(featChoices({ ...up, level: 3 }, up.feats, { weapons: focusWeapons(up) })).not.toContain('Weapon Focus (longbow)');
    expect(validBuild(up)).toEqual([]);
  });

  it('the feat text names the weapon', () => {
    expect(featText('Weapon Focus (longsword)')).toBe('+1 to hit with the longsword.');
  });
});

describe('feat text (D-308)', () => {
  it('Power Attack names the action bar, not the old More button; class feats say what they do but are not pickable', () => {
    const pa = FEATS.find((f) => f.name === 'Power Attack')!;
    expect(pa.text).not.toMatch(/More/);
    expect(pa.text).toMatch(/action bar/);
    for (const name of ['Track', 'Endurance', 'Scribe Scroll']) {
      expect(CLASS_FEATS.find((f) => f.name === name)?.text).toBeTruthy();
      expect(featText(name)).toBeTruthy();
      expect(featProblem(fighter(3), name, [])).toMatch(/Unknown feat/);
    }
  });

  it('inBattle marks the feats that change the battle rules; Alertness is a field feat', () => {
    expect(FEATS.find((f) => f.name === 'Alertness')!.inBattle).toBeFalsy();
    expect(FEATS.filter((f) => f.name !== 'Alertness').every((f) => f.inBattle)).toBe(true);
  });
});

const ranger = (wis = 14): Character =>
  newCharacter({ name: 'Wren Ash', race: 'human', cls: 'ranger', level: 3, base: { ...TEN, dex: 15, con: 12, wis }, method: 'pointBuy' });
const wizard = (xp?: number): Character =>
  newCharacter({ name: 'Sorrel Vane', race: 'elf', cls: 'wizard', level: 3, base: { ...TEN, int: 16 }, method: 'pointBuy', xp });

describe('Track (D-307)', () => {
  const foes = [...Array(5).fill({ race: 'Ghoul' }), ...Array(3).fill({ race: 'Giant Fire Beetle' })];

  it('a hero with Track reads the ford trail: the log line names the foes and their count', () => {
    const r = readTrail(party(fighter(3), ranger()), 'gravewatch_ford', foes)!;
    const survival = derive(ranger()).skills.find((s) => s.id === 'survival')!.total;
    expect(r.reader).toBe('Wren Ash');
    expect(r.dc).toBe(10 - 2); // soft ground, -1 for every three creatures
    expect(r.ok).toBe(true);
    expect(r.line).toBe(`Wren reads the trail in the mud of the riverbank (Track, Survival 10 + ${survival} = ${10 + survival} vs DC 8): 5 ghouls and 3 giant fire beetles, 8 foes in all.`);
  });

  it('no Track, no trail: no line', () => {
    expect(readTrail(party(fighter(3), wizard()), 'gravewatch_ford', foes)).toBeNull();
    expect(readTrail(party(ranger()), 'owl_roost', [{ race: 'Giant Owl' }])).toBeNull();
    const down = { ...ranger(), hp: 0 };
    expect(readTrail(party(down), 'gravewatch_ford', foes)).toBeNull();
  });

  it('hard ground can beat a poor tracker', () => {
    TRAILS.test_cliff = { ground: 'hard', where: 'on the bare rock' };
    try {
      const r = readTrail(party(ranger(8)), 'test_cliff', [{ race: 'Kobold' }])!;
      expect(r.ok).toBe(false);
      expect(r.line).toMatch(/^Wren looks for a trail on the bare rock \(Track, Survival 10 .* vs DC 20\) but cannot read it\.$/);
    } finally {
      delete TRAILS.test_cliff;
    }
  });

  it('foeList joins kinds in plain words', () => {
    expect(foeList([{ race: 'Mummy' }])).toBe('1 mummy');
    expect(foeList([{ race: 'Ghoul' }, { race: 'Ghoul' }, { race: 'Kobold' }, { race: 'Wolf' }])).toBe('2 ghouls, 1 kobold and 1 wolf');
  });

  it('story checks named tracking use the Survival of a hero with Track only', () => {
    expect(partySkills(party(fighter(3), wizard())).tracking).toBeUndefined();
    const s = partySkills(party(fighter(3), ranger()));
    expect(s.tracking).toBe(derive(ranger()).skills.find((k) => k.id === 'survival')!.total);
  });
});

describe('Endurance (D-307)', () => {
  it('story checks named endurance use the best Con bonus, +4 for a hero with Endurance', () => {
    const f = fighter(3); // Con 14: +2, no Endurance
    expect(partySkills(party(f)).endurance).toBe(2);
    const r = ranger(); // Con 12: +1, Endurance at ranger 3
    expect(derive(r).feats).toContain('Endurance');
    expect(partySkills(party(f, r)).endurance).toBe(5);
  });
});

const stateFor = (members: Character[], gold: number): GameState =>
  ({ party: { mode: 'custom', members, bag: {} }, story: { flags: { gold } } }) as unknown as GameState;

describe('Scribe Scroll (D-309)', () => {
  it('SRD cost at the minimum caster level: half the base price in gold (rounded up), 1/25 in XP', () => {
    expect(scrollCost('grease')).toEqual({ casterLevel: 1, basePrice: 25, gold: 13, xp: 1 });
    expect(scrollCost('acidArrow')).toEqual({ casterLevel: 3, basePrice: 150, gold: 75, xp: 6 });
    // The base price is the shop price of the same scroll.
    expect(scrollCost('grease').basePrice).toBe(ITEMS.scrollGrease.price);
    expect(scrollCost('acidArrow').basePrice).toBe(ITEMS.scrollAcidArrow.price);
  });

  it('a wizard scribes the battle spells it casts; the gold, XP and scroll move', () => {
    const w = wizard(xpForLevel(3) + 10);
    const st = stateFor([fighter(3), w], 100);
    const list = scribeChoices(st);
    expect(list.map((x) => [x.hero, x.spell, x.gold, x.xp, x.problem])).toEqual([
      ['Sorrel Vane', 'grease', 13, 1, null],
      ['Sorrel Vane', 'acidArrow', 75, 6, null],
    ]);
    const lines = scribeScroll(st, w.id, 'grease');
    expect(lines).toEqual(['Sorrel scribes a Scroll of Grease (Scribe Scroll): 13 gp and 1 XP. It goes in the bag.']);
    expect(st.story.flags.gold).toBe(87);
    expect(st.party.members[1].xp).toBe(xpForLevel(3) + 9);
    expect(st.party.bag.scrollGrease).toBe(1);
  });

  it('it refuses with a plain reason when gold or spare XP is short, and changes nothing', () => {
    const poor = stateFor([wizard(xpForLevel(3) + 10)], 50);
    expect(scribeChoices(poor).find((x) => x.spell === 'acidArrow')!.problem).toBe('Needs 75 gp. The party has 50 gp.');
    expect(() => scribeScroll(poor, poor.party.members[0].id, 'acidArrow')).toThrow('Needs 75 gp');
    expect(poor.story.flags.gold).toBe(50);
    // SRD: paying XP may not cost a level. A new level-3 hero has exactly 3000 XP.
    const fresh = stateFor([wizard()], 500);
    expect(scribeChoices(fresh)[0].problem).toMatch(/^Needs 1 XP above level 3/);
    expect(() => scribeScroll(fresh, fresh.party.members[0].id, 'grease')).toThrow(/XP/);
    expect(fresh.party.bag.scrollGrease).toBeUndefined();
  });

  it('only a hero with Scribe Scroll, and only spells it casts', () => {
    expect(scribeChoices(stateFor([fighter(3), ranger()], 500))).toEqual([]);
    const low = newCharacter({ name: 'Ilka Brand', race: 'human', cls: 'wizard', level: 1, base: { ...TEN, int: 16 }, method: 'pointBuy', xp: 500 });
    expect(scribeChoices(stateFor([low], 500)).map((x) => x.spell)).toEqual(['grease']);
  });
});

describe('Combat Reflexes when flat-footed (D-308)', () => {
  it('a flat-footed foe with Combat Reflexes still makes an attack of opportunity; without it, none', () => {
    const run = (feats: string[]): string[] => {
      const b = rigged(OPEN, [{ def: brannoc, pos: at(1, 1) }, { def: { ...beetle, feats }, pos: at(2, 1) }], [5]);
      b.unit('b').flatFooted = true;
      b.exec({ t: 'move', to: at(1, 3) });
      return aooLines(b);
    };
    expect(run([])).toEqual([]);
    expect(run(['Combat Reflexes'])).toHaveLength(1);
  });
});
