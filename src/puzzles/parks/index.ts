import type { Difficulty, PuzzleLogic } from '../types';
import { countSolutions } from './exhaustive';
import { generatePuzzle } from './generate';
import { explain } from './explain';
import { solveLogically } from './logic';
import { applyMove, findMistakes, initialState, isComplete } from './play';
import { scoreRoutes } from './routes';
import { toDifficulty } from './score';
import type { ParksMove, ParksPuzzle, ParksState, ParksStep, ParksVariant } from './types';

export { nextStep } from './logic';
export { ruledOutCells } from './play';
export type * from './types';

/** Increase whenever the same seed would give a different puzzle, including by grading. */
const generatorVersion = 1;

const variant = (difficulty: Difficulty, size: number, k: number): ParksVariant => ({
  id: `${difficulty}-${size}-k${k}`,
  difficulty,
  size,
  k,
});

const variants: readonly ParksVariant[] = [
  variant('easy', 6, 1),
  variant('easy', 7, 1),
  variant('medium', 7, 1),
  variant('medium', 8, 1),
  variant('hard', 9, 1),
  variant('hard', 10, 1),
  variant('medium', 9, 2),
  variant('hard', 9, 2),
  variant('hard', 10, 2),
  variant('expert', 10, 2),
];

export const parks: PuzzleLogic<ParksPuzzle, ParksState, ParksMove, ParksStep, ParksVariant> = {
  id: 'parks',
  generatorVersion,
  variants,

  generate(variantId, seed) {
    const chosen = variants.find(({ id }) => id === variantId);
    if (!chosen) throw new Error(`Unknown Parks variant: ${variantId}`);
    return generatePuzzle(chosen, seed, generatorVersion).puzzle;
  },
  countSolutions,
  solveLogically: (puzzle) => solveLogically(puzzle),
  explain,
  score: (puzzle) => toDifficulty(scoreRoutes(puzzle)),
  initialState,
  applyMove,
  isComplete,
  findMistakes,
};
