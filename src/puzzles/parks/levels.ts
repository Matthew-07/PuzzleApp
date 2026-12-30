import { createRng } from '../random';
import type { Difficulty } from '../types';
import { createBoard } from './generate';
import type { ParksPuzzle, ParksVariant } from './types';

/**
 * Levels go by the score and mean the same for every board, however many pieces it has.
 * Scoring is too slow to look for puzzles while the player waits, so `scripts/prepare.ts`
 * lists seeds for every variant in `prepared.json`. Run it again after changing the scores,
 * these ranges or how boards are made.
 */
export const scoreRanges: Record<Difficulty, { from: number; to: number }> = {
  easy: { from: 1, to: 2 },
  medium: { from: 2, to: 3 },
  hard: { from: 3, to: 4 },
  expert: { from: 4, to: 5.5 },
  extreme: { from: 5.5, to: Infinity },
};

const variant = (k: number, difficulty: Difficulty, size: number): ParksVariant => ({
  id: `k${k}-${difficulty}-${size}`,
  mode: `k${k}`,
  difficulty,
  size,
  k,
});

/** With two pieces each, nothing smaller than 9×9 has more than two solutions to choose from. */
export const variants: readonly ParksVariant[] = [
  variant(1, 'easy', 6),
  variant(1, 'easy', 7),
  variant(1, 'medium', 7),
  variant(1, 'medium', 8),
  variant(1, 'hard', 9),
  variant(1, 'hard', 10),
  variant(1, 'expert', 9),
  variant(1, 'expert', 10),
  variant(2, 'medium', 9),
  variant(2, 'hard', 9),
  variant(2, 'hard', 10),
  variant(2, 'expert', 9),
  variant(2, 'expert', 10),
  variant(2, 'extreme', 10),
];

/** The sizes of board that puzzles are looked for among. */
export type Board = Pick<ParksVariant, 'size' | 'k'>;

/**
 * The only board for this seed, or null if it doesn't lead to one. It doesn't depend on the
 * level, which isn't known until the board has been scored.
 */
export function boardFor({ size, k }: Board, seed: string, version: number): ParksPuzzle | null {
  // Regions that give their pieces away are only for beginners.
  const rules = { size, k, maxGiveaways: size === 6 ? 1 : 0 };
  return createBoard(rules, createRng(`parks/${version}/${size}-k${k}/${seed}`));
}

/** The variant that a puzzle with this score belongs to, if any. */
export function findVariant(puzzle: Board, score: number): ParksVariant | undefined {
  return variants.find(({ size, k, difficulty }) => {
    const { from, to } = scoreRanges[difficulty];
    return size === puzzle.size && k === puzzle.k && score >= from && score < to;
  });
}
