/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { runCase, type StoryCase } from '../src/story/cases';
import { buildStory, storyTests } from '../src/story/load';
import { validate } from '../src/story/validate';
import { buildWorld, withWorldFlags } from '../src/world/load';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);
/** The field's own flags (world/flags.yaml), such as ford_cleared, which the main quest reads. */
const world = buildWorld(import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>);
/** The story as the game runs it, with the field flags at their defaults. */
const played = withWorldFlags(story, world);

describe('story data', () => {
  it('has every file the game needs', () => {
    expect(Object.keys(story.flags).length).toBeGreaterThan(0);
    expect(story.choices.length).toBeGreaterThan(0);
    expect(story.maps.length).toBeGreaterThan(0);
  });

  it('passes the checker (every reference exists, every value fits its flag)', () => {
    expect(validate(story, { fieldFlags: world.flags })).toEqual([]);
  });
});

describe('choice effects (story/tests)', () => {
  for (const c of storyTests(files) as StoryCase[]) {
    it(c.name, () => {
      expect(runCase(played, c)).toEqual([]);
    });
  }
});
