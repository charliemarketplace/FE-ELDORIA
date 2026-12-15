/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { newGameState, Session } from '../src/rpg/session';
import type { PartyMode } from '../src/rpg/types';
import { buildStory } from '../src/story/load';
import { choiceHint, DialogueRun, hasNews, startDialogue } from '../src/world/dialogue';
import { SHRINE } from '../src/rpg/respec';
import { buildWorld, ensureWorldFlags, withWorldFlags } from '../src/world/load';
import { changeStanding, memoryOf } from '../src/world/npcs';

const storyFiles = import.meta.glob('../story/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const worldFiles = import.meta.glob('../world/**/*.yaml', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const world = buildWorld(worldFiles);
const story = withWorldFlags(buildStory(storyFiles), world);

const session = (mode: PartyMode = 'custom'): Session =>
  new Session(newGameState(story, { seed: 11, party: { mode, members: [], bag: {} } }), story);

const actions = (s: Session) => ({
  effects: (e: Parameters<Session['effects']>[0]) => s.effects(e),
  choose: (c: string, o: string) => s.choose(c, o),
  changed: () => s.update(() => {}),
});

const talk = (s: Session, npc: string, place: string): DialogueRun => startDialogue(world, story, s.state, npc, place, actions(s));

/** Talk and pick options by the start of their text. Returns the run and every node id shown. */
function play(s: Session, npc: string, place: string, picks: string[]): DialogueRun {
  const run = talk(s, npc, place);
  for (const p of picks) {
    const opt = run.node?.options.find((o) => o.text.startsWith(p));
    if (!opt) throw new Error(`no option "${p}" in ${run.node?.id}: ${run.node?.options.map((o) => o.text).join(' | ')}`);
    run.choose(opt.index);
  }
  return run;
}

describe('dialogue golden runs', () => {
  it('a fixed list of picks gives fixed flags and memory, and the same picks on a fresh game give the same result', () => {
    const s = session();
    // Veras first, then Saldana for the second-witness choice, then Veras again.
    const a = play(s, 'veras', 'eldoria_market', ['Any trouble', "We'll talk"]);
    expect(a.path).toEqual(['market_first', 'smith_talk']);
    expect(a.done).toBe(true);
    const b = play(s, 'saldana', 'eldoria_market', ['Stand as the second witness', 'Go on']);
    expect(b.path).toEqual(['dispute', 'witness_after']);
    const c = play(s, 'veras', 'eldoria_market', ['Goodbye']);
    expect(c.path).toEqual(['market_hello']);
    const f = s.state.story.flags;
    expect({ case: f.theodogre_case, favor: f.saldana_favor, veras: f.veras_relation, gold: f.gold }).toEqual({ case: 'witnessed', favor: 1, veras: 0, gold: 150 });
    expect(s.state.story.cutscenes).toEqual(['zone_of_truth']);
    expect(s.state.npcs).toEqual({
      veras: { met: 2, standing: 1, lastPlace: 'eldoria_market', seen: ['market_first', 'smith_talk', 'market_hello'] },
      saldana: { met: 1, standing: 1, lastPlace: 'eldoria_market', seen: ['dispute', 'witness_after'] },
    });
    expect(s.state.log).toContain('Choice: market_dispute → second_witness');

    const run = () => {
      const s = session();
      play(s, 'lost_boy', 'eldoria_market', ['Ask around', "We'll try"]);
      play(s, 'oswin', 'north_road', ['Restless how', "We'll be careful"]);
      return { flags: s.state.story.flags, npcs: s.state.npcs, rolls: s.state.rolls };
    };
    expect(run()).toEqual(run());
    expect(run().npcs.oswin).toEqual({ met: 1, standing: 1, lastPlace: 'north_road', seen: ['road_first', 'ghouls'] });
  });

  it('a node with no options gets a Goodbye, and the talk ends', () => {
    const s = session();
    const run = play(s, 'theodogre', 'eldoria_market', ['Why does your forge']);
    expect(run.node?.id).toBe('sulfur');
    expect(run.node?.options.map((o) => o.text)).toEqual(['Goodbye.']);
    run.choose(0);
    expect(run.done).toBe(true);
    expect(memoryOf(s.state, 'theodogre').standing).toBe(-1);
    expect(() => run.choose(0)).toThrow(/over/);
  });
});

describe('story choices in conversation', () => {
  it('market_dispute through Saldana: second witness matches story/tests', () => {
    const s = session();
    const run = talk(s, 'saldana', 'eldoria_market');
    expect(run.node?.choiceTitle).toBe("Who's to judge?");
    expect(run.node?.options.map((o) => o.choice?.option ?? o.text)).toEqual(['second_witness', 'investigate', 'stay_out', 'Let us think about it.']);
    expect(run.node?.options[0].choice?.longTerm).toMatch(/Saldana sees the party/);
    run.choose(0);
    expect(s.state.story.flags).toMatchObject({ theodogre_case: 'witnessed', saldana_favor: 1 });
    expect(s.state.story.cutscenes).toEqual(['zone_of_truth']);
  });

  it('market_dispute: investigate, find evidence, then present it', () => {
    const s = session();
    play(s, 'saldana', 'eldoria_market', ['Ask Saldana for until sundown']);
    expect(s.state.story.flags).toMatchObject({ theodogre_case: 'investigating', mother_clock: 1 });
    expect(s.state.story.quests.theodogre_forge).toBe('active');
    let run = talk(s, 'saldana', 'eldoria_market');
    expect(run.node?.lines).toContain('You asked for time. Has your search found anything?');
    expect(run.node?.options.map((o) => o.choice?.option ?? o.text)).toEqual(['second_witness', 'stay_out', 'Let us think about it.']);
    run.choose(2);
    s.effects([{ quest: { theodogre_forge: 'done' } }]);
    expect(s.state.story.flags.theodogre_evidence).toBe(true);
    run = play(s, 'saldana', 'eldoria_market', ['Show Saldana']);
    expect(s.state.story.flags).toMatchObject({ theodogre_case: 'witnessed', saldana_favor: 2 });
    expect(memoryOf(s.state, 'saldana').standing).toBe(2);
  });

  it('market_dispute: walking away matches story/tests, and the duel terms queue the battle', () => {
    const s = session();
    play(s, 'saldana', 'eldoria_market', ['Walk away']);
    expect(s.state.story.flags).toMatchObject({ theodogre_case: 'walked_free', devil_forge_active: true, veras_relation: -1 });
    expect(memoryOf(s.state, 'saldana').standing).toBe(-1);

    const t = session();
    play(t, 'saldana', 'eldoria_market', ['Stand as', 'Go on']);
    const duel = play(t, 'saldana', 'eldoria_market', ['Bet 100 coins']);
    expect(duel.done).toBe(true);
    expect(t.state.story.battles).toEqual(['market_duel']);
    expect(t.state.story.flags.duel_wager).toBe(100);
  });

  it('lost_boy through the boy: help, ignore and rush match story/tests', () => {
    const help = session();
    play(help, 'lost_boy', 'eldoria_market', ['Ask around']);
    expect(help.state.story.flags.lost_boy).toBe('helped');
    expect(help.state.story.quests.stolen_fortress).toBe('hidden');
    expect(memoryOf(help.state, 'lost_boy').standing).toBe(2);
    expect(talk(help, 'lost_boy', 'eldoria_market').node?.id).toBe('helped');

    const rush = session();
    play(rush, 'lost_boy', 'eldoria_market', ['Promise to find her today']);
    expect(rush.state.story.flags).toMatchObject({ lost_boy: 'rushed', guild_standing: -2, saldana_favor: -1 });
    expect(rush.state.story.quests.stolen_fortress).toBe('active');
    expect(talk(rush, 'saldana', 'eldoria_market').node?.id).toBe('dispute');

    const ignore = session();
    const r = play(ignore, 'lost_boy', 'eldoria_market', ['Shrug']);
    expect(r.node?.id).toBe('ignored_now');
    expect(ignore.state.story.flags.lost_boy).toBe('ignored');
    expect(talk(ignore, 'lost_boy', 'eldoria_market').node?.lines[0]).toMatch(/turns away/);
  });

  it('Veras buys the axe through axe_sale', () => {
    const s = session();
    s.update((st) => { st.story.flags.theodogre_axe = 'held'; });
    const run = play(s, 'veras', 'eldoria_market', ['Take Veras']);
    expect(run.done).toBe(true);
    expect(s.state.story.flags).toMatchObject({ theodogre_axe: 'sold', gold: 275, veras_relation: 1 });
  });
});

describe('recurring NPCs remember the party', () => {
  const atCamp = (s: Session) => {
    s.update((st) => { st.story.flags.ford_cleared = true; });
    return talk(s, 'veras', 'gravewatch_approach');
  };

  it('Veras at the ford camp: never met', () => {
    const run = atCamp(session());
    expect(run.node?.id).toBe('camp_never_met');
  });

  it('Veras at the ford camp: helped in the market, then a high standing adds a line', () => {
    const s = session();
    play(s, 'veras', 'eldoria_market', ['Goodbye']);
    play(s, 'saldana', 'eldoria_market', ['Stand as', 'Go on']);
    let run = atCamp(s);
    expect(run.node?.id).toBe('camp_helped');
    expect(run.node?.lines.some((l) => l.includes('tea is free'))).toBe(false);
    run.choose(run.node!.options.findIndex((o) => o.text.startsWith('Thanks')));
    changeStanding(s.state, 'veras', 1);
    run = atCamp(s);
    expect(run.node?.lines.some((l) => l.includes('tea is free'))).toBe(true);
  });

  it('Veras at the ford camp: walked away, with a one-time apology', () => {
    const s = session();
    play(s, 'veras', 'eldoria_market', ['Goodbye']);
    play(s, 'saldana', 'eldoria_market', ['Walk away']);
    const run = atCamp(s);
    expect(run.node?.id).toBe('camp_walked');
    run.choose(run.node!.options.findIndex((o) => o.text.startsWith('We should have')));
    expect(run.node?.id).toBe('camp_sorry');
    expect(memoryOf(s.state, 'veras').standing).toBe(1);
    const again = atCamp(s);
    expect(again.node?.options.some((o) => o.text.startsWith('We should have'))).toBe(false);
  });

  it('Veras in the market remembers the ford camp', () => {
    const s = session();
    atCamp(s).choose(1);
    expect(talk(s, 'veras', 'eldoria_market').node?.id).toBe('market_back_from_ford');
  });

  it('Veras opens the shop through the hooks', () => {
    const s = session();
    const run = play(s, 'veras', 'eldoria_market', ['Show us your wares']);
    expect(run.done).toBe(true);
    expect(run.opens).toEqual({ shop: 'veras_wares' });
  });

  it('Oswin changes his lines when the ford (another map) is cleared, and blesses a friend once', () => {
    const s = session();
    play(s, 'oswin', 'north_road', ['Restless how', "We'll be careful"]);
    expect(talk(s, 'oswin', 'gravewatch_approach').node?.id).toBe('ford_before_known');
    s.update((st) => { st.story.flags.ford_cleared = true; });
    expect(talk(s, 'oswin', 'north_road').node?.id).toBe('road_after_ford');
    const at = talk(s, 'oswin', 'gravewatch_approach');
    expect(at.node?.id).toBe('ford_after');
    expect(at.node?.options.some((o) => o.text.startsWith('Will you bless'))).toBe(false);
    changeStanding(s.state, 'oswin', 1);
    const coins = Number(s.state.story.flags.rest_coins);
    const b = play(s, 'oswin', 'gravewatch_approach', ['Will you bless']);
    expect(b.node?.id).toBe('blessed');
    expect(s.state.story.flags.rest_coins).toBe(coins + 1);
    expect(talk(s, 'oswin', 'gravewatch_approach').node?.options.some((o) => o.text.startsWith('Will you bless'))).toBe(false);
  });

  it('Oswin fills in where you last met', () => {
    const s = session();
    s.update((st) => { st.story.flags.ford_cleared = true; });
    talk(s, 'oswin', 'gravewatch_approach').choose(0);
    const run = talk(s, 'oswin', 'north_road');
    expect(run.node?.lines).toContain('We last spoke at Gravewatch Approach. You kept your word to the dead.');
  });

  it('Tamsin on the road remembers the market, and turns hostile after a death duel', () => {
    const s = session('custom');
    expect(talk(s, 'tamsin', 'north_road').node?.id).toBe('road_first');
    const t = session('custom');
    play(t, 'tamsin', 'eldoria_market', ['Nice sash']);
    expect(talk(t, 'tamsin', 'north_road').node?.id).toBe('road_followed');
    t.update((st) => { st.story.flags.haterades_attitude = 'hostile'; });
    expect(talk(t, 'tamsin', 'eldoria_market').node?.id).toBe('hostile');
  });

  it('Gorza warms up with standing', () => {
    const s = session('custom');
    play(s, 'gorza', 'eldoria_market', ['Enjoy your lunch']);
    const run = talk(s, 'gorza', 'eldoria_market');
    expect(run.node?.lines).toEqual(["You again. I'm still eating.", "You're okay. For a small party."]);
  });
});

describe('Oriel at the Stillwater Font', () => {
  it('stands next to the font in the market, and the font has the respec shrine name and a label', () => {
    const m = world.maps.eldoria_market;
    const font = m.objects.find((o) => o.kind === 'shrine')!;
    expect(font.name).toBe(SHRINE.name);
    expect(font.label).toBe(true);
    const oriel = m.npcs.find((n) => n.npc === 'oriel')!;
    expect(Math.abs(oriel.x - font.x) + Math.abs(oriel.y - font.y)).toBe(1);
    expect(world.npcs.oriel.name).toBe(SHRINE.keeper);
  });

  it('explains the rebuild on the first talk and opens the respec view', () => {
    const s = session();
    const run = talk(s, 'oriel', 'eldoria_market');
    expect(run.node?.id).toBe('first');
    expect(run.node?.lines.join(' ')).toMatch(/gold/);
    const opt = run.node!.options.find((o) => o.text.startsWith('Rebuild'))!;
    run.choose(opt.index);
    expect(run.done).toBe(true);
    expect(run.opens).toEqual({ respec: 'shrine' });
    expect(talk(s, 'oriel', 'eldoria_market').node?.id).toBe('hello');
  });

  it('can explain the price, then still open the view', () => {
    const s = session();
    const run = play(s, 'oriel', 'eldoria_market', ['What does it cost', 'Rebuild']);
    expect(run.path).toEqual(['first', 'cost']);
    expect(run.opens).toEqual({ respec: 'shrine' });
  });
});

describe('choice hints', () => {
  const opt = (choice: string, option: string) => story.choices.find((c) => c.id === choice)!.options.find((o) => o.id === option)!;

  it('names checks, fights and costs, and never the long-term outcome', () => {
    expect(choiceHint(opt('axe_sale', 'appraise'))).toBe('Appraise check, DC 15');
    expect(choiceHint(opt('duel_terms', 'match_wager'))).toBe('Starts a fight');
    expect(choiceHint(opt('market_dispute', 'stay_out'))).toBeUndefined();
    expect(choiceHint({ id: 'x', text: 'x', short_term: '', long_term: '', effects: [{ add: { gold: -50 } }] })).toBe('Costs 50 gp');
    expect(choiceHint({ id: 'x', text: 'x', short_term: '', long_term: '', effects: [{ add: { gold: -50 } }, { battle: 'b' }, { check: { skill: 'sense_motive', dc: 12, on_success: [], on_fail: [] } }] })).toBe('Sense Motive check, DC 12 · Starts a fight · Costs 50 gp');
  });

  it('comes with the choice options of a talk', () => {
    const s = session();
    s.update((st) => { st.story.flags.theodogre_axe = 'held'; });
    const node = startDialogue(world, story, s.state, 'veras', 'eldoria_market', actions(s)).node!;
    const appraise = node.options.find((o) => o.choice?.option === 'appraise');
    expect(appraise?.choice?.hint).toBe('Appraise check, DC 15');
  });
});

describe('memory helpers', () => {
  it('clamps standing to -3..3', () => {
    const s = session();
    expect(changeStanding(s.state, 'veras', 10)).toBe(3);
    expect(changeStanding(s.state, 'veras', -10)).toBe(-3);
  });

  it('shows "!" for new things to say, and not after the talk', () => {
    const s = session();
    expect(hasNews(world, story, s.state, 'theodogre', 'eldoria_market')).toBe(true);
    play(s, 'theodogre', 'eldoria_market', ['Good day']);
    expect(hasNews(world, story, s.state, 'theodogre', 'eldoria_market')).toBe(true); // first visit was 'first', now 'hello'
    play(s, 'theodogre', 'eldoria_market', ['Goodbye']);
    expect(hasNews(world, story, s.state, 'theodogre', 'eldoria_market')).toBe(false);
    expect(hasNews(world, story, s.state, 'saldana', 'eldoria_market')).toBe(true);
  });

  it('adds missing field flags to an old save before a talk', () => {
    const s = session();
    delete s.state.story.flags.ford_cleared;
    ensureWorldFlags(s.state.story, world);
    expect(s.state.story.flags.ford_cleared).toBe(false);
  });
});
