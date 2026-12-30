import { filling, type FillMove, type FillState } from '../filling';
import type { PuzzleLogic, Variant } from '../types';
import { generatePuzzle } from './generate';
import type { IslandsPuzzle } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

/** Without difficulties for now: the puzzles are random and not graded. */
const variants: readonly Variant[] = [6, 8, 10].map((size) => ({ id: `${size}x${size}`, size }));

export const islands: PuzzleLogic<IslandsPuzzle, FillState, FillMove> = {
  ...filling,
  id: 'islands',
  generatorVersion,
  variants,
  replaced: {},

  generate(variantId, seed) {
    const variant = variants.find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Islands variant: ${variantId}`);
    return generatePuzzle(variant.size, seed, generatorVersion);
  },
};
