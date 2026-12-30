import type { PuzzleLogic, Variant } from '../types';
import { generatePuzzle } from './generate';
import { applyMove, findMistakes, initialState, isComplete } from './play';
import type { NonogramMove, NonogramPuzzle, NonogramState } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

/** Without difficulties for now: the puzzles are random and not graded. */
const variants: readonly Variant[] = [8, 10, 12].map((size) => ({ id: `${size}x${size}`, size }));

export const nonograms: PuzzleLogic<NonogramPuzzle, NonogramState, NonogramMove> = {
  id: 'nonograms',
  generatorVersion,
  variants,
  replaced: { '5x5': '8x8', '15x15': '12x12' },

  generate(variantId, seed) {
    const variant = variants.find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Nonograms variant: ${variantId}`);
    return generatePuzzle(variant.size, seed, generatorVersion);
  },
  initialState,
  applyMove,
  isComplete,
  findMistakes,
  isNote: () => false,
};
