import { describe, expect, it } from 'vitest';
import { FieldGate } from '../src/world/gate';

describe('field input gate', () => {
  it('starts live, or paused when a window is already open (after a map change)', () => {
    expect(new FieldGate(false).paused).toBe(false);
    expect(new FieldGate(true).paused).toBe(true);
  });

  it('opens the menu at once when standing still', () => {
    const g = new FieldGate(false);
    expect(g.requestMenu()).toBe('open');
  });

  it('holds a menu request until the step ends, then opens it after exits and triggers had their turn', () => {
    const g = new FieldGate(false);
    g.startStep();
    expect(g.requestMenu()).toBe('later');
    expect(g.canStep()).toBe(false); // no new steps while a menu waits
    expect(g.arrive()).toBe('run');
    expect(g.takeMenu()).toBe(true);
    expect(g.takeMenu()).toBe(false);
  });

  it('a step that ends while paused runs its exit or trigger only on resume', () => {
    const g = new FieldGate(false);
    g.startStep();
    g.pause();
    expect(g.arrive()).toBe('wait');
    expect(g.resume()).toBe('arrive');
    expect(g.resume()).toBe(null);
  });

  it('ignores the menu while paused', () => {
    const g = new FieldGate(false);
    g.pause();
    expect(g.requestMenu()).toBe('no');
  });

  it('stays paused through a map change: resume does nothing, saves are refused', () => {
    const g = new FieldGate(false);
    g.beginChange();
    expect(g.paused).toBe(true);
    expect(g.canSave()).toBe(false);
    expect(g.resume()).toBe(null);
    expect(g.paused).toBe(true);
    expect(g.requestMenu()).toBe('no');
    expect(g.arrive()).toBe('wait');
    expect(g.resume()).toBe(null);
  });

  it('dropping a menu request: an exit wins over it', () => {
    const g = new FieldGate(false);
    g.startStep();
    g.requestMenu();
    g.arrive();
    g.beginChange();
    expect(g.takeMenu()).toBe(false);
  });
});
