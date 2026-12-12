import { describe, expect, it } from 'vitest';
import { WIPE_MS, wantWipe } from '../src/ui/wipe';

describe('screen wipe (D-255)', () => {
  it('shows at normal and fast battle speed, not at instant', () => {
    expect(wantWipe('normal')).toBe(true);
    expect(wantWipe('fast')).toBe(true);
    expect(wantWipe(undefined)).toBe(true);
    expect(wantWipe('instant')).toBe(false);
  });

  it('stays on screen at least as long as its CSS animation runs (motion.css)', () => {
    // battle: halves split after a .14s hold over .5s; field: .36s fade.
    expect(WIPE_MS.battle).toBeGreaterThanOrEqual(640);
    expect(WIPE_MS.field).toBeGreaterThanOrEqual(360);
  });
});
