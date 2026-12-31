import { numbers } from '../numbers';
import type { PuzzleLogic, Variant } from '../types';
import { generatePuzzle } from './generate';
import { findConflicts } from './play';
import type { KillerMove, KillerPuzzle, KillerState } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

/** Without difficulties for now: the puzzles are random and not graded. */
const variants: readonly Variant[] = [6, 9].map((size) => ({ id: `${size}x${size}`, size }));

export const killer: PuzzleLogic<KillerPuzzle, KillerState, KillerMove> = {
  id: 'killer',
  generatorVersion,
  variants,
  replaced: {},

  generate(variantId, seed) {
    const variant = variants.find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Killer Sudoku variant: ${variantId}`);
    return generatePuzzle(variant.size, seed, generatorVersion);
  },
  ...numbers,
  findConflicts,
};
