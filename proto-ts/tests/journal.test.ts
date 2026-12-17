/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { choicesMade, logEntries, questLine, questsByStatus, standingRows, standingWord } from '../src/rpg/journal';
import { newGameState } from '../src/rpg/session';
import type { GameState } from '../src/rpg/types';
import { buildStory } from '../src/story/load';

const files = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const story = buildStory(files);
const game = (): GameState => newGameState(story, { seed: 1, party: { mode: 'custom', members: [], bag: {} } });
const quest = (id: string) => {
  const q = story.quests.find((x) => x.id === id);
  if (!q) throw new Error(`no quest ${id}`);
  return q;
};

describe('questsByStatus', () => {
  it('never shows hidden quests and lists active first', () => {
    const s = game();
    s.story.quests.theodogre_forge = 'active';
    s.story.quests.return_to_saldana = 'done';
    s.story.quests.hellforge = 'failed';
    const g = questsByStatus(story, s);
    expect(Object.keys(g)).toEqual(['active', 'available', 'done', 'failed', 'later']);
    expect(g.active.map((q) => q.id)).toEqual(['theodogre_forge']);
    expect(g.available.map((q) => q.id)).toEqual([]); // the owl egg is not in this build: it stays out while only available
    expect(g.done.map((q) => q.id)).toEqual(['return_to_saldana']);
    expect(g.failed.map((q) => q.id)).toEqual([]);
    expect(g.later.map((q) => q.id)).toEqual(['hellforge']);
    const shown = [...g.active, ...g.available, ...g.done, ...g.failed, ...g.later].map((q) => q.id);
    for (const q of story.quests) if (s.story.quests[q.id] === 'hidden') expect(shown).not.toContain(q.id);
    expect(shown).not.toContain('bad_blood');
  });
});

describe('questLine', () => {
  it('shows only the branch notes whose flag matches, without the flag id', () => {
    const s = game();
    s.story.quests.stolen_fortress = 'active';
    s.story.flags.lost_boy = 'helped';
    let line = questLine(quest('stolen_fortress'), s);
    expect(line.title).toBe('Act 2: The Stolen Fortress');
    expect(line.status).toBe('active');
    expect(line.notes).toEqual(['The party knows her by sight and finds her at once.']);
    s.story.flags.mother_clock = 2;
    line = questLine(quest('stolen_fortress'), s);
    expect(line.notes).toHaveLength(2);
    expect(line.notes[1]).toMatch(/^The goblins moved her/);
  });

  it('reads "or more" and negative numbers, and keeps general notes', () => {
    const s = game();
    expect(questLine(quest('pact_in_the_steel'), s).notes).toHaveLength(1);
    s.story.flags.saldana_favor = 3;
    expect(questLine(quest('pact_in_the_steel'), s).notes).toHaveLength(2);
    s.story.flags.veras_relation = -1;
    expect(questLine(quest('hellforge'), s).notes[0]).toMatch(/^Veras will not sell/);
    expect(questLine(quest('theodogre_forge'), s).notes).toHaveLength(2);
    expect(questLine(quest('rivals_no_more'), s).notes).toEqual([]);
  });
});

describe('choicesMade', () => {
  it('reads the Choice lines from the log, with titles when the story knows them', () => {
    const c = story.choices[0];
    const o = c.options[0];
    const rows = choicesMade(['+5 gp: loot', `Choice: ${c.id} → ${o.id}`, 'Choice: unknown_choice -> x'], story);
    expect(rows).toEqual([
      { choiceId: c.id, optionId: o.id, title: c.title, text: o.text },
      { choiceId: 'unknown_choice', optionId: 'x', title: 'Unknown Choice', text: 'x' },
    ]);
    expect(choicesMade(['Choice: a → b'])[0]).toMatchObject({ choiceId: 'a', optionId: 'b' });
  });
});

describe('standing', () => {
  it('turns standing numbers into words', () => {
    const words = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(standingWord);
    expect(words).toEqual(['hostile', 'hostile', 'cold', 'cold', 'neutral', 'warm', 'friendly', 'devoted', 'devoted']);
    expect(standingWord(0.4)).toBe('neutral');
    expect(standingWord(1.6)).toBe('friendly');
  });

  it('builds people rows, named by the lookup or from the id, sorted by name', () => {
    const s = game();
    s.npcs = {
      veras: { met: 3, standing: 1, lastPlace: 'eldoria_market', seen: [] },
      old_tom: { met: 1, standing: -3, seen: [] },
    };
    expect(standingRows(s)).toEqual([
      { id: 'old_tom', name: 'Old Tom', standing: -3, word: 'hostile', met: 1, lastPlace: undefined },
      { id: 'veras', name: 'Veras', standing: 1, word: 'warm', met: 3, lastPlace: 'eldoria_market' },
    ]);
    expect(standingRows(s, (id) => (id === 'veras' ? 'Veras the Merchant' : undefined)).map((r) => r.name)).toEqual(['Old Tom', 'Veras the Merchant']);
  });
});

describe('logEntries', () => {
  it('lists battle lines then journey lines, newest first, and marks dice lines', () => {
    const rows = logEntries(['+5 gp: loot', 'Spot d20 14 + 2 = 16 vs DC 15: success'], ['Round 1', 'Brannoc attacks: d20 17 + 5 = 22 vs AC 14, hit']);
    expect(rows.map((r) => [r.source, r.text.slice(0, 5), r.dice])).toEqual([
      ['battle', 'Brann', true],
      ['battle', 'Round', false],
      ['journey', 'Spot ', true],
      ['journey', '+5 gp', false],
    ]);
    expect(logEntries([], undefined)).toEqual([]);
  });
});
