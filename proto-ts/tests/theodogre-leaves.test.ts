/// <reference types="vite/client" />
/**
 * Theodogre leaves the market after the bet fight (D-328). Win or lose, the truth about his forge is out, so his stall
 * is empty. When the party lets him walk free there is no fight, and he stays. The story goes on in each case:
 * Saldana offers her job once the fight is over.
 */
import { describe, expect, it } from 'vitest';
import { newGameState, Session } from '../src/rpg/session';
import { startingBag, suggestedParty } from '../src/rpg/character';
import { apply, fire } from '../src/story/engine';
import { buildStory } from '../src/story/load';
import { startDialogue } from '../src/world/dialogue';
import { activeNpcs } from '../src/world/field';
import { buildWorld, withWorldFlags } from '../src/world/load';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);

const session = (): Session => {
  const members = suggestedParty();
  return new Session(newGameState(story, { seed: 5, party: { mode: 'custom', members, bag: startingBag(members) } }), story);
};
const theodogreHere = (s: Session) => activeNpcs(world.maps.eldoria_market, s.state.story).some((n) => n.npc === 'theodogre');
const acts = (s: Session) => ({
  effects: (e: Parameters<typeof apply>[2]) => s.update((st) => apply(story, st.story, e, () => 10)),
  choose: () => undefined,
});

describe('Theodogre after the bet fight', () => {
  it('stands at his stall before the fight', () => {
    const s = session();
    expect(theodogreHere(s)).toBe(true);
    s.update((st) => Object.assign(st.story.flags, { theodogre_case: 'witnessed' }));
    expect(theodogreHere(s)).toBe(true);
  });

  for (const won of [true, false]) {
    it(`is gone from the market after the party ${won ? 'wins' : 'loses'} the bet, and Saldana offers her job`, () => {
      const s = session();
      s.update((st) => Object.assign(st.story.flags, { theodogre_case: 'witnessed', duel_wager: 100 }));
      s.update((st) => { fire(story, st.story, 'market_duel', won ? 'battle_won' : 'battle_lost', () => 10); });
      expect(s.state.story.flags.duel_result).toBe(won ? 'won' : 'lost');
      expect(theodogreHere(s)).toBe(false);
      const saldana = startDialogue(world, story, s.state, 'saldana', 'eldoria_market', acts(s)).node!;
      expect(saldana.id).toBe('job');
    });
  }

  it('stays at his stall when the party lets him walk free, since there was no fight', () => {
    const s = session();
    s.update((st) => Object.assign(st.story.flags, { theodogre_case: 'walked_free' }));
    expect(theodogreHere(s)).toBe(true);
  });
});
