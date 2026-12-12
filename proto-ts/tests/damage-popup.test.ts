import { describe, expect, it } from 'vitest';
import { damagePopup } from '../src/game/battleUx';

describe('the number over an attacked foe (D-253)', () => {
  it('shows the damage dealt on a hit, and never the d20 roll', () => {
    expect(damagePopup({ hit: true, damage: 7, critConfirmed: false })).toEqual({ text: '-7', tone: 'hit' });
  });

  it('shows the damage of a confirmed critical hit in the crit colour', () => {
    expect(damagePopup({ hit: true, damage: 14, critConfirmed: true })).toEqual({ text: '-14', tone: 'crit' });
  });

  it('shows 0 on a miss', () => {
    expect(damagePopup({ hit: false, damage: 0, critConfirmed: false })).toEqual({ text: '0', tone: 'none' });
  });

  it('shows 0 when damage reduction stops all of a hit', () => {
    expect(damagePopup({ hit: true, damage: 0, critConfirmed: false })).toEqual({ text: '0', tone: 'none' });
  });
});
