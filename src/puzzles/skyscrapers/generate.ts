import { countBits, createNumberGrid, randomDigits, type Candidates } from '../candidates';
import { createRng, type Rng } from '../random';
import { findClues } from './clues';
import { createSolver } from './solve';
import type { SkyscrapersPuzzle } from './types';

/** How many clues stay at least, for each row and column. Fewer don't take more thinking. */
const cluesPerLine = 1;
/** Changes in a row without getting closer, for each cell of a row, before starting again. */
const patience = 40;
/** More than a handful is rare, so this is never reached. */
const maxAttempts = 200;

/**
 * Beyond 5×5 hardly any random board has one solution, even with every clue. So the buildings
 * are changed step by step until they can be found from the clues. Then clues are taken away
 * as long as that still works.
 */
export function generatePuzzle(size: number, seed: string, version: number): SkyscrapersPuzzle {
  const rng = createRng(`skyscrapers/${version}/${size}/${seed}`);
  const grid = createNumberGrid(size);
  const solve = createSolver(size);
  const solveAll = (heights: readonly number[]) => solve(findClues(size, heights)).candidates;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    let solution = randomDigits(grid, rng);
    let candidates = solveAll(solution);
    let open = countOpen(candidates);
    for (let waited = 0; open > 0 && waited < patience * size; waited++) {
      const unsure = [...candidates.keys()].filter((cell) => countBits(candidates[cell]!) > 1);
      const changed = swapHeights(size, solution, rng.pick(unsure), rng);
      const next = solveAll(changed);
      const nextOpen = countOpen(next);
      if (nextOpen > open) continue;
      if (nextOpen < open) waited = 0;
      [solution, candidates, open] = [changed, next, nextOpen];
    }
    if (open > 0) continue;

    const clues: (number | null)[] = findClues(size, solution);
    let left = clues.length;
    for (const index of rng.shuffle([...clues.keys()])) {
      if (left === 2 * size * cluesPerLine) break;
      const clue = clues[index]!;
      clues[index] = null;
      if (solve(clues).isSolved) left--;
      else clues[index] = clue;
    }
    return { size, solution, clues };
  }
  throw new Error(`Seed ${seed} gives no ${size}×${size} skyscrapers`);
}

/** How many heights would still have to be ruled out. */
function countOpen(candidates: Candidates): number {
  let open = 0;
  for (const heights of candidates) open += countBits(heights) - 1;
  return open;
}

/**
 * Trades the building in a cell with the one beside it in another row, or column. That puts a
 * height into each of the two twice, so what it stands beside there is traded as well, and so
 * on until everything is there once again.
 */
export function swapHeights(size: number, solution: readonly number[], cell: number, rng: Rng): number[] {
  const place = [Math.floor(cell / size), cell % size] as const;
  const isAcross = rng.int(2) === 0;
  const [line, start] = isAcross ? place : [place[1], place[0]];
  const other = (line + 1 + rng.int(size - 1)) % size;
  const cellAt = (which: number, at: number) => (isAcross ? which * size + at : at * size + which);

  const changed = [...solution];
  const first = solution[cell]!;
  for (let at = start; ; ) {
    const [here, there] = [cellAt(line, at), cellAt(other, at)];
    [changed[here], changed[there]] = [solution[there]!, solution[here]!];
    if (solution[there] === first) return changed;
    at = Array.from({ length: size }, (_, each) => each).find(
      (each) => solution[cellAt(line, each)] === solution[there],
    )!;
  }
}
