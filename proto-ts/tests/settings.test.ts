import { describe, expect, it } from 'vitest';
import { loadSettings, memoryStore, normalizeSettings, storeSettings } from '../src/rpg/save';
import { animMs, DEFAULT_SETTINGS } from '../src/rpg/types';
import { DIFFICULTY_TEXT, settingsStyle, TEXT_SIZES } from '../src/ui/settingsView';

describe('settings', () => {
  it('defaults leave attack-of-opportunity avoidance off', () => {
    expect(DEFAULT_SETTINGS.avoidAoO).toBe(false);
    expect(loadSettings(memoryStore()).avoidAoO).toBe(false);
  });

  it('default style is scale 1 and no classes', () => {
    expect(settingsStyle(DEFAULT_SETTINGS)).toEqual({ vars: { '--scale': '1' }, classes: [] });
  });

  it('high contrast, reduced motion and 150% text become a class list and the scale variable', () => {
    const s = { ...DEFAULT_SETTINGS, highContrast: true, reducedMotion: true, textScale: 1.5 };
    expect(settingsStyle(s)).toEqual({ vars: { '--scale': '1.5' }, classes: ['hc', 'reduced-motion'] });
  });

  it('offers three text sizes and explains each difficulty in one line', () => {
    expect(TEXT_SIZES).toEqual([1, 1.25, 1.5]);
    expect(Object.keys(DIFFICULTY_TEXT)).toEqual(['story', 'normal', 'hard']);
    for (const t of Object.values(DIFFICULTY_TEXT)) expect(t).not.toMatch(/\n/);
  });

  it('stores settings outside a game under the settings key', () => {
    const store = memoryStore();
    storeSettings(store, { ...DEFAULT_SETTINGS, difficulty: 'hard' });
    expect(store.keys()).toEqual(['settings']);
    expect(loadSettings(store).difficulty).toBe('hard');
  });

  it('repairs bad or missing values with the defaults', () => {
    expect(normalizeSettings({ textScale: 7, difficulty: 'nightmare', tips: false, junk: 1 })).toEqual({ ...DEFAULT_SETTINGS, tips: false });
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    const store = memoryStore();
    store.set('settings', '{oops');
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
  });
});

describe('battle speed (D-225)', () => {
  it('is normal by default, and an old save or settings file without it loads as normal', () => {
    expect(DEFAULT_SETTINGS.battleSpeed).toBe('normal');
    const { battleSpeed: _drop, ...old } = DEFAULT_SETTINGS;
    expect(normalizeSettings(old).battleSpeed).toBe('normal');
    expect(normalizeSettings({ ...old, battleSpeed: 'warp' }).battleSpeed).toBe('normal');
  });

  it('keeps fast and instant through a store and a load', () => {
    for (const v of ['fast', 'instant'] as const) {
      const store = memoryStore();
      storeSettings(store, { ...DEFAULT_SETTINGS, battleSpeed: v });
      expect(loadSettings(store).battleSpeed).toBe(v);
    }
  });

  it('fast plays animations at well under half time, instant at almost none, normal unchanged', () => {
    expect(animMs(400, 'normal')).toBe(400);
    expect(animMs(400, 'fast')).toBeLessThanOrEqual(160);
    expect(animMs(400, 'fast')).toBeGreaterThan(0);
    expect(animMs(400, 'instant')).toBeLessThanOrEqual(20);
    expect(animMs(0, 'fast')).toBe(0);
  });
});

describe('left-hand layout setting (D-227)', () => {
  it('is off by default and survives a save', () => {
    expect(DEFAULT_SETTINGS.leftHand).toBe(false);
    expect(normalizeSettings({}).leftHand).toBe(false);
    expect(normalizeSettings({ leftHand: 'yes' }).leftHand).toBe(false);
    expect(normalizeSettings({ leftHand: true }).leftHand).toBe(true);
  });
});
