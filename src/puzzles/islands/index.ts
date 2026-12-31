import { filling } from '../filling';
import type { PuzzleLogic, Variant } from '../types';
import { generatePuzzle } from './generate';
import { applyMove, findMistakes, initialState, isNote } from './play';
import type { IslandsMove, IslandsPuzzle, IslandsState } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

/** Without difficulties for now: the puzzles are random and not graded. */
const variants: readonly Variant[] = [8, 10, 12].map(toVariant);
/** No longer offered, but their seeds still work. */
const retired: readonly Variant[] = [6].map(toVariant);

function toVariant(size: number): Variant {
  return { id: `${size}x${size}`, size };
}

export const islands: PuzzleLogic<IslandsPuzzle, IslandsState, IslandsMove> = {
  id: 'islands',
  generatorVersion,
  variants,
  replaced: { '6x6': '8x8' },

  generate(variantId, seed) {
    const variant = [...variants, ...retired].find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Islands variant: ${variantId}`);
    return generatePuzzle(variant.size, seed, generatorVersion);
  },
  initialState,
  applyMove,
  isComplete: filling.isComplete,
  findMistakes,
  isNote,
};
