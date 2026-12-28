import type { Difficulty } from '../types';
import type { ParksLogicResult } from './types';

/** Blocking is easy to spot on a few open cells, and takes real checking beyond that. */
const easyBlockingCells = 4;

/**
 * The difficulty of a puzzle from its logical solution, or null if it can't be solved
 * by logic or needs nothing but filling in forced cells. The solver only uses a
 * technique when nothing easier works, so each one it uses is needed.
 *
 * - Easy: confinement, and blocking on small groups.
 * - Medium: blocking on larger groups, or one or two pairs of groups.
 * - Hard: three or more sets, or a set of three or more groups.
 *
 * Changing this changes which puzzles are accepted: increase `generatorVersion`.
 */
export function gradePuzzle({ solved, steps }: ParksLogicResult): Difficulty | null {
  if (!solved) return null;

  const sets = steps.filter((step) => step.technique === 'sets');
  const largestSet = Math.max(
    0,
    ...sets.map((step) => Math.max(step.groups.length, step.within.length)),
  );
  if (sets.length >= 3 || largestSet >= 3) return 'hard';

  const blocking = steps.filter((step) => step.technique === 'blocking');
  if (sets.length > 0 || blocking.some((step) => step.evidence.length > easyBlockingCells)) {
    return 'medium';
  }
  if (blocking.length > 0 || steps.some((step) => step.technique === 'confinement')) return 'easy';
  return null;
}
