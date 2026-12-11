/// <reference types="vite/client" />
/**
 * Choices echo: the world reacts to the Giant Owl Egg and to camp supports.
 * 1. The main story goal points to Hesper's job once the ford is clear (and stops once the job is done).
 * 2. The end screen sums up the owl job and names the closest pair at camp.
 * 3. Tamsin, Oswin and Veras each have a line about how the owl job went.
 * 4. Camp talks make sense whichever battle came first (ford, owl roost or crypt).
 */
import { describe, expect, it } from 'vitest';
import { ensureCamp, pairKey, parseCampTalks, shortName } from '../src/rpg/camp';
import { startingBag, suggestedParty } from '../src/rpg/character';
import { endSummary } from '../src/rpg/ending';
import { newGameState, Session } from '../src/rpg/session';
import { runCase, type StoryCase } from '../src/story/cases';
import { apply, currentGoal } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import type { Quest, Value } from '../src/story/types';
import { startDialogue } from '../src/world/dialogue';
import { buildWorld, withWorldFlags } from '../src/world/load';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const campFiles = import.meta.glob('../story/camp/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);

const session = (): Session => {
  const members = suggestedParty();
  return new Session(newGameState(story, { seed: 5, party: { mode: 'custom', members, bag: startingBag(members) } }), story);
};
const set = (s: Session, flags: Record<string, Value>) => s.update((st) => apply(story, st.story, [{ set: flags }], () => 10));
const owlDone = (s: Session) => s.update((st) => apply(story, st.story, [{ quest: { giant_owl_egg: 'done' } }], () => 10));
const main = (): Quest => story.quests.find((q) => q.main)!;
const goal = (s: Session) => currentGoal(main(), s.state.story);

/** The lines an NPC says first at a place. */
const said = (s: Session, npc: string, place: string): string =>
  startDialogue(world, story, s.state, npc, place, { effects: () => {}, choose: () => {} }).node!.lines.join('\n');
/** Meet these people once, so the next talk is not the first-meeting one. */
const meet = (s: Session, place: string, ...npcs: string[]) => npcs.forEach((n) => said(s, n, place));

describe('1: the main story points to Hesper after the ford', () => {
  it('names Hesper by the notice board while Saldana waits for an answer', () => {
    const s = session();
    set(s, { theodogre_case: 'walked_free', ford_cleared: true });
    expect(s.state.story.quests.giant_owl_egg).toBe('available');
    expect(goal(s)?.id).toBe('answer_saldana');
    expect(goal(s)?.text).toMatch(/Saldana/);
    expect(goal(s)?.text).toMatch(/Hesper.*notice board/);
  });

  it('names Hesper at the end of the chapter, crypt or not', () => {
    const s = session();
    set(s, { theodogre_case: 'walked_free', ford_cleared: true, saldana_job: 'refused' });
    expect(goal(s)?.id).toBe('chapter_done');
    expect(goal(s)?.text).toMatch(/Hesper.*notice board/);
    set(s, { crypt_cleared: true });
    expect(goal(s)?.id).toBe('crypt_done');
    expect(goal(s)?.text).toMatch(/Hesper.*notice board/);
  });

  it('still names Hesper while her job is taken but not done', () => {
    const s = session();
    set(s, { theodogre_case: 'walked_free', ford_cleared: true });
    s.update((st) => apply(story, st.story, [{ quest: { giant_owl_egg: 'active' } }], () => 10));
    expect(goal(s)?.text).toMatch(/Hesper/);
  });

  it('drops Hesper once her job is done', () => {
    const s = session();
    set(s, { theodogre_case: 'walked_free', ford_cleared: true });
    owlDone(s);
    expect(goal(s)?.id).toBe('answer_saldana_after_owl');
    expect(goal(s)?.text).not.toMatch(/Hesper/);
    set(s, { saldana_job: 'agreed' });
    expect(goal(s)?.id).toBe('chapter_done_after_owl');
    expect(goal(s)?.text).not.toMatch(/Hesper/);
    set(s, { crypt_cleared: true });
    expect(goal(s)?.id).toBe('crypt_done_after_owl');
    expect(goal(s)?.text).not.toMatch(/Hesper/);
  });

  it('keeps the market goal when the ford is cleared before the market', () => {
    const s = session();
    set(s, { ford_cleared: true });
    expect(goal(s)?.id).toBe('meet_saldana');
  });

  // The lead copies these into story/tests/main-quest.yaml, so the goal coverage test in main-quest.test.ts passes.
  const CASES: StoryCase[] = [
    {
      name: "With the owl egg delivered, Saldana's job goal no longer names Hesper",
      given: { flags: { theodogre_case: 'walked_free', ford_cleared: true }, quests: { giant_owl_egg: 'done' } },
      then: { goals: { main_story: 'answer_saldana_after_owl' } },
    },
    {
      name: 'With the owl egg delivered and Saldana answered, the chapter is done',
      given: { flags: { duel_result: 'won', theodogre_case: 'witnessed', ford_cleared: true, saldana_job: 'agreed' }, quests: { giant_owl_egg: 'done' } },
      then: { goals: { main_story: 'chapter_done_after_owl' } },
    },
    {
      name: 'With the crypt cleared, the owl egg delivered and Saldana answered, the main story is done',
      given: { flags: { theodogre_case: 'walked_free', ford_cleared: true, crypt_cleared: true, saldana_job: 'refused' }, quests: { giant_owl_egg: 'done' } },
      then: { goals: { main_story: 'crypt_done_after_owl' } },
    },
  ];
  it('passes the story cases for the new goals', () => {
    for (const c of CASES) expect(runCase(story, c), c.name).toEqual([]);
  });
});

describe('2: the end screen echoes the owl job and the camp', () => {
  const owlLine = (s: Session) => endSummary(s.state).lines.find((l) => /owl|Hesper/i.test(l));
  const ended = (): Session => {
    const s = session();
    set(s, { theodogre_case: 'walked_free', ford_cleared: true, crypt_door: 'later' });
    return s;
  };

  it('says the job was not taken', () => {
    expect(owlLine(ended())).toMatch(/not taken Hesper's owl egg job/);
  });

  it('says the job is still open when taken but not done', () => {
    const s = ended();
    s.update((st) => apply(story, st.story, [{ quest: { giant_owl_egg: 'active' } }], () => 10));
    expect(owlLine(s)).toMatch(/still on the cliff/);
    set(s, { owl_egg: 'carried' });
    expect(owlLine(s)).toMatch(/carry the owl egg/);
  });

  it('spares the hen: fee and full bonus', () => {
    const s = ended();
    set(s, { owl_hen: 'lured', owl_egg: 'delivered' });
    owlDone(s);
    const l = owlLine(s)!;
    expect(l).toMatch(/lured the owl hen/);
    expect(l).toMatch(/hen still lives|fee and the full bonus/);
    expect(l).toMatch(/full bonus/);
    expect(l).not.toMatch(/Tamsin/);
  });

  it('spares the hen after a sneak, and splits the bonus with Tamsin', () => {
    const s = ended();
    set(s, { owl_hen: 'asleep', owl_egg: 'delivered', owl_tamsin: 'split' });
    owlDone(s);
    const l = owlLine(s)!;
    expect(l).toMatch(/sleeping owl hen/);
    expect(l).toMatch(/split the bonus with Tamsin/);
  });

  it('slays the hen: fee, no bonus', () => {
    const s = ended();
    set(s, { owl_hen: 'slain', owl_egg: 'delivered', owl_tamsin: 'party_first' });
    owlDone(s);
    const l = owlLine(s)!;
    expect(l).toMatch(/killed the owl hen/);
    expect(l).toMatch(/no bonus/);
    expect(l).toMatch(/beat Tamsin/);
  });

  it('names the closest pair at camp with its rank, and nothing when no pair is close', () => {
    const s = ended();
    expect(endSummary(s.state).lines.join('\n')).not.toMatch(/closest/i);
    const [a, b, c] = s.state.party.members;
    s.update((st) => {
      const camp = ensureCamp(st);
      camp.bonds[pairKey(a.id, b.id)] = 2;
      camp.bonds[pairKey(b.id, c.id)] = 4;
      camp.bonds[pairKey(a.id, c.id)] = 4;
    });
    const line = endSummary(s.state).lines.find((l) => /closest/i.test(l));
    // A tie goes to party order: a+c comes before b+c.
    expect(line).toBe(`${shortName(a)} and ${shortName(c)} grew closest at camp: support A.`);
  });

  it('puts the owl line after the ford and the camp line last', () => {
    const s = ended();
    const [a, b] = s.state.party.members;
    s.update((st) => {
      ensureCamp(st).bonds[pairKey(a.id, b.id)] = 1;
    });
    const lines = endSummary(s.state).lines;
    const ford = lines.findIndex((l) => /Gravewatch Ford/.test(l));
    const owl = lines.findIndex((l) => /owl/.test(l));
    expect(ford).toBeGreaterThanOrEqual(0);
    expect(owl).toBeGreaterThan(ford);
    expect(lines[lines.length - 1]).toMatch(/closest at camp: support C/);
  });
});

describe('3: recurring people remember the owl job', () => {
  it('Tamsin enjoys her half after a split, and only when the hen lived', () => {
    const s = session();
    set(s, { ford_cleared: true, owl_tamsin: 'split', owl_egg: 'delivered' });
    owlDone(s);
    meet(s, 'eldoria_market', 'tamsin');
    expect(said(s, 'tamsin', 'eldoria_market')).toMatch(/Half a bonus/);
    set(s, { duel_result: 'won' });
    expect(said(s, 'tamsin', 'eldoria_market')).toMatch(/Half a bonus/);
    const slain = session();
    set(slain, { ford_cleared: true, owl_tamsin: 'split', owl_hen: 'slain', owl_egg: 'delivered' });
    owlDone(slain);
    meet(slain, 'eldoria_market', 'tamsin');
    expect(said(slain, 'tamsin', 'eldoria_market')).not.toMatch(/Half a bonus/);
  });

  it('Tamsin sulks after losing the race up the cliff', () => {
    const s = session();
    set(s, { ford_cleared: true, owl_tamsin: 'party_first' });
    meet(s, 'eldoria_market', 'tamsin');
    expect(said(s, 'tamsin', 'eldoria_market')).toMatch(/beat me up that cliff/);
    expect(said(s, 'tamsin', 'eldoria_market')).not.toMatch(/Half a bonus/);
  });

  it('says nothing about the owl when the job never happened', () => {
    const s = session();
    set(s, { ford_cleared: true });
    meet(s, 'eldoria_market', 'tamsin', 'veras');
    meet(s, 'north_road', 'oswin');
    expect(said(s, 'tamsin', 'eldoria_market')).not.toMatch(/cliff|bonus/);
    expect(said(s, 'oswin', 'north_road')).not.toMatch(/owl|hen/i);
    expect(said(s, 'veras', 'eldoria_market')).not.toMatch(/owl/i);
  });

  it('Oswin prays for a slain hen, and Veras has heard about it', () => {
    const s = session();
    set(s, { ford_cleared: true, owl_hen: 'slain', theodogre_case: 'witnessed' });
    meet(s, 'north_road', 'oswin');
    expect(said(s, 'oswin', 'north_road')).toMatch(/prayer for the hen/);
    // The first talk is Veras's welcome; the second is the everyday greeting.
    expect(said(s, 'veras', 'eldoria_market')).not.toMatch(/dead owl/);
    expect(said(s, 'veras', 'eldoria_market')).toMatch(/dead owl/);
  });
});

describe('4: camp talks fit any battle order', () => {
  const sets = parseCampTalks(campFiles);
  // The ford, the owl roost and the crypt can come in more than one order, and the talk format has no conditions.
  const PLACE = /\b(ford|crypt|ghouls?|mumm(y|ies)|owls?|hen|roost|nest|dread)\b/i;

  it('has talks to check', () => {
    expect(sets.length).toBeGreaterThanOrEqual(6);
  });

  for (const t of sets) {
    it(`${t.id} names no battle or foe`, () => {
      for (const r of ['C', 'B', 'A'] as const) for (const l of t.ranks[r]) expect(l.text, `${t.id} ${r}: ${l.text}`).not.toMatch(PLACE);
    });
  }
});
