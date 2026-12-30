import type { Difficulty } from '../types';
import type { ParksVariant } from './types';

/**
 * The variants from before there were levels, graded by the techniques a puzzle needs.
 * They are no longer offered, but the test puzzles and recorded solves refer to them.
 * Temporary: remove them, `grade.ts` and `generatePuzzle` along with the test puzzles.
 */
const graded = (difficulty: Difficulty, size: number, k: number): ParksVariant => ({
  id: `${difficulty}-${size}-k${k}`,
  mode: `k${k}`,
  difficulty,
  size,
  k,
});

export const gradedVariants: readonly ParksVariant[] = [
  graded('easy', 6, 1),
  graded('easy', 7, 1),
  graded('medium', 7, 1),
  graded('medium', 8, 1),
  graded('hard', 9, 1),
  graded('hard', 10, 1),
  graded('medium', 9, 2),
  graded('hard', 9, 2),
  graded('hard', 10, 2),
  graded('expert', 10, 2),
];

/** The level closest to each, by the score that most of its puzzles have. */
export const replaced: Readonly<Record<string, string>> = {
  'easy-6-k1': 'k1-easy-6',
  'easy-7-k1': 'k1-easy-7',
  'medium-7-k1': 'k1-medium-7',
  'medium-8-k1': 'k1-medium-8',
  'hard-9-k1': 'k1-hard-9',
  'hard-10-k1': 'k1-hard-10',
  'medium-9-k2': 'k2-medium-9',
  'hard-9-k2': 'k2-expert-9',
  'hard-10-k2': 'k2-expert-10',
  'expert-10-k2': 'k2-extreme-10',
};
