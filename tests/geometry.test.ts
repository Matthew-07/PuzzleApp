import { describe, expect, it } from 'vitest';
import { cellAt, cellsBetween } from '../src/board/geometry';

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
