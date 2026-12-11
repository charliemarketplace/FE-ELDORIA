// Pure helpers behind the critic's UI fixes (src/ui/uiText.ts): button labels, menu badges and the key echo guard
// that keeps a sign open when Enter opened it.
import { describe, expect, it } from 'vitest';
import { buyLabel, keyEchoes, levelUpLabel, menuBadges } from '../src/ui/uiText';

describe('levelUpLabel', () => {
  it('names the next level when the hero can level up', () => {
    expect(levelUpLabel({ level: 3, xp: 6000 })).toEqual({ ready: true, text: 'Level up to 4' });
  });
  it('says how much XP the next level needs, not only the XP the hero has', () => {
    expect(levelUpLabel({ level: 3, xp: 3000 })).toEqual({ ready: false, text: 'Level 4 at 6,000 XP (now 3,000)' });
    expect(levelUpLabel({ level: 1, xp: 0 })).toEqual({ ready: false, text: 'Level 2 at 1,000 XP (now 0)' });
  });
  it('says the top level is reached', () => {
    expect(levelUpLabel({ level: 10, xp: 50000 })).toEqual({ ready: false, text: 'Top level (10)' });
  });
});

describe('buyLabel', () => {
  it('reads Take (free) for a free item and Buy N gp otherwise', () => {
    expect(buyLabel(0)).toBe('Take (free)');
    expect(buyLabel(2)).toBe('Buy 2 gp');
    expect(buyLabel(1500)).toBe('Buy 1,500 gp');
  });
});

describe('menuBadges', () => {
  it('marks Party when heroes can level up and Camp when talks are ready', () => {
    expect(menuBadges({ levelUps: 0, talksReady: 0 })).toEqual({});
    expect(menuBadges({ levelUps: 1, talksReady: 0 })).toEqual({ party: 'Level up!' });
    expect(menuBadges({ levelUps: 4, talksReady: 3 })).toEqual({ party: 'Level up! (4)', camp: '3 talks ready' });
    expect(menuBadges({ levelUps: 0, talksReady: 1 })).toEqual({ camp: '1 talk ready' });
  });
});

describe('keyEchoes', () => {
  it('ignores a keyboard press that lands within the guard time after opening', () => {
    expect(keyEchoes(1000, 1100)).toBe(true);
    expect(keyEchoes(1000, 1249)).toBe(true);
  });
  it('lets later presses through', () => {
    expect(keyEchoes(1000, 1250)).toBe(false);
    expect(keyEchoes(1000, 5000)).toBe(false);
  });
});
