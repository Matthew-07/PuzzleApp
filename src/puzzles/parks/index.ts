import type { ExplainedLogic, Explanation, LogicResult } from '../types';
import { countSolutions } from './exhaustive';
import { generatePuzzle } from './generate';
import { explain } from './explain';
import { findHint } from './hint';
import { gradedVariants, replaced } from './graded';
import { boardFor, variants } from './levels';
import { solveLogically } from './logic';
import { applyMove, findMistakes, initialState, isComplete, isNote } from './play';
import { scoreRoutes } from './routes';
import { toDifficulty } from '../score';
import type { ParksMove, ParksPuzzle, ParksState, ParksStep, ParksVariant } from './types';

export { ruledOutCells, visibleOutlines } from './play';
export type * from './types';

/** Increase whenever the same seed would give a different puzzle, including by grading. */
const generatorVersion = 1;

type ParksLogic = Omit<
  ExplainedLogic<ParksPuzzle, ParksState, ParksMove, ParksStep, ParksVariant>,
  'explain'
> & {
  /** Counts solutions exhaustively, stopping at `limit`. */
  countSolutions(puzzle: ParksPuzzle, limit: number): number;
  /** Solves using only human techniques, easiest first. */
  solveLogically(puzzle: ParksPuzzle): LogicResult<ParksStep>;
  explain(puzzle: ParksPuzzle): Required<Explanation<ParksStep>>;
};

export const parks: ParksLogic = {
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
  findHint,
  score: (puzzle) => toDifficulty(scoreRoutes(puzzle)),
  initialState,
  applyMove,
  isComplete,
  findMistakes,
  isNote,
};
