/// <reference types="vite/client" />
/**
 * Acceptance checks on the source, the story data and saves (docs/acceptance.md, questions 6, 10, 20 and 27).
 * Each describe names the question it answers.
 */
import { describe, expect, it } from 'vitest';
import { importSave } from '../src/rpg/save';
import { SAVE_VERSION } from '../src/rpg/types';
import { SPELLS } from '../src/rules/battle';
import { buildStory } from '../src/story/load';
import { buildWorld } from '../src/world/load';
import { reachableContent } from '../src/world/reach';

const raw = (files: Record<string, unknown>) => files as Record<string, string>;
const source = raw(import.meta.glob('../src/**/*.ts', { query: '?raw', import: 'default', eager: true }));
const tests = raw(import.meta.glob('./*.test.ts', { query: '?raw', import: 'default', eager: true }));
const saves = raw(import.meta.glob('./fixtures/save-files/*.json', { query: '?raw', import: 'default', eager: true }));
const story = buildStory(raw(import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true })));
const world = buildWorld(raw(import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true })));

describe('Q6: every spell in the game has a test', () => {
  it('names each spell id in at least one test file other than the acceptance files', () => {
    const text = Object.entries(tests).filter(([f]) => !f.includes('acceptance-')).map(([, t]) => t).join('\n');
    const missing = Object.keys(SPELLS).filter((id) => !new RegExp(`\\b${id}\\b`).test(text));
    expect(missing, 'spells with no test: add one in tests/rules.test.ts or tests/class-magic.test.ts').toEqual([]);
  });
});

describe('Q10: game logic takes its randomness and time from a seed or a caller', () => {
  /** Folders whose code must be deterministic: rules, RPG layer, story, field, data and the fight list. */
  const PURE = /^\.\.\/src\/(rules|rpg|story|world|data)\/|^\.\.\/src\/scenario\.ts$/;
  /** Calls that give a different answer on each run. A default parameter such as `random = Math.random` is fine. */
  const UNSEEDED = /Math\.random\(|Date\.now\(|new Date\(\)|performance\.now\(/;
  it('calls no unseeded random number or clock in those folders', () => {
    const files = Object.keys(source).filter((f) => PURE.test(f));
    expect(files.length).toBeGreaterThan(20);
    const hits: string[] = [];
    for (const f of files) {
      source[f].split('\n').forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, '').replace(/^\s*(\/\*|\*).*$/, '');
        if (UNSEEDED.test(code)) hits.push(`${f}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(hits, 'use the battle Rng, a seed in the game state, or a clock passed in by the caller').toEqual([]);
  });
});

describe('Q20: every choice and cutscene can be reached from the market', () => {
  /**
   * Story content written for parts of the game that are not built yet: the trial floors (storm_cavern, fungal_mire,
   * frozen_hall, sandstorm_crypt) and the sponsorship that leads to them. See docs/story.md, Known gaps.
   * The list must match exactly, so it shrinks when the content gets a way in.
   */
  const NOT_BUILT = {
    choices: ['crypt_strategy', 'evening_before_trials', 'second_croc', 'sponsorship', 'warn_haterades'],
    cutscenes: ['arcane_eye_callin', 'the_true_exit'],
  };
  const reach = reachableContent(story, world);
  it('reaches every choice except the ones for parts not built yet', () => {
    expect(story.choices.map((c) => c.id).filter((id) => !reach.choices.has(id)).sort()).toEqual(NOT_BUILT.choices);
  });
  it('reaches every cutscene except the ones for parts not built yet', () => {
    expect(story.cutscenes.map((c) => c.id).filter((id) => !reach.cutscenes.has(id)).sort()).toEqual(NOT_BUILT.cutscenes);
  });
});

describe('Q27: saves from every past version still load', () => {
  const byVersion = new Map(Object.entries(saves).map(([f, text]) => [Number(/save-v(\d+)\.json$/.exec(f)?.[1]), text]));
  it('keeps one stored save for each version from 0 to the current one', () => {
    const want = Array.from({ length: SAVE_VERSION + 1 }, (_, v) => v);
    expect([...byVersion.keys()].sort((a, b) => a - b), `when SAVE_VERSION goes up, add tests/fixtures/save-files/save-v${SAVE_VERSION}.json`).toEqual(want);
  });
  it('loads each stored save as a current-version game with its party and story', () => {
    for (const [v, text] of byVersion) {
      const g = importSave(text);
      expect(g.version, `save-v${v}`).toBe(SAVE_VERSION);
      expect(g.party.members.length, `save-v${v} party`).toBeGreaterThan(0);
      expect(Object.keys(g.story.flags).length, `save-v${v} story flags`).toBeGreaterThan(0);
    }
  });
});
