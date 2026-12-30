import { describe, expect, it } from 'vitest';
import { ENTRIES } from '../src/data/codex';
import { hintText, onEvent, startTutorial, tipFor, TIPS, TUTORIAL_STEPS } from '../src/rpg/tutorial';
import type { TutorialState } from '../src/rpg/types';

// D-360: the tutorial and the tips name the pad buttons while the pad is on screen, and teach stars.
describe('pad wording in the tutorial (D-360)', () => {
  const step = (id: string) => TUTORIAL_STEPS.find((s) => s.id === id)!;

  it('the battle steps have pad wording that names buttons, not taps or clicks', () => {
    for (const id of ['preview', 'move', 'attack', 'actions', 'end-turn']) {
      const s = step(id);
      expect(s.padText, id).toBeTruthy();
      expect(s.padText, id).not.toMatch(/\b(tap|click)/i);
    }
    expect(step('attack').padText).toMatch(/\bR\b.*\bA\b/);
    expect(step('actions').padText).toMatch(/\bL\b.*starred/);
    expect(step('end-turn').padText).toMatch(/Start/);
  });

  it('the pad wording shows only with the pad; taps and clicks keep theirs', () => {
    const s = step('attack');
    expect(hintText(s, false, true)).toBe(s.padText);
    expect(hintText(s, false, false)).toBe(s.text);
    expect(hintText(s, true, false)).toBe(s.desktopText);
    // A hint with no pad wording shows its usual text with the pad too.
    const menu = step('menu');
    expect(hintText(menu, false, true)).toBe(menu.text);
  });

  it('the action step comes after the attack and never blocks: End turn passes it', () => {
    const i = TUTORIAL_STEPS.findIndex((s) => s.id === 'actions');
    expect(TUTORIAL_STEPS[i - 1].id).toBe('attack');
    expect(TUTORIAL_STEPS[i].optional).toBe(true);
    const t: TutorialState = { status: 'unasked', step: 0, tipsShown: [] };
    startTutorial(t);
    for (let k = 0; k < i; k++) if (!TUTORIAL_STEPS[k].optional) onEvent(t, TUTORIAL_STEPS[k].waitFor);
    expect(TUTORIAL_STEPS[t.step].id).toBe('actions');
    expect(onEvent(t, 'battle:turn-ended')?.id).toBe('win');
  });

  it('tips teach the Action book, the hero menu and undo, with pad wording', () => {
    for (const ev of ['battle:book', 'battle:menu', 'battle:undo-armed'] as const) {
      const tip = TIPS[ev]!;
      expect(tip.padText, ev).toBeTruthy();
      expect(tip.padText, ev).not.toMatch(/\b(tap|click)/i);
    }
    expect(TIPS['battle:book']!.padText).toMatch(/Start, then Star/);
    expect(TIPS['battle:undo-armed']!.padText).toMatch(/B again/);
    const game = { tutorial: { status: 'off', step: 0, tipsShown: [] } as TutorialState, settings: { tips: true } };
    expect(tipFor(game, 'battle:book')?.id).toBe('tip-book');
    expect(tipFor(game, 'battle:book')).toBeNull();
  });

  it('the Encyclopedia pad entry explains stars and the Action book', () => {
    const e = ENTRIES.find((x) => x.id === 'control.pad')!;
    const text = [e.summary, ...e.body].join(' ');
    expect(text).toMatch(/Action book/);
    expect(text).toMatch(/Start, then Star/);
    expect(text).toMatch(/up to 8/i);
    expect(text).not.toMatch(/spellbook/i);
  });
});
