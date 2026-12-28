import type { Difficulty } from '../types';
import type { ParksLogicResult, Technique } from './types';

/**
 * The difficulty of a puzzle from its logical solution, or null if it can't be solved
 * by logic or needs nothing but filling in forced cells. The solver only uses a
 * technique when nothing easier works at that point.
 *
 * These limits were chosen for one piece per group. A score that also uses each step's
 * effort and choices is meant to replace them.
 *
 * - Easy: confinement and blocking.
 * - Medium: counting once or twice with pairs of groups.
 * - Hard: counting three or more times, or with three or more groups, or using squares.
 * - Expert: anything beyond that, such as trying a piece to see what goes wrong.
 *
 * Changing this changes which puzzles are accepted: increase `generatorVersion`.
 */
export function gradePuzzle({ solved, steps }: ParksLogicResult): Difficulty | null {
  if (!solved) return null;

  const uses = (technique: Technique) => steps.some((step) => step.technique === technique);
  if (uses('whatIf') || uses('linked')) return 'expert';

  const counting = steps.filter((step) => step.technique === 'counting');
  if (uses('squares') || counting.length >= 3 || counting.some((step) => step.effort >= 3)) {
    return 'hard';
  }
  if (counting.length > 0) return 'medium';
  return uses('blocking') || uses('confinement') ? 'easy' : null;
}
