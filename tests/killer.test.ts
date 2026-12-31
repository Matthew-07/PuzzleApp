import { describe, expect, it } from 'vitest';
import { cageOutline } from '../src/board/cages';
import { growCages } from '../src/puzzles/cages';
import { bitOf, randomDigits } from '../src/puzzles/candidates';
import { isConnected } from '../src/puzzles/cells';
import { killer, type KillerPuzzle, type SumCage } from '../src/puzzles/killer';
import { findLeftOver, shapeOf, solve } from '../src/puzzles/killer/solve';
import { createRng } from '../src/puzzles/random';
import type { Mistake } from '../src/puzzles/types';
import { findKillerBoards } from './killer-count';
import { findBoards, groupsOf } from './number-checks';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);
const sumOf = (digits: readonly number[]) => digits.reduce((sum, digit) => sum + digit, 0);

/** The letter of each cell's cage in rows, and the sums. */
const draw = ({ size, cages }: KillerPuzzle) => {
  const letters = Array.from({ length: size * size }, (_, cell) =>
    String.fromCharCode(65 + cages.findIndex(({ cells }) => cells.includes(cell))),
  );
  const rows = Array.from({ length: size }, (_, row) => letters.slice(row * size, (row + 1) * size).join(''));
  return `\n${rows.join('\n')}\n${cages.map(({ sum }) => sum).join(' ')}\n`;
};

/** Random cages as they are, most of which leave several solutions. */
function randomCages(size: number, seed: string): SumCage[] {
  const rng = createRng(seed);
  const solution = randomDigits(shapeOf(size).grid, rng);
  const weights = [10, 40, 30, 20];
  return growCages(size, solution, { weights, mayRepeat: false }, rng).map((cells) => ({
    cells,
    sum: sumOf(cells.map((cell) => solution[cell]!)),
  }));
}

describe('the independent count', () => {
  it('finds the same boards as trying every digit', () => {
    let several = 0;
    for (let seed = 0; seed < count; seed++) {
      const cages = randomCages(6, `count ${seed}`);
      const cageOf = Array.from({ length: 36 }, (_, cell) => cages.find(({ cells }) => cells.includes(cell))!);
      const all = findBoards(
        {
          size: 6,
          groups: [...groupsOf(6, [2, 3]), ...cages.map(({ cells }) => cells)],
          options: cageOf.map(() => [1, 2, 3, 4, 5, 6]),
          isPossible: (digits, changed) => {
            const { cells, sum } = cageOf[changed]!;
            const filled = cells.map((cell) => digits[cell]!);
            return filled.includes(0) ? sumOf(filled) < sum : sumOf(filled) === sum;
          },
        },
        2000,
        100_000,
      );
      if (!all || all.length === 2000) continue;
      if (all.length > 1) several++;
      const found = findKillerBoards({ size: 6, cages }, Infinity)!;
      expect(found.map(String).sort()).toEqual(all.map(String).sort());
    }
    expect(several).toBeGreaterThan(count / 4);
  });
});

describe('solving killer sudoku', () => {
  it('never loses a solution, and only finishes if there is one', () => {
    let several = 0;
    for (let seed = 0; seed < count * 4; seed++) {
      const cages = randomCages(6, `solve ${seed}`);
      const boards = findKillerBoards({ size: 6, cages }, 500)!;
      const { candidates, isSolved, open } = solve(6, cages);
      for (const digits of boards) {
        expect(digits.every((digit, cell) => candidates[cell]! & bitOf(digit))).toBe(true);
        for (const { cells, target } of findLeftOver(6, cages)) {
          expect(sumOf(cells.map((cell) => digits[cell]!))).toBe(target);
        }
      }
      if (isSolved) expect(boards).toHaveLength(1);
      expect(open === 0).toBe(isSolved);
      if (boards.length > 1) several++;
    }
    expect(several).toBeGreaterThan(count);
  });

  it('knows the sum of the cells that cages leave over from a row or reach out with', () => {
    // The first row has a cage of two and one of three, and one cell of a cage that goes down.
    const cages: SumCage[] = [
      { cells: [0, 1], sum: 5 },
      { cells: [2, 3, 4], sum: 12 },
      { cells: [5, 11], sum: 7 },
      { cells: [6, 7, 8, 9, 10], sum: 18 },
      ...shapeOf(6).grid.rows.slice(2).map((cells) => ({ cells: [...cells], sum: 21 })),
    ];
    const found = findLeftOver(6, cages).map(({ cells, target }) => [cells, target]);
    expect(found).toContainEqual([[5], 21 - 5 - 12]);
    expect(found).toContainEqual([[11], 5 + 12 + 7 - 21]);
  });
});

describe.each(killer.variants)('killer sudoku $id', ({ id, size }) => {
  const puzzles = Array.from({ length: count }, (_, seed) => killer.generate(id, `test-${seed}`));

  it('has connected cages of two to five different digits that make their sum', () => {
    for (const { solution, cages } of puzzles) {
      expect(cages.flatMap(({ cells }) => cells).sort((a, b) => a - b)).toEqual([...solution.keys()]);
      for (const { cells, sum } of cages) {
        const digits = cells.map((cell) => solution[cell]!);
        expect(sumOf(digits)).toBe(sum);
        expect(new Set(digits).size).toBe(cells.length);
        expect(isConnected(size, cells)).toBe(true);
        expect(cells.length).toBeGreaterThanOrEqual(2);
        expect(cells.length).toBeLessThanOrEqual(5);
      }
    }
  });

  it('can be solved without guessing', () => {
    for (const { cages } of puzzles) expect(solve(size, cages).isSolved).toBe(true);
  });

  it('has one solution, counted without the solver', () => {
    for (const puzzle of puzzles) expect(findKillerBoards(puzzle, 2)).toEqual([puzzle.solution]);
  });

  it('never points out part of a solution', () => {
    for (const puzzle of puzzles) {
      let state = killer.initialState(puzzle);
      const order = createRng('order').shuffle([...puzzle.solution.keys()]);
      for (const cell of order) {
        state = killer.applyMove(puzzle, state, { cell, value: puzzle.solution[cell]! });
        expect(killer.findConflicts!(puzzle, state)).toEqual([]);
      }
      expect(killer.isComplete(puzzle, state)).toBe(true);
    }
  });

  it('gives the same puzzle for the same seed', () => {
    expect(killer.generate(id, 'test-0')).toEqual(puzzles[0]);
    expect(new Set(puzzles.map(draw)).size).toBe(count);
    expect(draw(puzzles[0]!)).toMatchSnapshot();
  });
});

describe('broken rules in killer sudoku', () => {
  const puzzle: KillerPuzzle = {
    size: 6,
    solution: [],
    cages: [
      { cells: [0, 1, 7], sum: 9 },
      { cells: [2, 3], sum: 4 },
    ],
  };
  const conflictsOf = (values: Record<number, number>) => {
    let state = killer.initialState(puzzle);
    for (const [cell, value] of Object.entries(values)) {
      state = killer.applyMove(puzzle, state, { cell: Number(cell), value });
    }
    return killer.findConflicts!(puzzle, state);
  };
  const all = (clue: number, ...cells: number[]): Mistake[] => [{ clue }, ...cells.map((cell) => ({ cell }))];

  it('points out a cage that is over its sum, or has no room left', () => {
    expect(conflictsOf({ 0: 6, 1: 4 })).toEqual(all(0, 0, 1));
    expect(conflictsOf({ 0: 6, 1: 3 })).toEqual(all(0, 0, 1));
    expect(conflictsOf({ 0: 6, 1: 2 })).toEqual([]);
  });

  it('points out a full cage with the wrong sum', () => {
    expect(conflictsOf({ 0: 6, 1: 1, 7: 2 })).toEqual([]);
    expect(conflictsOf({ 0: 5, 1: 1, 7: 2 })).toEqual(all(0, 0, 1, 7));
  });

  it('points out equal digits in a cage, also out of line', () => {
    expect(conflictsOf({ 0: 3, 7: 3 })).toEqual([{ cell: 0 }, { cell: 7 }]);
  });

  it('refuses unknown variants', () => {
    expect(() => killer.generate('4x4', 'x')).toThrow('Unknown Killer Sudoku variant');
  });
});

describe('the line around a cage', () => {
  /** With whole numbers for the edges of cells, by moving the line back to them. */
  const cornersOf = (cells: number[]) =>
    cageOutline(6, cells)
      .slice(1, -1)
      .split('L')
      .map((corner) => corner.split(' ').map((each) => Math.round(Number(each))).join(' '));

  it('goes around every corner once', () => {
    expect(cornersOf([0])).toEqual(['1 0', '1 1', '0 1', '0 0']);
    expect(cornersOf([0, 1])).toEqual(['2 0', '2 1', '0 1', '0 0']);
    expect(cornersOf([0, 1, 7])).toEqual(['2 0', '2 2', '1 2', '1 1', '0 1', '0 0']);
    // To the left of where it starts.
    expect(cornersOf([1, 6, 7])).toEqual(['2 0', '2 2', '0 2', '0 1', '1 1', '1 0']);
    // Around a cell of another cage, and a cross.
    expect(cornersOf([0, 1, 6, 12, 13])).toEqual(['2 0', '2 1', '1 1', '1 2', '2 2', '2 3', '0 3', '0 0']);
    expect(cornersOf([1, 6, 7, 8, 13])).toHaveLength(12);
  });

  it('stays inside the cells', () => {
    const numbers = cageOutline(6, [0]).match(/[\d.]+/g)!.map(Number);
    expect(numbers).toHaveLength(8);
    for (const each of numbers) expect(Math.min(each, 1 - each)).toBeCloseTo(0.07);
  });
});
