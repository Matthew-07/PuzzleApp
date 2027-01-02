import { filling, type FillMove, type FillState } from '../filling';
import type { ExplainedLogic, Variant } from '../types';
import { explain, findHint } from './explain';
import { generatePuzzle } from './generate';
import type { NonogramStep } from './steps';
import type { NonogramPuzzle } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

/** Without difficulties for now: the puzzles are random and not graded. */
const variants: readonly Variant[] = [8, 10, 12].map(toVariant);
/** No longer offered, but their seeds still work. */
const retired: readonly Variant[] = [5, 15].map(toVariant);

function toVariant(size: number): Variant {
  return { id: `${size}x${size}`, size };
}

export const nonograms: ExplainedLogic<NonogramPuzzle, FillState, FillMove, NonogramStep> = {
  ...filling,
  id: 'nonograms',
  generatorVersion,
  variants,
  replaced: { '5x5': '8x8', '15x15': '12x12' },

  generate(variantId, seed) {
    const variant = [...variants, ...retired].find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Nonograms variant: ${variantId}`);
    return generatePuzzle(variant.size, seed, generatorVersion);
  },
  explain,
  findHint,
};
