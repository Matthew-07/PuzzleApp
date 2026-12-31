import { filling, type FillMove, type FillState } from '../filling';
import type { PuzzleLogic, Variant } from '../types';
import { generatePuzzle } from './generate';
import { findConflicts } from './play';
import type { LitsPuzzle } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

/**
 * Areas have 7 cells on average. With larger ones it takes much longer to find a puzzle, and
 * more pieces hardly fit.
 */
const areaCounts: Record<number, number> = { 8: 9, 10: 15, 12: 21 };

const variants: readonly Variant[] = Object.keys(areaCounts).map((size) => ({
  id: `${size}x${size}`,
  size: Number(size),
}));

export const lits: PuzzleLogic<LitsPuzzle, FillState, FillMove> = {
  ...filling,
  id: 'lits',
  generatorVersion,
  variants,
  replaced: {},

  generate(variantId, seed) {
    const variant = variants.find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown LITS variant: ${variantId}`);
    const { size } = variant;
    return generatePuzzle({ size, areaCount: areaCounts[size]! }, seed, generatorVersion);
  },
  findConflicts,
};
