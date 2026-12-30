import type { PuzzleLogic, Variant } from '../types';
import { generatePuzzle } from './generate';
import { applyMove, findMistakes, initialState, isComplete } from './play';
import type { BridgesMove, BridgesPuzzle, BridgesState } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

/** Without difficulties for now: the puzzles are random and not graded. */
const variants: readonly Variant[] = [7, 9, 11].map((size) => ({ id: `${size}x${size}`, size }));

export const bridges: PuzzleLogic<BridgesPuzzle, BridgesState, BridgesMove> = {
  id: 'bridges',
  generatorVersion,
  variants,
  replaced: {},

  generate(variantId, seed) {
    const variant = variants.find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Bridges variant: ${variantId}`);
    return generatePuzzle(variant.size, seed, generatorVersion);
  },
  initialState,
  applyMove,
  isComplete,
  findMistakes,
  isNote: () => false,
};
