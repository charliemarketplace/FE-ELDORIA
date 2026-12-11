// The new-game opening (decision D-241): 12 figures, names, a training fight with the Haterades, then classes.
import { describe, expect, it } from 'vitest';
import { startFieldBattle } from '../src/rpg/battles';
import { validBuild } from '../src/rpg/character';
import { finishPrologue, heroesFromRecruits, heroFromRecruit, startPrologue, SUGGESTED_RECRUITS } from '../src/rpg/prologue';
import { exportSave, importSave } from '../src/rpg/save';
import { newGameState } from '../src/rpg/session';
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
