import { describe, expect, it } from 'vitest';
import { cellAt, cellsBetween, pinch, wholeBoard } from '../src/board/geometry';
import { innerEdgePath } from '../src/board/lines';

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

describe('innerEdgePath', () => {
  /** The different points of each band. */
  const bands = (size: number, cells: number[]) =>
    innerEdgePath(size, new Set(cells), { width: 0.2, border: 0.1 })
      .split('z')
      .filter(Boolean)
      .map((band) => {
        const values = band.match(/-?[\d.]+(e-\d+)?/g)!.map((each) => Number(Number(each).toFixed(3)));
        const points = values.flatMap((x, index) => (index % 2 ? [] : [`${x},${values[index + 1]}`]));
        return [...new Set(points)].sort();
      });

  it('goes along the group, but not along the outside of the board', () => {
    expect(bands(2, [0, 1])).toEqual([
      ['0,0.8', '0,1', '1,0.8', '1,1'],
      ['1,0.8', '1,1', '2,0.8', '2,1'],
    ]);
    expect(bands(2, [0, 1, 2, 3])).toEqual([]);
  });

  it('keeps its width in the corners of the group', () => {
    expect(bands(2, [0])).toEqual([
      ['0.8,0', '0.8,1', '1,0', '1,1'],
      ['0,0.8', '0,1', '1,0.8', '1,1'],
    ]);
  });

  it('narrows down where it goes around a corner, to touch the border there', () => {
    // Everything but the last cell, whose corner is at 1,1.
    const both = bands(2, [0, 1, 2]);
    expect(both).toHaveLength(2);
    const touching = Number((1 - 0.05 / Math.SQRT2).toFixed(3));
    for (const band of both) {
      expect(band).toContain('1,1');
      expect(band).toContain(`${touching},${touching}`);
      for (const point of band) {
        const [x, y] = point.split(',').map(Number) as [number, number];
        // On or behind the diagonal that touches the border.
        expect(x + y).toBeGreaterThanOrEqual(2 * touching - 0.002);
      }
    }
  });
});
