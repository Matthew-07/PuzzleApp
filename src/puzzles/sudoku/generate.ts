import { randomDigits } from '../candidates';
import { createRng, type Rng } from '../random';
import { grid, size, solve } from './solve';
import type { SudokuPuzzle } from './types';

/** How many steps hard puzzles need besides the simple ones. */
const fewestHarderSteps = 3;
/** About one in eleven is hard enough, so this is never reached. */
const maxAttempts = 2000;

/** Medium puzzles only need simple steps, and the first board always is one. */
export function generatePuzzle(isHard: boolean, seed: string, version: number): SudokuPuzzle {
  const rng = createRng(`sudoku/${version}/${isHard ? 'hard' : 'medium'}/${seed}`);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const solution = randomDigits(grid, rng);
    const givens = removeDigits(solution, rng, !isHard);
    if (isHard && solve(givens).harderSteps < fewestHarderSteps) continue;
    return { size, solution, givens };
  }
  throw new Error(`Seed ${seed} gives no hard sudoku`);
}

/**
 * Takes away as many digits as possible while the solver can still finish, so that there is
 * always only one solution. Two at a time, opposite each other, so that the pattern is the
 * same upside down.
 */
function removeDigits(solution: readonly number[], rng: Rng, isSimple: boolean): (number | null)[] {
  const last = solution.length - 1;
  const givens: (number | null)[] = [...solution];
  const half = Array.from({ length: last / 2 + 1 }, (_, cell) => cell);
  for (const cell of rng.shuffle(half)) {
    const pair = [cell, last - cell];
    for (const each of pair) givens[each] = null;
    if (solve(givens, isSimple).isSolved) continue;
    for (const each of pair) givens[each] = solution[each]!;
  }
  return givens;
}
