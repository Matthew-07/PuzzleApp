import { numbers, type NumberMove, type NumberState } from '../numbers';
import type { PuzzleLogic, Variant } from '../types';
import { findConflicts } from './conflicts';
import { generatePuzzle } from './generate';
import type { CalcudokuPuzzle } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

/** Without difficulties for now: the puzzles are random and not graded. */
const variants: readonly Variant[] = [5, 6, 7, 8].map((size) => ({ id: `${size}x${size}`, size }));

export const calcudoku: PuzzleLogic<CalcudokuPuzzle, NumberState, NumberMove> = {
  ...numbers,
  id: 'calcudoku',
  generatorVersion,
  variants,
  replaced: {},

  generate(variantId, seed) {
    const variant = variants.find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Calcudoku variant: ${variantId}`);
    return generatePuzzle(variant.size, seed, generatorVersion);
  },
  findConflicts,
};
