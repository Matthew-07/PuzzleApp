import { calculate } from '../cages';
import { createNumberGrid } from '../candidates';
import { findEqualDigits, type NumberState } from '../numbers';
import type { Mistake } from '../types';
import type { CalcudokuPuzzle } from './types';

/** Equal digits in a line, and cages that are full with the wrong result or already over it. */
export function findConflicts({ size, cages }: CalcudokuPuzzle, state: NumberState): Mistake[] {
  const wrong = cages.filter(({ cells, operation, target }) => {
    const digits = cells.flatMap((cell) => state.values[cell] ?? []);
    if (digits.length === cells.length) return calculate(operation, digits) !== target;
    const onlyGrows = operation === '+' || operation === '×';
    return onlyGrows && calculate(operation, digits) > target;
  });
  const equal = findEqualDigits(state, createNumberGrid(size).peers);
  const cells = new Set([
    ...equal.flatMap((mistake) => ('cell' in mistake ? [mistake.cell] : [])),
    ...wrong.flatMap((cage) => cage.cells),
  ]);
  return [...cells].map((cell) => ({ cell }));
}
