/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { runCase, type StoryCase } from '../src/story/cases';
import { buildStory, storyTests } from '../src/story/load';
import { validate } from '../src/story/validate';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);

describe('story data', () => {
  it('has every file the game needs', () => {
    expect(Object.keys(story.flags).length).toBeGreaterThan(0);
    expect(story.choices.length).toBeGreaterThan(0);
    expect(story.maps.length).toBeGreaterThan(0);
  });

  it('passes the checker (every reference exists, every value fits its flag)', () => {
    expect(validate(story)).toEqual([]);
  });
});

describe('choice effects (story/tests)', () => {
  for (const c of storyTests(files) as StoryCase[]) {
    it(c.name, () => {
      expect(runCase(story, c)).toEqual([]);
    });
  }
});
