import { describe, expect, it } from 'vitest';
import { parks, ruledOutCells, visibleOutlines, type ParksPuzzle } from '../src/puzzles/parks';

// Regions   Solution
// 0 0 1 1   . x . .
// 0 1 1 1   . . . x
// 2 2 3 1   x . . .
// 2 3 3 3   . . x .
const puzzle: ParksPuzzle = {
  size: 4,
  k: 1,
  regions: [0, 0, 1, 1, 0, 1, 1, 1, 2, 2, 3, 1, 2, 3, 3, 3],
  solution: [1, 7, 8, 14],
};
const start = parks.initialState(puzzle);
const mark = (cells: number[], kind: 'empty' | 'cross' | 'piece', state = start) =>
  parks.applyMove(puzzle, state, { cells, mark: kind });
const outline = (id: number, cells: number[], state = start) =>
  parks.applyMove(puzzle, state, { outline: id, cells });

it('rejects an unknown variant', () => {
  expect(() => parks.generate('easy-99-k1', 'x')).toThrow('Unknown Parks variant');
});

it('does not number regions in the order of their pieces', () => {
  // The number decides the colour, so it would give the solution away.
  let inOrder = 0;
  for (let index = 0; index < 50; index++) {
    const { regions, solution } = parks.generate('easy-6-k1', `order-${index}`);
    if (regions[solution[0]!] === 0) inOrder++;
  }
  expect(inOrder).toBeLessThan(25);
});

describe('applyMove', () => {
  it('leaves the old state alone', () => {
    const next = mark([0, 1], 'cross');
    expect(next.marks.slice(0, 3)).toEqual(['cross', 'cross', 'empty']);
    expect(start.marks.every((value) => value === 'empty')).toBe(true);
  });

  it('returns the same state when nothing changes', () => {
    const next = mark([3], 'cross');
    expect(mark([3], 'cross', next)).toBe(next);
    expect(mark([], 'piece', next)).toBe(next);
  });
});

describe('isComplete', () => {
  it('needs exactly the right pieces and ignores crosses', () => {
    expect(parks.isComplete(puzzle, start)).toBe(false);
    expect(parks.isComplete(puzzle, mark([1, 7, 8], 'piece'))).toBe(false);
    const done = mark([1, 7, 8, 14], 'piece');
    expect(parks.isComplete(puzzle, done)).toBe(true);
    expect(parks.isComplete(puzzle, mark([0, 2], 'cross', done))).toBe(true);
    expect(parks.isComplete(puzzle, mark([0], 'piece', done))).toBe(false);
  });
});

describe('findMistakes', () => {
  it('reports wrong pieces and wrong crosses only', () => {
    const state = mark([1, 2], 'cross', mark([0, 7], 'piece'));
    expect(parks.findMistakes(puzzle, state)).toEqual([{ cell: 0 }, { cell: 1 }]);
  });

  it('reports outlines in view without exactly one piece', () => {
    const outlined = outline(2, [0, 2], outline(1, [1, 7], outline(3, [0, 1])));
    expect(parks.findMistakes(puzzle, outlined)).toEqual([{ note: 1 }, { note: 2 }]);
    // Once it has a piece it is no longer shown.
    expect(parks.findMistakes(puzzle, mark([7], 'piece', outlined))).toEqual([{ note: 2 }]);
  });
});

describe('outlines', () => {
  it('can be drawn, changed and removed', () => {
    const drawn = outline(1, [4, 5]);
    expect(drawn.outlines).toEqual([{ id: 1, cells: [4, 5], colour: 0 }]);
    expect(outline(1, [5, 4], drawn)).toBe(drawn);
    expect(outline(1, [4, 15], drawn).outlines).toEqual([{ id: 1, cells: [4, 15], colour: 0 }]);
    expect(outline(1, [], drawn).outlines).toEqual([]);
    expect(outline(9, [], drawn)).toBe(drawn);
    expect(start.outlines).toEqual([]);
  });

  it('get colours that are not in view, as long as there are any', () => {
    let state = start;
    for (let id = 1; id <= 6; id++) state = outline(id, [id], state);
    expect(state.outlines.map(({ colour }) => colour)).toEqual([0, 1, 2, 3, 4, 5]);
    // The third one is done, so its colour is free again.
    expect(outline(7, [9], mark([3], 'piece', state)).outlines.at(-1)!.colour).toBe(2);
    expect(outline(7, [9], outline(5, [], state)).outlines.at(-1)!.colour).toBe(4);
  });

  it('leave out crossed cells, and show everything if none are left', () => {
    const drawn = outline(1, [4, 5, 6]);
    const left = (state: typeof start, ruledOut?: Set<number>) =>
      visibleOutlines(state, ruledOut).map((each) => [...each.left]);
    expect(left(mark([5], 'cross', drawn))).toEqual([[4, 6]]);
    expect(left(mark([5], 'cross', drawn), new Set([4]))).toEqual([[6]]);
    expect(left(mark([4, 5, 6], 'cross', drawn))).toEqual([[4, 5, 6]]);
    expect(left(mark([5], 'piece', drawn))).toEqual([]);
  });

  it('are cleared along with the marks', () => {
    const clear = { clear: true } as const;
    expect(parks.applyMove(puzzle, start, clear)).toBe(start);
    expect(parks.applyMove(puzzle, outline(1, [3]), clear)).toEqual(start);
    expect(parks.applyMove(puzzle, mark([3], 'cross'), clear)).toEqual(start);
  });

  it('are the only moves that are notes', () => {
    expect(parks.isNote({ outline: 1, cells: [3] })).toBe(true);
    expect(parks.isNote({ cells: [3], mark: 'cross' })).toBe(false);
    expect(parks.isNote({ clear: true })).toBe(false);
  });
});

describe('ruledOutCells', () => {
  it('covers touching cells and finished groups', () => {
    // Row 0, column 1, region 0, and the cells touching cell 1.
    expect(ruledOutCells(puzzle, mark([1], 'piece'))).toEqual([0, 2, 3, 4, 5, 6, 9, 13]);
    expect(ruledOutCells(puzzle, start)).toEqual([]);
  });

  it('rules out only touching cells until a group has all k pieces', () => {
    const two: ParksPuzzle = { size: 8, k: 2, regions: new Array(64).fill(0), solution: [] };
    const one = parks.applyMove(two, parks.initialState(two), { cells: [0], mark: 'piece' });
    expect(ruledOutCells(two, one)).toEqual([1, 8, 9]);
  });
});
