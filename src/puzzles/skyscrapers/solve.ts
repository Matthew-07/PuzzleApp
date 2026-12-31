import {
  createNumberGrid,
  groupDeductions,
  solveWith,
  startCandidates,
  type Candidates,
} from '../candidates';
import { clueLimits, findSightlines, fitClues } from './clues';

export interface Solved {
  isSolved: boolean;
  /** Which heights are left in each cell. */
  candidates: Candidates;
}

/**
 * Solves boards of one size as far as possible with what a person can see: one row or column
 * at a time, with one clue. Whatever this finds holds in every solution, so a board that it
 * finishes has only one and takes no guessing.
 */
export function createSolver(size: number): (clues: readonly (number | null)[]) => Solved {
  const grid = createNumberGrid(size);
  const sightlines = findSightlines(size);
  const { known, onlyPlace, sharedDigits, sharedPlaces } = groupDeductions(grid);
  const pairs = [sharedDigits(2), sharedPlaces(2)];
  return (clues) => {
    const candidates = startCandidates(grid);
    const { isSolved } = solveWith(candidates, [
      known,
      clueLimits(sightlines, clues),
      onlyPlace,
      fitClues(sightlines, clues),
      ...pairs,
    ]);
    return { isSolved, candidates };
  };
}
