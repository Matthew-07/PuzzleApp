import type { Difficulty } from '../types';
import type { ParksLogicResult, ParksStep, Technique } from './types';

/**
 * The difficulty of a puzzle from its logical solution, or null if it can't be solved by
 * logic or needs nothing but filling in forced cells. The solver only uses a technique
 * when nothing easier works at that point.
 *
 * With one piece per group:
 * - Easy: confinement and blocking.
 * - Medium: counting once or twice with pairs of groups.
 * - Hard: counting three or more times, or with three or more groups, or using squares.
 * - Expert: anything beyond that, such as trying a piece to see what goes wrong.
 *
 * With more, where even the simplest puzzles take some care:
 * - Medium: confinement, squeezing and blocking.
 * - Hard: counting and squares.
 * - Expert: linked steps and what-ifs.
 *
 * These are placeholders until there is a score that also uses each step's effort and
 * choices. Changing them changes which puzzles are accepted: increase `generatorVersion`.
 */
export function gradePuzzle({ solved, steps }: ParksLogicResult, k: number): Difficulty | null {
  if (!solved) return null;
  const uses = (technique: Technique) => steps.some((step) => step.technique === technique);
  if (uses('whatIf') || uses('linked')) return 'expert';
  const usesCounting = uses('counting') || uses('squares');

  if (k > 1) {
    if (usesCounting) return 'hard';
    return uses('blocking') ? 'medium' : null;
  }
  if (usesCounting) return isDemanding(steps) ? 'hard' : 'medium';
  return uses('blocking') || uses('confinement') ? 'easy' : null;
}

/**
 * Whether a puzzle of this difficulty could contain such a step. Only a shortcut for
 * rejecting puzzles early: `gradePuzzle` has the final say.
 */
export function isWithin(difficulty: Difficulty, k: number, { technique }: ParksStep): boolean {
  if (technique === 'whatIf' || technique === 'linked') return difficulty === 'expert';
  if (technique === 'counting' || technique === 'squares') {
    return difficulty !== 'easy' && (k === 1 || difficulty !== 'medium');
  }
  return true;
}

function isDemanding(steps: ParksStep[]): boolean {
  const counting = steps.filter((step) => step.technique === 'counting');
  return (
    counting.length >= 3 ||
    counting.some((step) => step.effort >= 3) ||
    steps.some((step) => step.technique === 'squares')
  );
}
