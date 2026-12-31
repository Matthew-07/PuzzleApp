import { describe, expect, it } from 'vitest';
import { numbers } from '../src/puzzles/numbers';
import { sudoku, type SudokuPuzzle } from '../src/puzzles/sudoku';
import { solve } from '../src/puzzles/sudoku/solve';
import { findBoards, groupsOf } from './number-checks';

const count = Number(process.env['PUZZLES_PER_VARIANT'] ?? 30);
const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const boardsOf = ({ size, givens }: SudokuPuzzle, most: number) =>
  findBoards({
    size,
    groups: groupsOf(size, [3, 3]),
    options: givens.map((given) => (given === null ? digits : [given])),
  }, most);

/** In rows, with a dot for an empty cell. */
const draw = ({ givens }: SudokuPuzzle) =>
  givens.map((given, cell) => `${given ?? '.'}${cell % 9 === 8 ? '\n' : ''}`).join('');

describe.each(sudoku.variants.map(({ id }) => id))('sudoku %s', (id) => {
  const puzzles = Array.from({ length: count }, (_, seed) => sudoku.generate(id, `test-${seed}`));

  it('has one solution, counted without the solver', () => {
    for (const puzzle of puzzles) expect(boardsOf(puzzle, 2)).toEqual([puzzle.solution]);
  });

  it('can be solved with the steps of its level', () => {
    for (const { givens } of puzzles) {
      expect(solve(givens).isSolved).toBe(true);
      const { isSolved } = solve(givens, true);
      expect(isSolved).toBe(id === '9x9');
      if (id !== '9x9') expect(solve(givens).harderSteps).toBeGreaterThanOrEqual(3);
    }
  });

  it('has a pattern that is the same upside down', () => {
    for (const { givens } of puzzles) {
      const pattern = givens.map((given) => given !== null);
      expect([...pattern].reverse()).toEqual(pattern);
      const number = pattern.filter(Boolean).length;
      expect(number).toBeGreaterThanOrEqual(17);
      expect(number).toBeLessThanOrEqual(40);
    }
  });

  it('never points out part of a solution', () => {
    for (const puzzle of puzzles) {
      let state = sudoku.initialState(puzzle);
      expect(sudoku.findConflicts!(puzzle, state)).toEqual([]);
      for (const [cell, value] of puzzle.solution.entries()) {
        state = sudoku.applyMove(puzzle, state, { cell, value });
        expect(sudoku.findConflicts!(puzzle, state)).toEqual([]);
        expect(sudoku.findMistakes(puzzle, state)).toEqual([]);
      }
      expect(sudoku.isComplete(puzzle, state)).toBe(true);
    }
  });

  it('gives the same puzzle for the same seed', () => {
    expect(sudoku.generate(id, 'test-0')).toEqual(puzzles[0]);
    expect(new Set(puzzles.map(draw)).size).toBe(count);
    expect(`\n${draw(puzzles[0]!)}`).toMatchSnapshot();
  });
});

describe('equal digits in sudoku', () => {
  it('points out all of them, also those that are given', () => {
    const puzzle = sudoku.generate('9x9', 'conflicts');
    const cell = puzzle.givens.findIndex((given) => given !== null);
    const value = puzzle.givens[cell]!;
    const empty = puzzle.givens.findIndex(
      (given, other) => given === null && Math.floor(other / 9) === Math.floor(cell / 9),
    );
    const state = numbers.applyMove(puzzle, sudoku.initialState(puzzle), { cell: empty, value });
    const found = sudoku.findConflicts!(puzzle, state);
    expect(found).toContainEqual({ cell });
    expect(found).toContainEqual({ cell: empty });
  });

  it('refuses unknown variants', () => {
    expect(() => sudoku.generate('4x4', 'x')).toThrow('Unknown Sudoku variant');
  });
});
