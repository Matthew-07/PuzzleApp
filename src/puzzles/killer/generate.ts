import { changeCages, growCages, type CageOptions } from '../cages';
import { countBits, randomDigits } from '../candidates';
import { createRng } from '../random';
import { shapeOf, solve } from './solve';
import type { KillerPuzzle, SumCage } from './types';

/** Larger cages leave far more open. These are changed often enough to be solvable. */
const options: CageOptions = { weights: [0, 30, 40, 20, 10], mayRepeat: false };
/** It rarely takes more than six attempts, so this is never reached. */
const maxAttempts = 200;
const maxChanges = 150;

/**
 * Random cages hardly ever leave a single solution, so they are repaired: cells that stay open
 * move to a cage beside theirs or trade places, as long as no more is left open than before.
 */
export function generatePuzzle(size: number, seed: string, version: number): KillerPuzzle {
  const rng = createRng(`killer/${version}/${size}/${seed}`);
  const { grid } = shapeOf(size);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const solution = randomDigits(grid, rng);
    const withSums = (cages: readonly number[][]): SumCage[] =>
      cages.map((cells) => ({ cells, sum: cells.reduce((sum, cell) => sum + solution[cell]!, 0) }));
    let cages = growCages(size, solution, options, rng);
    // It would give its digit away.
    if (cages.some(({ length }) => length === 1)) continue;
    let solved = solve(size, withSums(cages));
    for (let change = 0; change < maxChanges && !solved.isSolved; change++) {
      const { candidates, open } = solved;
      const cell = rng.pick([...candidates.keys()].filter((each) => countBits(candidates[each]!) > 1));
      const changed = changeCages(size, solution, cages, cell, options, rng);
      if (!changed) continue;
      const next = solve(size, withSums(changed));
      if (next.open <= open) [cages, solved] = [changed, next];
    }
    if (solved.isSolved) return { size, solution, cages: withSums(cages) };
  }
  throw new Error(`Seed ${seed} gives no ${size}×${size} killer sudoku`);
}
