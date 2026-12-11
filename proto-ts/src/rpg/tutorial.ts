/**
 * Optional tutorial and one-time tips. A pure step machine over GameState.tutorial (src/rpg/types.ts).
 * No DOM: src/ui/tutorialView.ts shows the hints. Every function changes the TutorialState it is given,
 * so call them inside Session.update(), for example:
 *   let hint = null; session.update((s) => { hint = onEvent(s.tutorial, 'battle:moved'); });
 */
import type { Settings, TutorialState } from './types';

/** Things the game reports to the tutorial. The view layer and the battle scene fire these. */
export type TutorialEvent =
  | 'world:moved'
  | 'world:talked'
  | 'menu:opened'
  | 'codex:opened'
  | 'battle:started'
  | 'battle:previewed'
  | 'battle:moved'
  | 'battle:aoo-warned'
  | 'battle:attacked'
  | 'battle:turn-ended'
  | 'battle:won'
  // Tip-only events: the tutorial does not wait for these, but each has a one-time tip.
  | 'battle:flanking'
  | 'battle:crit-threat'
  | 'battle:concealment-miss'
  | 'battle:paralyzed'
  | 'battle:prone'
  | 'battle:fire'
  | 'battle:double-move'
  | 'battle:undo'
  | 'world:shop-opened'
  | 'world:saved';

export interface TutorialStep {
  id: string;
  /** The step is done when this event happens. */
  waitFor: TutorialEvent;
  /** What the hint banner says while the game waits for the event. One or two sentences. */
  text: string;
  /** Codex entry for the "Learn more" button. */
  codex?: string;
  /** The player may never trigger this one: the next step's event also passes it. */
  optional?: boolean;
}

export interface Hint {
  id: string;
  text: string;
  codex?: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  { id: 'walk', waitFor: 'world:moved', text: 'Tap a spot on the ground to walk there.' },
  { id: 'talk', waitFor: 'world:talked', text: 'Walk up to someone and tap them to talk.' },
  { id: 'menu', waitFor: 'menu:opened', text: 'Open the menu. Your party, bag, settings and saves are there.', codex: 'control.menu' },
  { id: 'codex', waitFor: 'codex:opened', text: 'Open the Encyclopedia from the menu. It explains every rule in plain words.', codex: 'control.codex' },
  { id: 'to-battle', waitFor: 'battle:started', text: 'That is the town. Follow the story or take a guild job to reach your first fight.' },
  { id: 'preview', waitFor: 'battle:previewed', text: 'Blue squares show where your hero can move. Tap one to preview the move.', codex: 'control.preview' },
  { id: 'move', waitFor: 'battle:moved', text: 'Nothing has moved yet. Tap the same square again, or press Confirm, to go.', codex: 'control.preview' },
  {
    id: 'aoo',
    waitFor: 'battle:aoo-warned',
    optional: true,
    text: 'A red edge marks a square a foe threatens. Leave it and the foe gets a free swing, so watch for orange flags on your preview.',
    codex: 'rule.aoo',
  },
  { id: 'attack', waitFor: 'battle:attacked', text: 'Tap a red foe to see your chance to hit, then tap again or press Confirm to attack.', codex: 'rule.attack-roll' },
  { id: 'end-turn', waitFor: 'battle:turn-ended', text: 'Each turn has a move action and a standard action. Press End turn when you are done.', codex: 'action.turn' },
  { id: 'win', waitFor: 'battle:won', text: 'Defeat every foe to win. Stand on opposite sides of a foe with an ally for +2 to hit.', codex: 'rule.flanking' },
];

export const TUTORIAL_DONE: Hint = {
  id: 'done',
  text: 'Tutorial complete. The Encyclopedia in the menu has the rest.',
  codex: 'control.codex',
};

/** One-time tips, shown the first time an event happens when Settings.tips is on. */
export const TIPS: Partial<Record<TutorialEvent, Hint>> = {
  'battle:started': { id: 'tip-zoom', text: 'Pinch or use + and - to zoom. Tap a hero or foe to see its details.', codex: 'control.zoom' },
  'battle:aoo-warned': { id: 'tip-aoo', text: 'Orange flags: this move gives a foe a free attack. A 5-foot step never does.', codex: 'rule.aoo' },
  'battle:flanking': { id: 'tip-flank', text: 'Flanking! An ally on the far side of this foe gives you +2 to hit.', codex: 'rule.flanking' },
  'battle:crit-threat': { id: 'tip-crit', text: 'A threat! A second roll decides if this is a critical hit.', codex: 'rule.critical-hit' },
  'battle:concealment-miss': { id: 'tip-conceal', text: 'The leaves hid the target: undergrowth gives a 20% miss chance.', codex: 'rule.concealment' },
  'battle:paralyzed': { id: 'tip-paralyzed', text: 'Paralyzed heroes cannot act and are easy to hit. Guard them until it wears off.', codex: 'condition.paralyzed' },
  'battle:prone': { id: 'tip-prone', text: 'A prone hero must stand up (a move action) before moving, and standing provokes.', codex: 'condition.prone' },
  'battle:fire': { id: 'tip-fire', text: 'Fire spreads to dry squares next to it. Do not stand in the flames.', codex: 'house.fire' },
  'battle:double-move': { id: 'tip-double', text: 'Light blue squares are a double move: you go farther but cannot attack.', codex: 'action.double-move' },
  'battle:undo': { id: 'tip-undo', text: 'Undo works until a die is rolled.', codex: 'control.undo' },
  'world:shop-opened': { id: 'tip-shop', text: 'Prices depend on who likes you. Friends of the merchant pay less.', codex: 'place.market' },
  'world:saved': { id: 'tip-save', text: 'Loading a save continues the same dice, so a reload will not change a roll.', codex: 'control.saving' },
};

const stepHint = (i: number): Hint => {
  const s = TUTORIAL_STEPS[i];
  return { id: s.id, text: s.text, codex: s.codex };
};

/** The player chose "Show me". Returns the first hint, or null if the tutorial already ran or was skipped. */
export function startTutorial(t: TutorialState): Hint | null {
  if (t.status === 'done' || t.status === 'active') return t.status === 'active' ? currentHint(t) : null;
  t.status = 'active';
  t.step = 0;
  return stepHint(0);
}

/** The player chose "I know d20 games". Tips still show if Settings.tips is on. */
export function declineTutorial(t: TutorialState): void {
  t.status = 'off';
  t.step = 0;
}

/** "Skip tutorial" at any step. No hint shows again. */
export function skipTutorial(t: TutorialState): void {
  t.status = 'done';
}

/** The hint for the step the tutorial waits on, or null when it is not running. */
export function currentHint(t: TutorialState): Hint | null {
  if (t.status !== 'active' || t.step >= TUTORIAL_STEPS.length) return null;
  return stepHint(t.step);
}

/**
 * Report a game event. When it is the event the current step waits for, the tutorial moves on and
 * the next hint comes back (TUTORIAL_DONE after the last step). Any other event returns null and changes nothing.
 */
export function onEvent(t: TutorialState, event: TutorialEvent): Hint | null {
  if (t.status !== 'active') return null;
  let i = t.step;
  if (TUTORIAL_STEPS[i]?.waitFor !== event) {
    // An optional step is passed when the next step's event comes first.
    if (TUTORIAL_STEPS[i]?.optional && TUTORIAL_STEPS[i + 1]?.waitFor === event) i += 1;
    else return null;
  }
  t.step = i + 1;
  if (t.step >= TUTORIAL_STEPS.length) {
    t.status = 'done';
    return TUTORIAL_DONE;
  }
  return stepHint(t.step);
}

const TUTORIAL_EVENTS = new Set<TutorialEvent>(TUTORIAL_STEPS.map((s) => s.waitFor));

/**
 * A one-time tip for this event, or null. Records the tip in tipsShown so it never shows twice.
 * Quiet when Settings.tips is off (the tip stays unused). While the tutorial runs, events the tutorial
 * teaches count as covered and get no tip; other tips wait for later.
 */
export function tipFor(game: { tutorial: TutorialState; settings: Pick<Settings, 'tips'> }, event: TutorialEvent): Hint | null {
  const tip = TIPS[event];
  const t = game.tutorial;
  if (!tip || t.tipsShown.includes(tip.id)) return null;
  if (t.status === 'active') {
    if (TUTORIAL_EVENTS.has(event)) t.tipsShown.push(tip.id);
    return null;
  }
  if (!game.settings.tips) return null;
  t.tipsShown.push(tip.id);
  return tip;
}
