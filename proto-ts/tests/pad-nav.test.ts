import { describe, expect, it } from 'vitest';
import { spatialNext, type Box } from '../src/ui/padNav';

// D-260: the d-pad moves the window cursor to the control that lies that way on screen.
const box = (x: number, y: number, w = 100, h = 40): Box => ({ x, y, w, h });

describe('spatial d-pad navigation (D-260)', () => {
  // A 2 x 3 grid like the game menu tiles: 0 1 / 2 3 / 4 5.
  const grid = [box(0, 0), box(110, 0), box(0, 50), box(110, 50), box(0, 100), box(110, 100)];

  it('moves by column and row in a grid', () => {
    expect(spatialNext(grid, 0, 'right')).toBe(1);
    expect(spatialNext(grid, 0, 'down')).toBe(2);
    expect(spatialNext(grid, 3, 'down')).toBe(5);
    expect(spatialNext(grid, 3, 'left')).toBe(2);
    expect(spatialNext(grid, 5, 'up')).toBe(3);
  });

  it('gives -1 at an edge so the caller can fall back to the list order', () => {
    expect(spatialNext(grid, 0, 'up')).toBe(-1);
    expect(spatialNext(grid, 1, 'right')).toBe(-1);
    expect(spatialNext(grid, 4, 'down')).toBe(-1);
  });

  it('prefers a control in line over a nearer one off to the side', () => {
    // A wide button under two small ones, and a small one far down in the right column.
    const boxes = [box(0, 0, 50), box(200, 0, 50), box(0, 60, 250), box(200, 300, 50)];
    expect(spatialNext(boxes, 1, 'down')).toBe(2);
    expect(spatialNext(boxes, 2, 'up')).toBe(0);
  });

  it('walks a single column like a list', () => {
    const col = [box(0, 0, 300), box(0, 50, 300), box(0, 100, 300)];
    expect(spatialNext(col, 0, 'down')).toBe(1);
    expect(spatialNext(col, 2, 'up')).toBe(1);
    expect(spatialNext(col, 1, 'right')).toBe(-1);
  });
});
