/**
 * Dialogue runner. Pure TypeScript: the view (src/ui/dialogueView.ts) draws what this returns.
 * A talk starts at the first root node whose `when` holds for the story state and the NPC's memory,
 * applies effects and story choices through callbacks, and records memory (met, lastPlace, seen, standing).
 */
import { COST_PER_LEVEL } from '../rpg/respec';
import type { GameState } from '../rpg/types';
import { offered, optionsFor, test } from '../story/engine';
import type { Choice, ChoiceOption, Condition, Effect, Story, Value } from '../story/types';
import { ensureWorldFlags } from './load';
import { changeStanding, ensureMemory, memoryOf, recordMeeting } from './npcs';
import type { ChoiceFollow, DialogueCondition, DialogueNode, DialogueOption, DialogueTree, MemoryTest, Opens, World } from './types';

/** How the runner changes the game. The view passes Session methods; tests may too. */
export interface DialogueActions {
  effects(effects: Effect[]): void;
  choose(choiceId: string, optionId: string): void;
  /** Memory changed (the view calls session.update so listeners redraw). */
  changed?(): void;
}

export interface OptionView {
  index: number;
  text: string;
  /** Set when the option is an option of a story choice (story/choices.yaml). */
  choice?: { id: string; option: string; shortTerm: string; longTerm: string; hint?: string };
}

/**
 * Numbers from the game rules that dialogue text may name as {key}, so the words always match the code.
 * The world checker rejects any other {key} (besides {name} and {lastPlace}).
 */
export const TEXT_VARS: Readonly<Record<string, string>> = {
  respec_gp_per_level: String(COST_PER_LEVEL),
  respec_gp_level3: String(COST_PER_LEVEL * 3),
};

/** Fill {name}, {lastPlace} and the TEXT_VARS keys in a line. Unknown keys stay as they are. */
export function fillText(t: string, name: string, lastPlace: string): string {
  return t.replace(/\{([a-zA-Z_0-9]+)\}/g, (m, k: string) => (k === 'name' ? name : k === 'lastPlace' ? lastPlace : TEXT_VARS[k] ?? m));
}

const skillName = (id: string): string => id.split(/[_\s-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

/**
 * A short hint for a story-choice option that gives nothing away: the skill check it rolls, whether it
 * starts a fight, and what it costs. The consequences (short_term, long_term) stay hidden until the
 * player asks for them.
 */
export function choiceHint(o: ChoiceOption): string | undefined {
  const checks: string[] = [];
  let fight = false;
  let cost = 0;
  for (const e of o.effects ?? []) {
    if ('check' in e) checks.push(`${skillName(e.check.skill)} check, DC ${e.check.dc}`);
    else if ('battle' in e) fight = true;
    else if ('add' in e && typeof e.add.gold === 'number' && e.add.gold < 0) cost += -e.add.gold;
  }
  const parts = [...checks, ...(fight ? ['Starts a fight'] : []), ...(cost ? [`Costs ${cost} gp`] : [])];
  return parts.length ? parts.join(' · ') : undefined;
}

export interface NodeView {
  id: string;
  speaker: string;
  lines: string[];
  options: OptionView[];
  /** Title of the story choice offered here, if any. */
  choiceTitle?: string;
}

/** What the talk remembered when it started. met and lastPlace conditions read these. */
interface Before {
  met: number;
  lastPlace?: string;
}

interface Ctx {
  world: World;
  story: Story;
  state: GameState;
  npc: string;
  tree: DialogueTree;
  place: string;
  before: Before;
}

type Picked =
  | { kind: 'plain'; opt: DialogueOption; idx: number }
  | { kind: 'choice'; choice: Choice; option: string }
  | { kind: 'bye' };

/** The dialogue tree id for an NPC on a map (the placement may name another tree). */
export function treeFor(world: World, npcId: string, mapId?: string): DialogueTree {
  const placement = mapId ? world.maps[mapId]?.npcs.find((n) => n.npc === npcId) : undefined;
  const tree = world.dialogues[placement?.dialogue ?? npcId];
  if (!tree) throw new Error(`no dialogue for "${npcId}"`);
  return tree;
}

const fits = (v: Value | undefined, t: MemoryTest): boolean => {
  if (t.is !== undefined && v !== t.is) return false;
  if (t.not !== undefined && v === t.not) return false;
  if (t.gte !== undefined && !(typeof v === 'number' && v >= t.gte)) return false;
  if (t.lte !== undefined && !(typeof v === 'number' && v <= t.lte)) return false;
  if (t.in !== undefined && !t.in.includes(v as Value)) return false;
  return true;
};

function holds(c: DialogueCondition | undefined, ctx: Ctx): boolean {
  if (!c) return true;
  if ('all' in c) return c.all.every((x) => holds(x, ctx));
  if ('any' in c) return c.any.some((x) => holds(x, ctx));
  if ('none' in c) return !c.none.some((x) => holds(x, ctx));
  if ('memory' in c) {
    const m = memoryOf(ctx.state, ctx.npc);
    const v = c.memory === 'met' ? ctx.before.met : c.memory === 'lastPlace' ? ctx.before.lastPlace : m.standing;
    return fits(v, c);
  }
  if ('seen' in c) return memoryOf(ctx.state, ctx.npc).seen.includes(c.seen);
  if ('here' in c) return ctx.place === c.here;
  return test(c as Condition, ctx.state.story);
}

function pickRoot(ctx: Ctx): DialogueNode | undefined {
  const seen = memoryOf(ctx.state, ctx.npc).seen;
  return ctx.tree.nodes.find((n) => n.root && !(n.once && seen.includes(n.id)) && holds(n.when, ctx));
}

function ctxFor(world: World, story: Story, state: GameState, npcId: string, place: string): Ctx {
  const m = memoryOf(state, npcId);
  return { world, story, state, npc: npcId, tree: treeFor(world, npcId, place), place, before: { met: m.met, lastPlace: m.lastPlace } };
}

/**
 * True when the NPC has something new to say (the "!" over its head): the talk would start at a
 * node the party has not seen, or offer a story choice.
 */
export function hasNews(world: World, story: Story, state: GameState, npcId: string, place: string): boolean {
  const ctx = ctxFor(world, story, state, npcId, place);
  const root = pickRoot(ctx);
  if (!root) return false;
  if (root.choice) {
    const c = story.choices.find((x) => x.id === root.choice);
    if (c && offered(c, state.story)) return true;
  }
  return !memoryOf(state, npcId).seen.includes(root.id);
}

export class DialogueRun {
  /** The node on screen, or null when the talk is over. */
  node: NodeView | null = null;
  /** Views to open now that the talk ended (a shop, the respec shrine). */
  opens: Opens | undefined;
  /** Node ids shown in this talk, in order. */
  readonly path: string[] = [];
  private ctx: Ctx;
  private picks: Picked[] = [];

  constructor(world: World, story: Story, state: GameState, npcId: string, place: string, private act: DialogueActions) {
    ensureWorldFlags(state.story, world);
    this.ctx = ctxFor(world, story, state, npcId, place);
    const root = pickRoot(this.ctx);
    if (!root) throw new Error(`no root node of "${this.ctx.tree.id}" fits now (add a root with no when)`);
    this.ctx.before = recordMeeting(state, npcId, place);
    this.enter(root);
  }

  get done(): boolean {
    return this.node === null;
  }

  get npc(): string {
    return this.ctx.npc;
  }

  /** Pick option `index` of the current node. */
  choose(index: number): NodeView | null {
    if (!this.node) throw new Error('the talk is over');
    const picked = this.picks[index];
    if (!picked) throw new Error(`no option ${index} (there are ${this.picks.length})`);
    const ctx = this.ctx;
    const node = ctx.tree.nodes.find((n) => n.id === this.node!.id)!;
    let follow: ChoiceFollow;
    if (picked.kind === 'bye') follow = { end: true };
    else if (picked.kind === 'choice') {
      this.act.choose(picked.choice.id, picked.option);
      follow = node.after?.[picked.option] ?? node.after?._ ?? { end: true };
    } else {
      follow = picked.opt;
      if (picked.opt.once) ensureMemory(ctx.state, ctx.npc).seen.push(`${node.id}.${picked.opt.id ?? picked.idx}`);
    }
    if (follow.effects?.length) this.act.effects(follow.effects);
    if (follow.standing) changeStanding(ctx.state, ctx.npc, follow.standing);
    if (follow.opens) this.opens = { ...follow.opens };
    const next = !follow.opens && !follow.end && follow.goto ? ctx.tree.nodes.find((n) => n.id === follow.goto) : undefined;
    if (follow.goto && !follow.opens && !follow.end && !next) throw new Error(`dialogue ${ctx.tree.id}: no node "${follow.goto}"`);
    if (next) this.enter(next);
    else this.node = null;
    this.act.changed?.();
    return this.node;
  }

  /** Close the talk early (the player tapped away). */
  end(): void {
    this.node = null;
  }

  private enter(node: DialogueNode): void {
    const ctx = this.ctx;
    const mem = ensureMemory(ctx.state, ctx.npc);
    const firstTime = !mem.seen.includes(node.id);
    if (firstTime) mem.seen.push(node.id);
    this.path.push(node.id);
    const name = ctx.world.npcs[ctx.npc]?.name ?? ctx.npc;
    const last = ctx.before.lastPlace ? ctx.world.maps[ctx.before.lastPlace]?.title ?? ctx.before.lastPlace : 'the road';
    const fill = (t: string) => fillText(t, name, last);
    const lines: string[] = [];
    for (const l of node.lines) {
      if (typeof l === 'string') lines.push(fill(l));
      else if ((!l.once || firstTime) && holds(l.when, ctx)) lines.push(fill(l.text));
    }
    this.picks = [];
    const options: OptionView[] = [];
    let choiceTitle: string | undefined;
    if (node.choice) {
      const choice = ctx.story.choices.find((c) => c.id === node.choice);
      if (choice && offered(choice, ctx.state.story)) {
        choiceTitle = choice.title;
        for (const o of optionsFor(choice, ctx.state.story)) {
          options.push({ index: options.length, text: o.text, choice: { id: choice.id, option: o.id, shortTerm: o.short_term, longTerm: o.long_term, hint: choiceHint(o) } });
          this.picks.push({ kind: 'choice', choice, option: o.id });
        }
      }
    }
    (node.options ?? []).forEach((o, i) => {
      if (o.once && mem.seen.includes(`${node.id}.${o.id ?? i}`)) return;
      if (!holds(o.when, ctx)) return;
      options.push({ index: options.length, text: fill(o.text) });
      this.picks.push({ kind: 'plain', opt: o, idx: i });
    });
    if (!options.length) {
      options.push({ index: 0, text: 'Goodbye.' });
      this.picks.push({ kind: 'bye' });
    }
    this.node = { id: node.id, speaker: name, lines, options, choiceTitle };
  }
}

/** Start a talk with an NPC on a map. */
export function startDialogue(world: World, story: Story, state: GameState, npcId: string, place: string, act: DialogueActions): DialogueRun {
  return new DialogueRun(world, story, state, npcId, place, act);
}
