import { cageDeductions, type Cage } from '../cages';
import { createNumberGrid, groupDeductions, solveWith, startCandidates } from '../candidates';

/**
 * Tells whether boards of one size can be solved by looking at one row, column or cage at a
 * time. Whatever this finds holds in every solution, so such a board has only one and takes
 * no guessing.
 */
export function createSolver(size: number): (cages: readonly Cage[]) => boolean {
  const grid = createNumberGrid(size);
  const { known, onlyPlace, sharedDigits, sharedPlaces } = groupDeductions(grid);
  const shared = [sharedDigits(2), sharedPlaces(2), sharedDigits(3), sharedPlaces(3)];
  return (cages) => {
    const { fit, needed } = cageDeductions(size, cages, grid.peers);
    return solveWith(startCandidates(grid), [known, fit, onlyPlace, needed, ...shared]).isSolved;
  };
}
