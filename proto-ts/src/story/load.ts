import { parse } from 'yaml';
import type { Choice, Cutscene, FlagDef, Quest, Story, StoryMap } from './types';

/**
 * Builds the story from raw YAML texts, keyed by file path.
 * Paths ending in flags.yaml, choices.yaml and quests.yaml hold those lists;
 * files under cutscenes/ and maps/ hold one cutscene or one map each.
 * Files under tests/ are skipped here.
 */
export function buildStory(files: Record<string, string>): Story {
  const story: Story = { flags: {}, choices: [], quests: [], cutscenes: [], maps: [] };
  for (const [path, text] of Object.entries(files)) {
    const p = path.replace(/\\/g, '/');
    if (p.includes('/tests/')) continue;
    const doc = parse(text);
    if (p.endsWith('/flags.yaml')) Object.assign(story.flags, doc.flags as Record<string, FlagDef>);
    else if (p.endsWith('/choices.yaml')) story.choices.push(...(doc.choices as Choice[]));
    else if (p.endsWith('/quests.yaml')) story.quests.push(...(doc.quests as Quest[]));
    else if (p.includes('/cutscenes/')) story.cutscenes.push(doc as Cutscene);
    else if (p.includes('/maps/')) story.maps.push(doc as StoryMap);
  }
  return story;
}

/** The given/when/then cases from the files under tests/. */
export function storyTests(files: Record<string, string>): unknown[] {
  const out: unknown[] = [];
  for (const [path, text] of Object.entries(files)) {
    if (path.replace(/\\/g, '/').includes('/tests/')) out.push(...((parse(text).tests as unknown[]) ?? []));
  }
  return out;
}
