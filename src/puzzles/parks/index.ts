import type { ExplainedLogic } from '../types';
import { countSolutions } from './exhaustive';
import { generatePuzzle } from './generate';
import { explain } from './explain';
import { gradedVariants, replaced } from './graded';
import { boardFor, variants } from './levels';
import { solveLogically } from './logic';
import { applyMove, findMistakes, initialState, isComplete, isNote } from './play';
import { scoreRoutes } from './routes';
import { toDifficulty } from './score';
import type { ParksMove, ParksPuzzle, ParksState, ParksStep, ParksVariant } from './types';

export { nextStep } from './logic';
export { ruledOutCells, visibleOutlines } from './play';
export type * from './types';

/** Increase whenever the same seed would give a different puzzle, including by grading. */
const generatorVersion = 1;

export const parks: ExplainedLogic<ParksPuzzle, ParksState, ParksMove, ParksStep, ParksVariant> = {
  id: 'parks',
  generatorVersion,
  variants,
  replaced,

  generate(variantId, seed) {
    const graded = gradedVariants.find(({ id }) => id === variantId);
    if (graded) return generatePuzzle(graded, seed, generatorVersion).puzzle;
    const chosen = variants.find(({ id }) => id === variantId);
    if (!chosen) throw new Error(`Unknown Parks variant: ${variantId}`);
    const puzzle = boardFor(chosen, seed, generatorVersion);
    if (!puzzle) throw new Error(`Seed ${seed} gives no ${variantId} puzzle`);
    return puzzle;
  },
  countSolutions,
  solveLogically: (puzzle) => solveLogically(puzzle),
  explain,
  score: (puzzle) => toDifficulty(scoreRoutes(puzzle)),
  initialState,
  applyMove,
  isComplete,
  findMistakes,
  isNote,
};
