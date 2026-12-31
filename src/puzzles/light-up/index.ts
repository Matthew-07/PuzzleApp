import { filling, type FillMove, type FillState } from '../filling';
import type { PuzzleLogic, Variant } from '../types';
import { generatePuzzle } from './generate';
import { findConflicts } from './play';
import type { LightUpPuzzle } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

/** Without difficulties for now: the puzzles are random and not graded. */
const variants: readonly Variant[] = [8, 10, 12].map((size) => ({ id: `${size}x${size}`, size }));

/** Bulbs are filled cells. */
export const lightUp: PuzzleLogic<LightUpPuzzle, FillState, FillMove> = {
  ...filling,
  id: 'light-up',
  generatorVersion,
  variants,
  replaced: {},

  generate(variantId, seed) {
    const variant = variants.find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Light Up variant: ${variantId}`);
    return generatePuzzle(variant.size, seed, generatorVersion);
  },
  findConflicts,
};
