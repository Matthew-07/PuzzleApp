import { findEqualDigits, numbers } from '../numbers';
import type { PuzzleLogic, Variant } from '../types';
import { generatePuzzle } from './generate';
import { grid, size } from './solve';
import type { SudokuMove, SudokuPuzzle, SudokuState } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

const variants: readonly Variant[] = [
  { id: '9x9', difficulty: 'medium', size },
  { id: 'hard-9x9', difficulty: 'hard', size },
];

export const sudoku: PuzzleLogic<SudokuPuzzle, SudokuState, SudokuMove> = {
  id: 'sudoku',
  generatorVersion,
  variants,
  replaced: {},

  generate(variantId, seed) {
    const variant = variants.find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Sudoku variant: ${variantId}`);
    return generatePuzzle(variant.difficulty === 'hard', seed, generatorVersion);
  },
  ...numbers,
  findConflicts: (_puzzle, state) => findEqualDigits(state, grid.peers),
};
