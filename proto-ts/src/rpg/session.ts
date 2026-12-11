/**
 * The running game: one GameState plus the story data, with change listeners.
 * Pure TypeScript (no DOM, no Phaser), so every rule here is unit tested in node.
 */
import { partySkills } from './character';
import { Rng } from '../rules/rng';
import { apply, choose, newState } from '../story/engine';
import type { Effect, Story } from '../story/types';
import { DEFAULT_SETTINGS, GameState, Party, SAVE_VERSION } from './types';

export type Listener = (s: GameState) => void;

export interface NewGameOpts {
  seed: number;
  party: Party;
  /** Where the field starts. */
  start?: GameState['world'];
}

/** A fresh game state for this party. Story flags and quests start at the story defaults. */
export function newGameState(story: Story, opts: NewGameOpts): GameState {
  return {
    version: SAVE_VERSION,
    seed: opts.seed >>> 0,
    rolls: 0,
    party: opts.party,
    story: newState(story, partyTags(opts.party), partySkills(opts.party)),
    world: opts.start ?? { map: 'eldoria_market', x: 10, y: 12, facing: 'up' },
    npcs: {},
    codex: [],
    tutorial: { status: 'unasked', step: 0, tipsShown: [] },
    settings: { ...DEFAULT_SETTINGS },
    log: [],
    playSeconds: 0,
    victories: {},
  };
}

/** Story party tags (party_has conditions): class:<id>, race:<id>, role:<id>, mode:<mode>. */
export function partyTags(p: Party): string[] {
  const tags = new Set<string>([`mode:${p.mode}`]);
  for (const m of p.members) {
    tags.add(`class:${m.cls}`);
    tags.add(`race:${m.race}`);
    if (m.role) tags.add(`role:${m.role}`);
  }
  return [...tags];
}

export class Session {
  private listeners = new Set<Listener>();

  constructor(
    public state: GameState,
    readonly story: Story,
  ) {}

  /** Subscribe to every change. Returns an unsubscribe function. */
  on(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Change the state, then tell every listener. */
  update(fn: (s: GameState) => void): void {
    fn(this.state);
    this.state.story.party = partyTags(this.state.party);
    this.state.story.skills = partySkills(this.state.party);
    for (const l of this.listeners) l(this.state);
  }

  /** A d20 from the run's seed. Each call uses a new roll index, so loading a save continues the same sequence. */
  d20(): number {
    const r = new Rng((this.state.seed ^ Math.imul(this.state.rolls + 1, 0x9e3779b1)) >>> 0);
    this.state.rolls += 1;
    return r.d20();
  }

  /** A seed for the next battle, derived the same way. */
  battleSeed(): number {
    const seed = (this.state.seed ^ Math.imul(this.state.rolls + 1, 0x85ebca6b)) >>> 0;
    this.state.rolls += 1;
    return seed;
  }

  get gold(): number {
    return Number(this.state.story.flags.gold ?? 0);
  }

  /** Add (or with a minus number, take) gold. Throws when the purse would go below zero. */
  addGold(n: number, why: string): void {
    if (this.gold + n < 0) throw new Error(`not enough gold: have ${this.gold}, need ${-n}`);
    this.update((s) => {
      s.story.flags.gold = this.gold + n;
      this.logLine(`${n >= 0 ? '+' : ''}${n} gp: ${why}`);
    });
  }

  /** Run story effects (from dialogue, triggers, rewards). */
  effects(effects: Effect[]): void {
    this.update((s) => apply(this.story, s.story, effects, () => this.d20()));
  }

  /** Pick a story choice option. */
  choose(choiceId: string, optionId: string): void {
    this.update((s) => {
      choose(this.story, s.story, choiceId, optionId, () => this.d20());
      this.logLine(`Choice: ${choiceId} → ${optionId}`);
    });
  }

  /** Unlock encyclopedia entries. Returns the ids that were new. */
  unlock(...ids: string[]): string[] {
    const fresh = [...new Set(ids)].filter((id) => !this.state.codex.includes(id));
    if (fresh.length) this.update((s) => s.codex.push(...fresh));
    return fresh;
  }

  logLine(text: string): void {
    this.state.log.push(text);
    if (this.state.log.length > 200) this.state.log.splice(0, this.state.log.length - 200);
  }
}
