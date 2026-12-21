/// <reference types="vite/client" />
// Leftovers from the round 3 polish pass: encyclopedia entries for every spot the field unlocks, the unused duel XP
// flag, battle tips that must not outlive a battle, and the main quest after the end screen.
import { describe, expect, it } from 'vitest';
import { entry, monsterEntryId, npcEntryId, placeEntryId } from '../src/rpg/codex';
import { suggestedParty, xpForLevel } from '../src/rpg/character';
import { endReached, endScreenDue, endSummary } from '../src/rpg/ending';
import { mainQuests, questLine } from '../src/rpg/journal';
import { newGameState, Session } from '../src/rpg/session';
import { hintGoneIn, TIPS, type TutorialEvent } from '../src/rpg/tutorial';
import { MUMMY, FIRE_BEETLE, GHOUL } from '../src/data/roster';
import { fire, fillDefaults, refreshQuests } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import { buildWorld, withWorldFlags } from '../src/world/load';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);
const session = (): Session => new Session(newGameState(story, { seed: 3, party: { mode: 'custom', members: [], bag: {} } }), story);

describe('encyclopedia covers every spot the field unlocks', () => {
  it('the forge search spot and the crypt door have place entries, and every world NPC, field map and field battle monster (the mummy too) has its entry', () => {
    const forge = entry(npcEntryId('forge_cellar'));
    const crypt = entry(npcEntryId('crypt_door'));
    expect(forge?.category).toBe('places');
    expect(crypt?.category).toBe('places');
    expect(forge?.title).toMatch(/forge/i);
    expect(crypt?.title).toMatch(/crypt/i);
    expect(forge?.locked).toBe('on-unlock');
    expect(crypt?.locked).toBe('on-unlock');
    // Talking to any world NPC unlocks real entries (its own id and its codex field).
    for (const [id, npc] of Object.entries(world.npcs)) {
      expect(entry(npcEntryId(id)), `npcEntryId(${id})`).toBeDefined();
      expect(entry(npc.codex), `${id} codex ${npc.codex}`).toBeDefined();
    }
    for (const id of Object.keys(world.maps)) expect(entry(placeEntryId(id))?.category, id).toBe('places');
    for (const m of [GHOUL, FIRE_BEETLE, MUMMY]) expect(entry(monsterEntryId(m.race))?.category, m.race).toBe('monsters');
  });
});

describe('market duel XP', () => {
  it('the duel win gives no story xp flag: heroes get XP from FIELD_BATTLES.market_duel.xpEach only', () => {
    const map = story.maps.find((m) => m.id === 'market_duel');
    const won = map?.triggers.find((t) => t.id === 'duel_won');
    expect(won).toBeDefined();
    expect(JSON.stringify(won?.do)).not.toMatch(/"xp"/);
    const s = session();
    fire(story, s.state.story, 'market_duel', 'battle_won', () => 10);
    expect(s.state.story.flags.duel_result).toBe('won');
    expect(s.state.story.flags.xp).toBe(0);
  });
});

describe('battle tips leave with the battle', () => {
  it('every battle tip is marked for battles and every field tip for the field', () => {
    for (const [ev, tip] of Object.entries(TIPS) as Array<[TutorialEvent, NonNullable<(typeof TIPS)[TutorialEvent]>]>) {
      expect(tip.where, ev).toBe(ev.startsWith('battle:') ? 'battle' : 'field');
    }
  });

  it('a hint or tip goes when the screen leaves its mode', () => {
    const tip = TIPS['battle:started']!;
    expect(hintGoneIn(tip, 'battle')).toBe(false);
    expect(hintGoneIn(tip, 'field')).toBe(true);
    expect(hintGoneIn(tip, 'title')).toBe(true);
    expect(hintGoneIn(TIPS['world:shop-opened']!, 'battle')).toBe(true);
    expect(hintGoneIn({}, 'field')).toBe(false);
    expect(hintGoneIn({}, 'title')).toBe(true);
  });
});

describe('main quest after the end screen', () => {
  const toEnd = (s: Session): void => {
    s.update((st) => {
      Object.assign(st.story.flags, { theodogre_case: 'walked_free', ford_cleared: true, crypt_door: 'later', saldana_job: 'refused' });
      refreshQuests(story, st.story);
    });
  };

  it('stays active after the ford screen, and is done after the rank D screen, with the end goal still shown', () => {
    const s = session();
    toEnd(s);
    const q = mainQuests(story, s.state)[0];
    expect(questLine(q, s.state).status).toBe('active');
    s.update((st) => endReached(s.story, st, 'ford'));
    expect(s.state.story.flags.end_shown).toBe('ford');
    expect(questLine(q, s.state).status).toBe('active');
    expect(questLine(q, s.state).goal).toMatch(/guild trials are open/);
    s.update((st) => {
      Object.assign(st.story.flags, { trials_done: 5, guild_rank: 'D' });
      refreshQuests(story, st.story);
    });
    expect(endScreenDue(s.state.story.flags)).toBe('trials');
    s.update((st) => endReached(s.story, st, 'trials'));
    const line = questLine(q, s.state);
    expect(line.status).toBe('done');
    expect(line.goal).toMatch(/rank C job for the old fortress/);
    expect(mainQuests(story, s.state).map((x) => x.id)).toEqual([q.id]);
    expect(endScreenDue(s.state.story.flags)).toBeNull();
    expect(endSummary(s.state).title).toBe('Rank D');
  });

  it('shows the crypt screen once, then rank D, and stays done through a save refill', () => {
    const s = session();
    toEnd(s);
    s.update((st) => endReached(s.story, st, 'ford'));
    s.update((st) => {
      st.story.flags.crypt_cleared = true;
    });
    expect(endScreenDue(s.state.story.flags)).toBe('crypt');
    s.update((st) => endReached(s.story, st, 'crypt'));
    expect(s.state.story.flags.end_shown).toBe('crypt');
    expect(endSummary(s.state).title).toMatch(/rest/);
    s.update((st) => {
      Object.assign(st.story.flags, { trials_done: 5, guild_rank: 'D' });
    });
    s.update((st) => endReached(s.story, st, 'trials'));
    fillDefaults(story, s.state.story);
    for (const q of mainQuests(story, s.state)) expect(s.state.story.quests[q.id]).toBe('done');
  });

  it('marks a hero who has the XP for the next level on the end screen (D-237)', () => {
    const s = session();
    toEnd(s);
    s.update((st) => {
      st.party.members = suggestedParty();
      st.party.members[0].xp = xpForLevel(st.party.members[0].level + 1);
    });
    const heroes = endSummary(s.state).heroes;
    expect(heroes.map((m) => m.levelUp)).toEqual([true, false, false, false]);
  });

  it('touches no side quest', () => {
    const s = session();
    toEnd(s);
    const before = Object.fromEntries(Object.entries(s.state.story.quests).filter(([id]) => !story.quests.find((q) => q.id === id)?.main));
    s.update((st) => endReached(s.story, st, 'trials'));
    const after = Object.fromEntries(Object.entries(s.state.story.quests).filter(([id]) => id in before));
    expect(after).toEqual(before);
  });
});
