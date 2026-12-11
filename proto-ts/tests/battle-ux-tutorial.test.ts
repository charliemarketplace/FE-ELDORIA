import { describe, expect, it } from 'vitest';
import { currentHint, hintFor, onEvent, startTutorial, TUTORIAL_STEPS, TutorialEvent } from '../src/rpg/tutorial';
import type { TutorialState } from '../src/rpg/types';

const fresh = (): TutorialState => ({ status: 'unasked', step: 0, tipsShown: [] });
const idx = (id: string) => TUTORIAL_STEPS.findIndex((s) => s.id === id);
const battleSteps = TUTORIAL_STEPS.filter((s) => s.where === 'battle');
const fieldSteps = TUTORIAL_STEPS.filter((s) => s.where === 'field');

/** Play the battle lesson from its first step to the win. */
const fight = (t: TutorialState) => {
  let last = null;
  for (const s of battleSteps) if (!s.optional) last = onEvent(t, s.waitFor);
  return last;
};

describe('tutorial: field and battle steps', () => {
  it('every step says where it shows: the field lesson first, then the battle lesson', () => {
    for (const s of TUTORIAL_STEPS) expect(['field', 'battle'], s.id).toContain(s.where);
    expect(fieldSteps.length).toBeGreaterThan(0);
    expect(battleSteps.length).toBeGreaterThan(0);
    const lastField = TUTORIAL_STEPS.lastIndexOf(fieldSteps[fieldSteps.length - 1]);
    expect(lastField).toBe(fieldSteps.length - 1);
    expect(TUTORIAL_STEPS[lastField].waitFor).toBe('battle:started');
    for (const s of battleSteps) expect(s.waitFor.startsWith('battle:'), s.id).toBe(true);
  });

  it('a field hint never shows in battle, and a battle hint never shows on the field', () => {
    const t = fresh();
    startTutorial(t);
    expect(hintFor(t, 'field')?.id).toBe('walk');
    expect(hintFor(t, 'battle')).toBeNull();
    t.step = idx('preview');
    expect(hintFor(t, 'battle')?.id).toBe('preview');
    expect(hintFor(t, 'field')).toBeNull();
  });

  it('hints carry where they belong, so the view can hide them in the other mode', () => {
    const t = fresh();
    expect(startTutorial(t)?.where).toBe('field');
    expect(onEvent(t, 'battle:started')?.where).toBe('battle');
  });

  it('a fight before the field lesson ends runs the battle lesson, then goes back to the field step', () => {
    const t = fresh();
    startTutorial(t);
    onEvent(t, 'world:moved'); // walk done; now "talk"
    const h = onEvent(t, 'battle:started');
    expect(h?.id).toBe(battleSteps[0].id);
    expect(currentHint(t)?.id).toBe(battleSteps[0].id);
    const back = fight(t);
    expect(back?.id).toBe('talk');
    expect(back?.where).toBe('field');
    expect(t.status).toBe('active');
    expect(hintFor(t, 'field')?.id).toBe('talk');
    // The rest of the field lesson; "go find a fight" is skipped because the party already fought.
    let last = null;
    for (const s of fieldSteps.slice(idx('talk'))) {
      if (s.waitFor === 'battle:started') break;
      last = onEvent(t, s.waitFor);
    }
    expect(last?.id).toBe('done');
    expect(t.status).toBe('done');
  });

  it('a fight that ends without a win keeps the battle lesson for the next fight, and the field lesson goes on', () => {
    const t = fresh();
    startTutorial(t);
    onEvent(t, 'battle:started');
    onEvent(t, 'battle:previewed'); // now "move"
    // Lost, back on the field: the field step shows and advances.
    expect(hintFor(t, 'field')?.id).toBe('walk');
    expect(onEvent(t, 'world:moved')?.id).toBe('talk');
    expect(hintFor(t, 'field')?.id).toBe('talk');
    // The next fight shows the battle step again, where it stopped.
    const again = onEvent(t, 'battle:started');
    expect(again?.id).toBe('move');
    expect(hintFor(t, 'battle')?.id).toBe('move');
    expect(onEvent(t, 'battle:moved')?.id).toBe(TUTORIAL_STEPS[idx('move') + 1].id);
    // Winning that fight finishes the battle lesson and returns to the field step.
    for (const s of TUTORIAL_STEPS.slice(t.step)) if (!s.optional) onEvent(t, s.waitFor);
    expect(hintFor(t, 'field')?.id).toBe('talk');
    expect(t.status).toBe('active');
  });

  it('the normal order still works: field lesson, then the fight, then done', () => {
    const t = fresh();
    startTutorial(t);
    for (const s of fieldSteps) onEvent(t, s.waitFor);
    expect(currentHint(t)?.id).toBe(battleSteps[0].id);
    expect(fight(t)?.id).toBe('done');
    expect(t.status).toBe('done');
  });

  it('the last battle hint fades by itself', () => {
    const last = battleSteps[battleSteps.length - 1];
    expect(last.fadeMs).toBeGreaterThan(0);
    expect(last.fadeMs).toBeLessThanOrEqual(8000);
    const t = fresh();
    startTutorial(t);
    t.step = TUTORIAL_STEPS.indexOf(last) - 1;
    const h = onEvent(t, TUTORIAL_STEPS[t.step].waitFor);
    expect(h?.fadeMs).toBe(last.fadeMs);
  });

  it('only battle events move the battle lesson', () => {
    const t = fresh();
    startTutorial(t);
    onEvent(t, 'battle:started');
    const at = t.step;
    for (const e of ['menu:opened', 'codex:opened', 'world:talked'] as TutorialEvent[]) onEvent(t, e);
    expect(t.step).toBe(at);
  });
});
