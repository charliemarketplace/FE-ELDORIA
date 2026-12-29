import { describe, expect, it } from 'vitest';
import { backStep } from '../src/game/actionBar';
import { ENTRIES } from '../src/data/codex';

const none = { preview: false, route: false, withdraw: false, danger: false, canUndo: false };

describe('B and Esc in a fight (D-262)', () => {
  it('cancels the preview or the drawn route first', () => {
    expect(backStep({ ...none, preview: true, withdraw: true, canUndo: true })).toBe('clear');
    expect(backStep({ ...none, route: true, canUndo: true })).toBe('clear');
  });

  it('then leaves Withdraw, then hides a danger area', () => {
    expect(backStep({ ...none, withdraw: true, danger: true })).toBe('leaveWithdraw');
    expect(backStep({ ...none, danger: true, canUndo: true })).toBe('hideDanger');
  });

  it('with nothing to cancel it undoes, and never picks another action', () => {
    expect(backStep({ ...none, canUndo: true })).toBe('undo');
    expect(backStep(none)).toBe('none');
  });

  it('the codex no longer says B picks the next action', () => {
    const text = JSON.stringify(ENTRIES);
    expect(text).not.toMatch(/B steps back \(or picks the next action/);
    // D-356: B goes back one step; undo takes a second B.
    expect(text).toMatch(/B goes back one step/);
    expect(text).toMatch(/press B again to undo your last action/);
  });
});
