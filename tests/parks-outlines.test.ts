import { describe, expect, it } from 'vitest';
import { connectionPath, findLevels, outlinePath } from '../src/puzzles/parks/ui/outlines';

const size = 4;
const loopsIn = (path: string) => path.split('Z').length - 1;
const cornersIn = (path: string) => path.split('Q').length - 1;
const numbersIn = (path: string) => path.match(/-?[\d.]+/g)!.map(Number);

describe('outlinePath', () => {
  it('goes around cells that share a side, inside their edges', () => {
    // Cells 5 and 6 are the middle two of the second row.
    const path = outlinePath(new Set([5, 6]), size, 0.1);
    expect([loopsIn(path), cornersIn(path)]).toEqual([1, 4]);
    const numbers = numbersIn(path);
    const xs = numbers.filter((_, index) => index % 2 === 0);
    const ys = numbers.filter((_, index) => index % 2 === 1);
    const range = (values: number[]) => [Math.min(...values), Math.max(...values)];
    expect(range(xs)).toEqual([expect.closeTo(1.1), expect.closeTo(2.9)]);
    expect(range(ys)).toEqual([expect.closeTo(1.1), expect.closeTo(1.9)]);
  });

  it('turns inwards, and handles rings and separate parts', () => {
    const shape = (...cells: number[]) => {
      const path = outlinePath(new Set(cells), size, 0.1);
      return [loopsIn(path), cornersIn(path)];
    };
    expect(shape(0, 1, 4)).toEqual([1, 6]);
    expect(shape(0, 2)).toEqual([2, 8]);
    expect(shape(0, 5)).toEqual([2, 8]); // Only touching at a corner.
    expect(shape(0, 1, 2, 4, 6, 8, 9, 10)).toEqual([2, 8]); // Around a hole.
    expect(shape(3, 4)).toEqual([2, 8]); // The end of a row and the start of the next.
  });
});

describe('connectionPath', () => {
  it('joins separate parts by the shortest lines, from edge to edge', () => {
    expect(connectionPath(new Set([0, 1, 4]), size, 0.1)).toBe('');
    expect(numbersIn(connectionPath(new Set([0, 2]), size, 0.1))).toEqual([0.9, 0.5, 2.1, 0.5].map((n) => expect.closeTo(n)));
    expect(connectionPath(new Set([0, 2, 10, 15]), size, 0.1).split('M')).toHaveLength(4);
  });
});

it('draws outlines that share cells at different depths', () => {
  const sets = [[0, 1], [1, 2], [2, 3], [1, 5], [9]].map((cells) => new Set(cells));
  expect(findLevels(sets)).toEqual([0, 1, 0, 2, 0]);
});
