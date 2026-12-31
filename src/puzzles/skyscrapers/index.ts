import { numbers } from '../numbers';
import type { PuzzleLogic, Variant } from '../types';
import { generatePuzzle } from './generate';
import { applyMove, findConflicts, initialState } from './play';
import type { SkyscrapersMove, SkyscrapersPuzzle, SkyscrapersState } from './types';

export type * from './types';

/** Increase whenever the same seed would give a different puzzle. */
const generatorVersion = 1;

/** Without difficulties for now: the puzzles are random and not graded. */
const variants: readonly Variant[] = [5, 6, 7, 8].map((size) => ({ id: `${size}x${size}`, size }));

export const skyscrapers: PuzzleLogic<SkyscrapersPuzzle, SkyscrapersState, SkyscrapersMove> = {
  id: 'skyscrapers',
  generatorVersion,
  variants,
  replaced: {},

  generate(variantId, seed) {
    const variant = variants.find(({ id }) => id === variantId);
    if (!variant) throw new Error(`Unknown Skyscrapers variant: ${variantId}`);
    return generatePuzzle(variant.size, seed, generatorVersion);
  },
  initialState,
  applyMove,
  isComplete: numbers.isComplete,
  findMistakes: numbers.findMistakes,
  findConflicts,
  // Marking a clue is only for keeping track.
  isNote: (move) => 'clue' in move || numbers.isNote(move),
};
