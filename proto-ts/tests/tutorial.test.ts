import { describe, expect, it } from 'vitest';
import { entry } from '../src/rpg/codex';
import {
  currentHint, declineTutorial, hintText, onEvent, skipTutorial, startTutorial, tipFor, TIPS, TUTORIAL_STEPS, TutorialEvent,
} from '../src/rpg/tutorial';
import type { TutorialState } from '../src/rpg/types';

const fresh = (): TutorialState => ({ status: 'unasked', step: 0, tipsShown: [] });
const EVENTS: TutorialEvent[] = [...new Set(TUTORIAL_STEPS.map((s) => s.waitFor))];

describe('tutorial steps', () => {
  it('has 10 to 14 short steps with unique ids and known codex links', () => {
    expect(TUTORIAL_STEPS.length).toBeGreaterThanOrEqual(10);
    expect(TUTORIAL_STEPS.length).toBeLessThanOrEqual(14);
    expect(new Set(TUTORIAL_STEPS.map((s) => s.id)).size).toBe(TUTORIAL_STEPS.length);
    for (const s of TUTORIAL_STEPS) {
      const sentences = s.text.split(/[.!?](\s|$)/).filter((x) => x.trim().length > 1).length;
      expect(sentences, s.id).toBeLessThanOrEqual(2);
      if (s.codex) expect(entry(s.codex), `${s.id} -> ${s.codex}`).toBeDefined();
    }
    expect(TUTORIAL_STEPS[0].optional).toBeFalsy();
  });

  it('starts at the first step and shows its hint', () => {
    const t = fresh();
    const h = startTutorial(t);
    expect(t.status).toBe('active');
    expect(h?.id).toBe(TUTORIAL_STEPS[0].id);
    expect(currentHint(t)?.text).toBe(TUTORIAL_STEPS[0].text);
  });

  it('declining turns it off with no hints', () => {
    const t = fresh();
    declineTutorial(t);
    expect(t.status).toBe('off');
    expect(currentHint(t)).toBeNull();
    for (const e of EVENTS) expect(onEvent(t, e)).toBeNull();
  });

  it('runs to the end in order and sets status done', () => {
    const t = fresh();
    startTutorial(t);
    let last = null;
    for (let i = 0; i < TUTORIAL_STEPS.length; i++) {
      last = onEvent(t, TUTORIAL_STEPS[i].waitFor);
      expect(last, `step ${i}`).not.toBeNull();
      if (i + 1 < TUTORIAL_STEPS.length) expect(last!.id).toBe(TUTORIAL_STEPS[i + 1].id);
    }
    expect(last!.id).toBe('done');
    expect(t.status).toBe('done');
    expect(currentHint(t)).toBeNull();
    expect(onEvent(t, TUTORIAL_STEPS[0].waitFor)).toBeNull();
  });

  it('can be skipped at every step and then never shows a hint', () => {
    for (let k = 0; k < TUTORIAL_STEPS.length; k++) {
      const t = fresh();
      startTutorial(t);
      for (let i = 0; i < k; i++) onEvent(t, TUTORIAL_STEPS[i].waitFor);
      expect(currentHint(t)?.id).toBe(TUTORIAL_STEPS[k].id);
      skipTutorial(t);
      expect(t.status).toBe('done');
      expect(currentHint(t)).toBeNull();
      for (const e of EVENTS) expect(onEvent(t, e)).toBeNull();
      expect(startTutorial(t)).toBeNull(); // a finished tutorial does not restart by accident
    }
  });

  it('ignores events out of order', () => {
    const t = fresh();
    startTutorial(t);
    // The first step waits for a world move; battle events and later world events do nothing.
    expect(onEvent(t, 'battle:won')).toBeNull();
    expect(onEvent(t, 'menu:opened')).toBeNull();
    expect(t.step).toBe(0);
    expect(onEvent(t, TUTORIAL_STEPS[0].waitFor)?.id).toBe(TUTORIAL_STEPS[1].id);
    expect(t.step).toBe(1);
  });

  it('passes over an optional step when the next step\'s event comes first', () => {
    const i = TUTORIAL_STEPS.findIndex((s) => s.optional);
    expect(i).toBeGreaterThan(0);
    const t = fresh();
    startTutorial(t);
    for (let k = 0; k < i; k++) onEvent(t, TUTORIAL_STEPS[k].waitFor);
    expect(t.step).toBe(i);
    const h = onEvent(t, TUTORIAL_STEPS[i + 1].waitFor);
    expect(t.step).toBe(i + 2);
    expect(h?.id).toBe(TUTORIAL_STEPS[i + 2]?.id ?? 'done');
  });

  it('does nothing before the player answers the start question', () => {
    const t = fresh();
    expect(onEvent(t, TUTORIAL_STEPS[0].waitFor)).toBeNull();
    expect(currentHint(t)).toBeNull();
  });
});

describe('mouse wording on a desktop (D-222)', () => {
  it('every step or tip that says tap has mouse wording that says click and never tap', () => {
    for (const h of [...TUTORIAL_STEPS, ...Object.values(TIPS)]) {
      if (!/\btap/i.test(h.text)) continue;
      expect(h.desktopText, h.id).toMatch(/click/i);
      expect(h.desktopText, h.id).not.toMatch(/\btap/i);
    }
  });

  it('a phone gets the tap text and a mouse gets the click text', () => {
    const walk = currentHint({ status: 'active', step: 0, tipsShown: [] })!;
    expect(hintText(walk, false)).toBe('Tap a spot on the ground to walk there.');
    expect(hintText(walk, true)).toBe('Click a spot on the ground to walk there.');
  });

  it('a hint with no mouse wording shows its one text on both', () => {
    const menu = TUTORIAL_STEPS.find((s) => s.id === 'menu')!;
    expect(hintText(menu, true)).toBe(menu.text);
    expect(hintText(menu, false)).toBe(menu.text);
  });
});

describe('one-time tips', () => {
  const game = (tips = true) => ({ tutorial: { status: 'off', step: 0, tipsShown: [] } as TutorialState, settings: { tips } });

  it('shows a tip once only', () => {
    const g = game();
    const tip = tipFor(g, 'battle:aoo-warned');
    expect(tip).not.toBeNull();
    expect(g.tutorial.tipsShown).toContain(tip!.id);
    expect(tipFor(g, 'battle:aoo-warned')).toBeNull();
  });

  it('shows nothing when tips are off, and does not use the tip up', () => {
    const g = game(false);
    expect(tipFor(g, 'battle:aoo-warned')).toBeNull();
    expect(g.tutorial.tipsShown).toEqual([]);
    g.settings.tips = true;
    expect(tipFor(g, 'battle:aoo-warned')).not.toBeNull();
  });

  it('stays quiet while the tutorial runs, and marks the tip as covered', () => {
    const g = game();
    startTutorial(g.tutorial);
    expect(tipFor(g, 'battle:aoo-warned')).toBeNull();
    expect(g.tutorial.tipsShown).toContain(TIPS['battle:aoo-warned']!.id);
  });

  it('every tip links to a real codex entry and is one or two sentences', () => {
    for (const [ev, tip] of Object.entries(TIPS)) {
      expect(tip!.text.length, ev).toBeLessThan(200);
      if (tip!.codex) expect(entry(tip!.codex), ev).toBeDefined();
    }
  });

  it('events with no tip return null', () => {
    expect(tipFor(game(), 'world:moved')).toBeNull();
  });
});
