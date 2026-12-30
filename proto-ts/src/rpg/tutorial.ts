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
  // Controls (D-360): the action bar stepped (L or a tap), the action book opened, R to a foe, the hero menu, undo armed.
  | 'battle:act'
  | 'battle:book'
  | 'battle:target'
  | 'battle:menu'
  | 'battle:undo-armed'
  | 'world:shop-opened'
  | 'world:saved';

export interface TutorialStep {
  id: string;
  /** The step is done when this event happens. */
  waitFor: TutorialEvent;
  /** What the hint banner says while the game waits for the event. One or two sentences. */
  text: string;
  /** The same hint for a mouse (a desktop): "click" in place of "tap". No value: `text` fits both. */
  desktopText?: string;
  /** The same hint while the game pad is on screen (D-360): buttons in place of taps. */
  padText?: string;
  /** Codex entry for the "Learn more" button. */
  codex?: string;
  /** The player may never trigger this one: the next step's event also passes it. */
  optional?: boolean;
  /** Where the hint shows: on the field or in a battle. It waits, hidden, in the other mode. */
  where: 'field' | 'battle';
  /** The hint hides by itself after this many ms (it stays the current step). */
  fadeMs?: number;
}

export interface Hint {
  id: string;
  text: string;
  /** Mouse wording ("click"); see TutorialStep.desktopText. */
  desktopText?: string;
  /** Pad wording (D-360); see TutorialStep.padText. */
  padText?: string;
  codex?: string;
  /** Show only in this mode. No value: anywhere. */
  where?: 'field' | 'battle';
  fadeMs?: number;
}

/**
 * Tutorial state with the battle-lesson detour. A fight that starts before the field lesson ends runs the
 * battle lesson at once; `resume` keeps the field step to go back to, and `fought` skips "find a fight" later.
 * Both stay in the save as extra keys of GameState.tutorial (src/rpg/types.ts could declare them).
 */
type TState = TutorialState & { resume?: number; fought?: boolean };

export const TUTORIAL_STEPS: TutorialStep[] = [
  { id: 'walk', where: 'field', waitFor: 'world:moved', text: 'Tap a spot on the ground to walk there.', desktopText: 'Click a spot on the ground to walk there.' },
  { id: 'talk', where: 'field', waitFor: 'world:talked', text: 'Walk up to someone and tap them to talk.', desktopText: 'Walk up to someone and click them to talk.' },
  { id: 'menu', where: 'field', waitFor: 'menu:opened', text: 'Open the menu. Your party, bag, settings and saves are there.', codex: 'control.menu' },
  { id: 'codex', where: 'field', waitFor: 'codex:opened', text: 'Open the Encyclopedia from the menu. It explains every rule in plain words.', codex: 'control.codex' },
  { id: 'to-battle', where: 'field', waitFor: 'battle:started', text: 'That is the town. Follow the story or take a guild job to reach your first fight.' },
  { id: 'preview', where: 'battle', waitFor: 'battle:previewed', text: 'Blue squares show where your hero can move. Tap one to preview the move.', desktopText: 'Blue squares show where your hero can move. Click one to preview the move.', padText: 'Blue squares show where your hero can move. Move the cursor onto one with the cross, then press A to preview.', codex: 'control.preview' },
  { id: 'move', where: 'battle', waitFor: 'battle:moved', text: 'Nothing has moved yet. Tap the same square again, or press Confirm, to go.', desktopText: 'Nothing has moved yet. Click the same square again, or press Confirm, to go.', padText: 'Nothing has moved yet. Press A again to go, or B to clear the preview.', codex: 'control.preview' },
  {
    id: 'aoo',
    where: 'battle',
    waitFor: 'battle:aoo-warned',
    optional: true,
    text: 'A red edge marks a square a foe threatens. Leave it and the foe gets a free swing, so watch for red flags on your preview.',
    codex: 'rule.aoo',
  },
  { id: 'attack', where: 'battle', waitFor: 'battle:attacked', text: 'Tap a red foe to see your chance to hit, then tap again or press Confirm to attack.', desktopText: 'Click a red foe to see your chance to hit, then click again or press Confirm to attack.', padText: 'Press R to jump to a foe and see your chance to hit. Press A to attack.', codex: 'rule.attack-roll' },
  {
    id: 'actions',
    where: 'battle',
    waitFor: 'battle:act',
    optional: true,
    text: 'Tap the action box to switch weapon, spell or ability. Tap its name to open the Action book.',
    desktopText: 'Click the action box to switch weapon, spell or ability. Click its name to open the Action book.',
    padText: 'L steps through your starred actions. On a phone held upright, Weapon or Spells picks from all of them.',
    codex: 'control.pad',
  },
  { id: 'end-turn', where: 'battle', waitFor: 'battle:turn-ended', text: 'Each turn has a move action and a standard action. Press End turn when you are done.', padText: 'Each turn has a move action and a standard action. Press Start, then End turn, when you are done.', codex: 'action.turn' },
  {
    id: 'win', where: 'battle', waitFor: 'battle:won', fadeMs: 8000,
    text: 'Defeat every foe to win. Stand on opposite sides of a foe with an ally for +2 to hit.', codex: 'rule.flanking',
  },
];

export const TUTORIAL_DONE: Hint = {
  id: 'done',
  text: 'Tutorial complete. The Encyclopedia in the menu has the rest.',
  codex: 'control.codex',
};

/**
 * One-time tips, shown the first time an event happens when Settings.tips is on. A battle tip belongs to the battle
 * and a field tip to the field: the view closes a tip when the screen leaves its mode (hintGoneIn).
 */
export const TIPS: Partial<Record<TutorialEvent, Hint>> = {
  'battle:started': { id: 'tip-zoom', where: 'battle', text: 'Pinch or use + and - to zoom. Tap a hero or foe to see its details.', desktopText: 'Use the mouse wheel or + and - to zoom. Click a hero or foe to see its details.', padText: 'R jumps to a foe, L changes your action, A confirms and B goes back. Start opens the hero menu.', codex: 'control.zoom' },
  'battle:aoo-warned': { id: 'tip-aoo', where: 'battle', text: 'Red flags: this move gives a foe a free attack. A 5-foot step never does.', codex: 'rule.aoo' },
  'battle:flanking': { id: 'tip-flank', where: 'battle', text: 'Flanking! An ally on the far side of this foe gives you +2 to hit.', codex: 'rule.flanking' },
  'battle:crit-threat': { id: 'tip-crit', where: 'battle', text: 'A threat! A second roll decides if this is a critical hit.', codex: 'rule.critical-hit' },
  'battle:concealment-miss': { id: 'tip-conceal', where: 'battle', text: 'The leaves hid the target: undergrowth gives a 20% miss chance.', codex: 'rule.concealment' },
  'battle:paralyzed': { id: 'tip-paralyzed', where: 'battle', text: 'Paralyzed heroes cannot act and are easy to hit. Guard them until it wears off.', codex: 'condition.paralyzed' },
  'battle:prone': { id: 'tip-prone', where: 'battle', text: 'A prone hero must stand up (a move action) before moving, and standing provokes.', codex: 'condition.prone' },
  'battle:fire': { id: 'tip-fire', where: 'battle', text: 'Fire spreads to dry squares next to it. Do not stand in the flames.', codex: 'house.fire' },
  'battle:double-move': { id: 'tip-double', where: 'battle', text: 'Light blue squares are a double move: you go farther but cannot attack.', codex: 'action.double-move' },
  'battle:undo': { id: 'tip-undo', where: 'battle', text: 'Undo works until a die is rolled.', codex: 'control.undo' },
  'battle:undo-armed': { id: 'tip-undo-armed', where: 'battle', text: 'Press Undo again to take back your last action. It works until a die is rolled.', padText: 'Press B again to undo your last action. It works until a die is rolled.', codex: 'control.undo' },
  'battle:book': {
    id: 'tip-book', where: 'battle', codex: 'control.pad',
    text: 'Tap the star on a row to add that action to your starred list. The action box steps through starred actions.',
    desktopText: 'Click the star on a row (or press F) to add that action to your starred list. The action box steps through starred actions.',
    padText: 'Move to an action, press Start, then Star. L steps through your starred actions.',
  },
  'battle:menu': { id: 'tip-menu', where: 'battle', text: 'The hero menu: actions, potions, the Action book and End turn.', padText: 'The hero menu: actions, potions, the Action book and End turn. B closes it.', codex: 'control.pad' },
  'world:shop-opened': { id: 'tip-shop', where: 'field', text: 'Prices depend on who likes you. Friends of the merchant pay less.', codex: 'place.market' },
  'world:saved': { id: 'tip-save', where: 'field', text: 'Loading a save continues the same dice, so a reload will not change a roll.', codex: 'control.saving' },
};

/** The screen modes main.ts switches between (#ui[data-mode]). */
export type ScreenMode = 'title' | 'field' | 'battle';

/**
 * Should a shown tip close now that the screen is in this mode? A tip marked for a mode closes when the screen
 * leaves it (a battle tip must not sit over the field map or the end screen). Every tip closes on the title screen.
 */
export function hintGoneIn(hint: Pick<Hint, 'where'>, mode: ScreenMode): boolean {
  if (mode === 'title') return true;
  return hint.where !== undefined && hint.where !== mode;
}

const stepHint = (i: number): Hint => {
  const s = TUTORIAL_STEPS[i];
  return { id: s.id, text: s.text, desktopText: s.desktopText, padText: s.padText, codex: s.codex, where: s.where, fadeMs: s.fadeMs };
};

/** "Find your first fight": the last field step. Steps after it are the battle lesson. */
const TO_BATTLE = TUTORIAL_STEPS.findIndex((s) => s.waitFor === 'battle:started');
const FIRST_BATTLE = TO_BATTLE + 1;

/** The step after step i once `event` happens, or null when step i does not wait for it. */
function advance(i: number, event: TutorialEvent): number | null {
  if (TUTORIAL_STEPS[i]?.waitFor === event) return i + 1;
  // An optional step is passed when the next step's event comes first.
  if (TUTORIAL_STEPS[i]?.optional && TUTORIAL_STEPS[i + 1]?.waitFor === event) return i + 2;
  return null;
}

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
 * The hint to show in this mode, or null. A field step never shows in a battle and a battle step never
 * shows on the field. During the battle-lesson detour the field shows the field step that waits.
 */
export function hintFor(t0: TutorialState, where: 'field' | 'battle'): Hint | null {
  const t = t0 as TState;
  const cur = t.status === 'active' ? TUTORIAL_STEPS[t.step] : undefined;
  if (!cur) return null;
  if (cur.where === where) return stepHint(t.step);
  if (where === 'field' && t.resume !== undefined) return stepHint(t.resume);
  return null;
}

/**
 * Report a game event. When it is the event the current step waits for, the tutorial moves on and
 * the next hint comes back (TUTORIAL_DONE after the last step). Any other event returns null and changes nothing.
 */
export function onEvent(t0: TutorialState, event: TutorialEvent): Hint | null {
  const t = t0 as TState;
  if (t.status !== 'active') return null;
  const cur = TUTORIAL_STEPS[t.step];
  if (event === 'battle:started') {
    // A new fight while the battle lesson runs (the last one was lost): show its step again.
    if (cur?.where === 'battle') return stepHint(t.step);
    // A fight before the field lesson ends: teach the battle now, then go back to the field step.
    if (t.step < TO_BATTLE && t.resume === undefined) {
      t.resume = t.step;
      t.step = FIRST_BATTLE;
      return stepHint(t.step);
    }
  }
  if (t.resume !== undefined && cur?.where === 'battle' && !event.startsWith('battle:')) {
    // Back on the field mid-lesson: field events move the field step that waits.
    const n = advance(t.resume, event);
    if (n === null) return null;
    t.resume = Math.min(n, TO_BATTLE);
    return stepHint(t.resume);
  }
  const n = advance(t.step, event);
  if (n === null) return null;
  t.step = n;
  if (t.resume !== undefined && t.step >= TUTORIAL_STEPS.length) {
    // The battle lesson is done: back to the field step that waited.
    t.step = t.resume;
    delete t.resume;
    t.fought = true;
  }
  // The party has already fought, so "find your first fight" has nothing to teach.
  if (t.fought && t.step === TO_BATTLE) t.step = TUTORIAL_STEPS.length;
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

/**
 * The words to show for a hint: the pad wording while the game pad is on screen (D-360), else the mouse wording
 * when `finePointer` (a desktop) and the hint has one, else the tap wording.
 */
export function hintText(hint: Pick<Hint, 'text' | 'desktopText' | 'padText'>, finePointer: boolean, pad = false): string {
  if (pad && hint.padText) return hint.padText;
  return finePointer && hint.desktopText ? hint.desktopText : hint.text;
}
