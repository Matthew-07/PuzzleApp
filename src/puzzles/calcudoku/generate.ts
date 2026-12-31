import { calculate, growCages, type Cage, type Operation } from '../cages';
import { createNumberGrid, randomDigits } from '../candidates';
import { createRng, type Rng } from '../random';
import { createSolver } from './solve';
import type { CalcudokuPuzzle } from './types';

/** How many cages have two, three and four cells, in percent. With larger ones few boards work. */
const weights = [0, 35, 40, 25];
/** So that there is room for the number in the corner of a cell. */
const largestTarget = 999;
/** On average it takes 5 to 30, so this is never reached. */
const maxAttempts = 5000;

/**
 * Makes random boards until one has a single solution that can be found without guessing. A
 * cage of one cell would give its digit away, so there are none.
 */
export function generatePuzzle(size: number, seed: string, version: number): CalcudokuPuzzle {
  const rng = createRng(`calcudoku/${version}/${size}/${seed}`);
  const grid = createNumberGrid(size);
  const isSolvable = createSolver(size);
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const solution = randomDigits(grid, rng);
    const areas = growCages(size, solution, { weights, mayRepeat: true }, rng);
    if (areas.some(({ length }) => length === 1)) continue;
    const cages = areas.map((cells): Cage => {
      const digits = cells.map((cell) => solution[cell]!);
      const operation = pickOperation(digits, rng);
      return { cells, operation, target: calculate(operation, digits) };
    });
    if (cages.some(({ target }) => target > largestTarget)) continue;
    if (isSolvable(cages)) return { size, solution, cages };
  }
  throw new Error(`Seed ${seed} gives no ${size}×${size} calcudoku`);
}

/** − and ÷ only work for two cells, so those get them more often. ÷ is rare as it is. */
function pickOperation(digits: readonly number[], rng: Rng): Operation {
  if (digits.length > 2) return rng.pick(['+', '×']);
  const canDivide = Number.isInteger(calculate('÷', digits));
  if (canDivide && rng.int(2) === 0) return '÷';
  return rng.pick(['−', '−', '−', '+', '×']);
}
