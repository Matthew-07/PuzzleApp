import { describe, expect, it } from 'vitest';
import { cellAt, cellsBetween, pinch, wholeBoard } from '../src/board/geometry';

describe('cellAt', () => {
  it('finds the cell under a point', () => {
    expect(cellAt(2.9, 0.1, 5)).toEqual({ row: 0, column: 2 });
  });

  it('returns null outside the board', () => {
    expect(cellAt(-0.01, 1, 5)).toBeNull();
    expect(cellAt(1, 5, 5)).toBeNull();
  });
});

describe('cellsBetween', () => {
  it('fills the cells a fast swipe skipped', () => {
    expect(cellsBetween({ row: 1, column: 0 }, { row: 1, column: 3 })).toEqual([
      { row: 1, column: 1 },
      { row: 1, column: 2 },
      { row: 1, column: 3 },
    ]);
  });

  it('is empty when the cell has not changed', () => {
    expect(cellsBetween({ row: 1, column: 1 }, { row: 1, column: 1 })).toEqual([]);
  });
});

describe('pinch', () => {
  const grip = (x: number, y: number, distance: number) => ({ x, y, distance });

  it('keeps the place between the fingers between them', () => {
    const view = pinch(wholeBoard, grip(6, 9, 2), grip(6, 9, 4), 15);
    expect(view).toEqual({ scale: 2, x: 3, y: 4.5 });
    // Moving both fingers right by 2 on the screen is 1 cell at this size.
    expect(pinch(view, grip(6, 9, 4), grip(8, 9, 4), 15)).toEqual({ scale: 2, x: 2, y: 4.5 });
  });

  it('never shows anything beyond the edges, or a board smaller than usual', () => {
    expect(pinch(wholeBoard, grip(0, 15, 2), grip(9, 0, 4), 15)).toEqual({ scale: 2, x: 0, y: 7.5 });
    expect(pinch({ scale: 2, x: 5, y: 5 }, grip(7, 7, 8), grip(7, 7, 1), 15)).toEqual(wholeBoard);
    expect(pinch(wholeBoard, grip(7, 7, 1), grip(7, 7, 14), 15).scale).toBe(3);
  });
});
