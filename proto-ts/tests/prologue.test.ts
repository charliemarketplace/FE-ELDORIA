// The new-game opening (decision D-241): 12 figures, names, a training fight with the Haterades, then classes.
import { describe, expect, it } from 'vitest';
import { startFieldBattle } from '../src/rpg/battles';
import { levelUp, validBuild, xpForLevel } from '../src/rpg/character';
import { DEFAULT_SQUAD, defaultSquadHeroes, finishPrologue, heroesFromRecruits, heroFromRecruit, startPrologue, startWithDefaultSquad, SUGGESTED_RECRUITS } from '../src/rpg/prologue';
import { exportSave, importSave } from '../src/rpg/save';
import { newGameState, Session } from '../src/rpg/session';
import { declineTutorial } from '../src/rpg/tutorial';
import { SPRITE_SIZE, SPRITES, spriteRows } from '../src/rpg/sprites';
import { RACES } from '../src/rpg/srd';
import { buildStory } from '../src/story/load';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);

const clock = () => '2026-12-11T10:00:00.000Z';

function newGame() {
  const { party, prologue } = startPrologue(SUGGESTED_RECRUITS);
  const state = newGameState(story, { seed: 11, party });
  state.prologue = prologue;
  return state;
}

describe('the 12 figures', () => {
  it('are 12 different 16x16 pictures, each with a playable race', () => {
    expect(SPRITES).toHaveLength(12);
    expect(new Set(SPRITES.map((s) => s.id)).size).toBe(12);
    expect(new Set(SPRITES.map((s) => spriteRows(s).join('\n'))).size).toBe(12);
    for (const s of SPRITES) {
      expect(RACES[s.race], s.id).toBeTruthy();
      const rows = spriteRows(s);
      expect(rows).toHaveLength(SPRITE_SIZE);
      for (const r of rows) expect(r).toHaveLength(SPRITE_SIZE);
    }
  });
});

describe('the opening', () => {
  it('starts with the four Haterades in training, and they can fight the three beetles', () => {
    const s = newGame();
    expect(s.party.mode).toBe('haterades');
    expect(s.party.members.map((m) => m.premadeId)).toEqual(['brannoc', 'pell', 'ilsabet', 'brother']);
    const b = startFieldBattle('training', s.party, 'normal', 5);
    expect(b.units.filter((u) => u.side === 'haterades')).toHaveLength(4);
    const foes = b.units.filter((u) => u.side !== 'haterades');
    expect(foes).toHaveLength(3);
    expect(new Set(foes.map((u) => u.race)).size).toBe(1);
  });

  it('makes a legal level-3 hero of the chosen class, with race and look from the figure', () => {
    const c = heroFromRecruit({ name: 'Tova', sprite: 'halforc-1' }, 'barbarian');
    expect(c).toMatchObject({ name: 'Tova', race: 'halfOrc', cls: 'barbarian', level: 3 });
    expect(c.look.sprite).toBe('halforc-1');
    expect(validBuild(c)).toEqual([]);
  });

  it('gives four heroes of one class four different story roles', () => {
    const heroes = heroesFromRecruits(SUGGESTED_RECRUITS, ['fighter', 'fighter', 'fighter', 'fighter']);
    expect(new Set(heroes.map((h) => h.role)).size).toBe(4);
    expect(new Set(heroes.map((h) => h.id)).size).toBe(4);
  });

  it('ends with your own party, so the Haterades are rivals, and no trace of the training', () => {
    const s = newGame();
    s.victories.training = 1;
    s.pendingBattle = 'training';
    finishPrologue(s, heroesFromRecruits(SUGGESTED_RECRUITS, ['fighter', 'rogue', 'wizard', 'cleric']));
    expect(s.party.mode).toBe('custom');
    expect(s.party.members.map((m) => m.name)).toEqual(SUGGESTED_RECRUITS.map((r) => r.name));
    expect(s.party.members.every((m) => !m.premadeId)).toBe(true);
    expect(s.prologue).toBeUndefined();
    expect(s.victories.training).toBeUndefined();
    expect(s.pendingBattle).toBeUndefined();
  });
});

describe('the default squad (D-280)', () => {
  it("is the owner's party: Puncho, Frieren, Fern and Clerico, with the classes, roles and feats of their save", () => {
    const heroes = defaultSquadHeroes();
    const got = heroes.map((c) => ({ id: c.id, name: c.name, race: c.race, cls: c.cls, level: c.level, xp: c.xp, base: c.base, method: c.method, ranks: c.ranks, feats: c.feats, equipment: c.equipment, role: c.role, look: c.look, respecs: c.respecs }));
    expect(got).toEqual([
      { id: 'hero-puncho', name: 'Puncho', race: 'human', cls: 'fighter', level: 3, xp: 3000, base: { str: 16, dex: 13, con: 14, int: 10, wis: 10, cha: 8 }, method: 'pointBuy',
        ranks: { intimidate: 3, climb: 3, jump: 3, ride: 3, swim: 3, handleAnimal: 3 },
        feats: ['Weapon Focus (longsword)', 'Power Attack', 'Improved Initiative', 'Combat Reflexes', 'Point Blank Shot'],
        equipment: { weapon: 'longsword', ranged: 'shortbow', armor: 'chainmail', shield: 'heavySteelShield' }, role: 'lead', look: { color: '#4f86c6', shape: 'circle', sprite: 'human-1' }, respecs: 0 },
      { id: 'hero-frieren', name: 'Frieren', race: 'elf', cls: 'sorcerer', level: 3, xp: 3000, base: { str: 8, dex: 14, con: 13, int: 10, wis: 10, cha: 16 }, method: 'pointBuy',
        ranks: { concentration: 3, spellcraft: 3, knowledgeArcana: 3, bluff: 3 }, feats: ['Improved Initiative', 'Combat Casting'],
        equipment: { weapon: 'dagger', ranged: 'lightCrossbow' }, role: 'caster', look: { color: '#8a6fe0', shape: 'circle', sprite: 'elf-2' }, respecs: 0 },
      { id: 'hero-fern', name: 'Fern', race: 'human', cls: 'sorcerer', level: 3, xp: 3000, base: { str: 8, dex: 14, con: 13, int: 10, wis: 10, cha: 16 }, method: 'pointBuy',
        ranks: { concentration: 5, spellcraft: 5, knowledgeArcana: 4, bluff: 4 }, feats: ['Improved Initiative', 'Toughness', 'Combat Casting'],
        equipment: { weapon: 'dagger', ranged: 'lightCrossbow' }, role: 'scout', look: { color: '#c0503c', shape: 'circle', sprite: 'human-2' }, respecs: 0 },
      { id: 'hero-clerico', name: 'Clerico', race: 'dwarf', cls: 'cleric', level: 3, xp: 3000, base: { str: 14, dex: 10, con: 13, int: 8, wis: 16, cha: 10 }, method: 'pointBuy',
        ranks: { concentration: 3, heal: 3 }, feats: ['Improved Initiative', 'Power Attack'],
        equipment: { weapon: 'heavyMace', ranged: 'lightCrossbow', armor: 'scaleMail', shield: 'heavySteelShield' }, role: 'healer', look: { color: '#5b7896', shape: 'circle', sprite: 'dwarf-1' }, respecs: 0 },
    ]);
    for (const c of heroes) expect(validBuild(c)).toEqual([]);
  });

  it('starts the same game as making them yourself: skip training, pick these classes and feats', () => {
    // By hand, as the screens do it: new party, skip training, classes and feats, the party sets out.
    const made = (() => {
      const { party, prologue } = startPrologue(DEFAULT_SQUAD.recruits);
      const st = newGameState(story, { seed: 7, party });
      st.prologue = prologue;
      const ses = new Session(st, story);
      ses.update((g) => { declineTutorial(g.tutorial); g.prologue!.stage = 'classes'; });
      const heroes = heroesFromRecruits(DEFAULT_SQUAD.recruits, DEFAULT_SQUAD.classes, DEFAULT_SQUAD.feats);
      ses.update((g) => finishPrologue(g, heroes));
      ses.logLine(`The party sets out: ${heroes.map((c) => c.name).join(', ')}.`);
      return ses.state;
    })();
    const quick = (() => {
      const { party, prologue } = startPrologue(DEFAULT_SQUAD.recruits);
      const st = newGameState(story, { seed: 7, party });
      st.prologue = prologue;
      startWithDefaultSquad(st);
      const ses = new Session(st, story);
      ses.update(() => {});
      return ses.state;
    })();
    expect(quick).toEqual(made);
    expect(quick.party.mode).toBe('custom');
    expect(quick.story.party).toContain('mode:custom');
    expect(quick.story.party).not.toContain('mode:haterades');
    expect(quick.story.flags.haterades_attitude).toBe(made.story.flags.haterades_attitude);
    expect(quick.tutorial.status).toBe('off');
    expect(quick.prologue).toBeUndefined();
  });

  it('level up the same way as any party: Puncho at level 4 takes a feat and an ability point', () => {
    const puncho = defaultSquadHeroes()[0];
    const up = levelUp({ ...puncho, xp: xpForLevel(4) }, { ability: 'str', feats: ['Cleave'] });
    expect(up.level).toBe(4);
    expect(up.base.str).toBe(17);
    expect(up.feats).toEqual([...puncho.feats, 'Cleave']);
  });
});

describe('saves', () => {
  it('keep the opening across a reload, refuse a broken one, and still load a save from before it', () => {
    const s = newGame();
    s.prologue!.stage = 'classes';
    expect(importSave(exportSave(s, clock)).prologue).toEqual(s.prologue);

    const broken = newGame();
    broken.prologue!.recruits[1].sprite = 'no-such-figure';
    expect(() => importSave(exportSave(broken, clock))).toThrow(/damaged.*opening/i);

    const old = newGame();
    delete old.prologue;
    finishPrologue(old, heroesFromRecruits(SUGGESTED_RECRUITS, ['fighter', 'rogue', 'wizard', 'cleric']));
    expect(importSave(exportSave(old, clock)).prologue).toBeUndefined();
  });
});
