import { drawing } from '../edges';
import type { PuzzleLogic, Variant } from '../types';
import { generatePuzzle } from './generate';
import { findConflicts } from './play';
import type { SlitherlinkMove, SlitherlinkPuzzle, SlitherlinkState } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

/** Without difficulties for now: the puzzles are random and not graded. */
const variants: readonly Variant[] = [7, 9, 11].map((size) => ({ id: `${size}x${size}`, size }));

export const slitherlink: PuzzleLogic<SlitherlinkPuzzle, SlitherlinkState, SlitherlinkMove> = {
  id: 'slitherlink',
  generatorVersion,
  variants,
  replaced: {},

  generate(variantId, seed) {
    const variant = variants.find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Slitherlink variant: ${variantId}`);
    return generatePuzzle(variant.size, seed, generatorVersion);
  },
  ...drawing,
  findConflicts,
};
