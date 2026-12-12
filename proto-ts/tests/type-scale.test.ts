import { describe, expect, it } from 'vitest';
import prologue from '../src/ui/prologueView.ts?raw';
import party from '../src/ui/partyView.ts?raw';

// D-258: a native <select> opens the phone's own picker, which shows each feat in large system type.
describe('feat choices stay in the game window (D-258)', () => {
  it('the new-game and level-up windows use the in-window feat picker', () => {
    for (const src of [prologue, party]) {
      expect(src).toContain('featPicker(');
      expect(src).not.toMatch(/h\('select', \{ 'data-testid': (`level-|'party-level-feat')/);
    }
  });
});
