import { describe, expect, it } from 'vitest';
import {
  cellsOfEdge,
  clearEdges,
  countEdges,
  drawing,
  edgeBetween,
  edgesAtPoint,
  edgesOfCell,
  markAlong,
  placeOfEdge,
  pointsOfEdge,
} from '../src/puzzles/edges';
import type { FillMark, FillRules } from '../src/puzzles/filling';

const all = (count: number) => Array.from({ length: count }, (_, index) => index);

describe('numbering', () => {
  it('goes across first and then down, as in saved games', () => {
    // +-0-+-1-+
    // 6   7   8
    // +-2-+-3-+
    // 9  10  11
    // +-4-+-5-+
    expect(countEdges(2)).toBe(12);
    expect(all(4).map((cell) => edgesOfCell(2, cell))).toEqual([
      [0, 7, 2, 6], [1, 8, 3, 7], [2, 10, 4, 9], [3, 11, 5, 10],
    ]);
    expect(placeOfEdge(2, 3)).toEqual({ x: 1, y: 1, isAcross: true });
    expect(placeOfEdge(2, 11)).toEqual({ x: 2, y: 1, isAcross: false });
    expect([0, 2, 7, 11].map((edge) => cellsOfEdge(2, edge))).toEqual([
      [null, 0], [0, 2], [0, 1], [3, null],
    ]);
    expect([3, 7].map((edge) => pointsOfEdge(2, edge))).toEqual([[4, 5], [1, 4]]);
    expect(edgesAtPoint(2, 4).sort((a, b) => a - b)).toEqual([2, 3, 7, 10]);
    expect(edgesAtPoint(2, 8).sort((a, b) => a - b)).toEqual([5, 11]);
  });

  it.each([1, 3, 7, 11])('fits together on boards of %i', (size) => {
    for (const cell of all(size * size)) {
      for (const edge of edgesOfCell(size, cell)) expect(cellsOfEdge(size, edge)).toContain(cell);
    }
    for (const edge of all(countEdges(size))) {
      const [from, to] = pointsOfEdge(size, edge);
      expect(edgeBetween(size, from, to)).toBe(edge);
      expect(edgeBetween(size, to, from)).toBe(edge);
      for (const point of [from, to]) expect(edgesAtPoint(size, point)).toContain(edge);
    }
    const meetings = all((size + 1) ** 2).flatMap((point) => edgesAtPoint(size, point));
    expect(meetings.length).toBe(2 * countEdges(size));
  });
});

describe('drawing', () => {
  const puzzle = { size: 2, solution: [0, 2, 6, 7] };
  const start = drawing.initialState(puzzle);

  it('draws, crosses out and clears', () => {
    const next = drawing.applyMove(puzzle, start, { edges: [0, 2, 6], mark: 'filled' });
    expect(drawing.applyMove(puzzle, next, { edges: [0], mark: 'filled' })).toBe(next);
    expect(drawing.isComplete(puzzle, next)).toBe(false);
    const done = drawing.applyMove(puzzle, next, { edges: [7], mark: 'filled' });
    expect(drawing.isComplete(puzzle, done)).toBe(true);
    // Crosses don't matter, but another line does.
    const crossed = drawing.applyMove(puzzle, done, { edges: [1], mark: 'cross' });
    expect(drawing.isComplete(puzzle, crossed)).toBe(true);
    const more = drawing.applyMove(puzzle, done, { edges: [1], mark: 'filled' });
    expect(drawing.isComplete(puzzle, more)).toBe(false);
    expect(drawing.applyMove(puzzle, more, clearEdges(puzzle))).toEqual(start);
  });

  it('reports lines and crosses that contradict the solution', () => {
    let state = drawing.applyMove(puzzle, start, { edges: [0, 5], mark: 'filled' });
    state = drawing.applyMove(puzzle, state, { edges: [2, 8], mark: 'cross' });
    expect(drawing.findMistakes(puzzle, state)).toEqual([{ edge: 2 }, { edge: 5 }]);
  });
});

describe('markAlong', () => {
  const rules: FillRules = { ruledOut: () => new Set(), crossesFirst: false };
  const marks: FillMark[] = ['empty', 'filled', 'cross', 'empty', 'cross', 'empty'];

  it('gives the first edge what a tap would, and others the same', () => {
    expect(markAlong(marks, [0], rules)).toEqual({ edges: [0], mark: 'filled' });
    expect(markAlong(marks, [0, 1, 2, 3], rules)).toEqual({ edges: [0, 3], mark: 'filled' });
    expect(markAlong(marks, [1, 0, 2, 3], rules)).toEqual({ edges: [1, 0, 3], mark: 'cross' });
    expect(markAlong(marks, [2, 1, 3, 4], rules)).toEqual({ edges: [2, 4], mark: 'empty' });
    expect(markAlong(marks, [], rules).edges).toEqual([]);
  });

  it('leaves automatic crosses alone, also those that come up on the way', () => {
    const after: FillRules = {
      ...rules,
      ruledOut: (now) => new Set(now[0] === 'filled' ? [3] : []),
    };
    expect(markAlong(marks, [0, 3, 5], after)).toEqual({ edges: [0, 5], mark: 'filled' });
  });
});
