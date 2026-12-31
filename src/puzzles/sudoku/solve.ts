import {
  createNumberGrid,
  findBoxes,
  groupDeductions,
  solveWith,
  startCandidates,
} from '../candidates';

export const size = 9;
export const boxes = findBoxes(size, 3, 3);
export const grid = createNumberGrid(size, boxes);

const { known, onlyPlace, overlap, sharedDigits, sharedPlaces, fish } = groupDeductions(grid);

/** Looking at one cell, or at one digit in a row, column or box. Hardly takes any notes. */
const simple = [known, onlyPlace];
/** From easy to hard. */
const all = [
  ...simple,
  overlap,
  sharedDigits(2),
  sharedPlaces(2),
  fish(2),
  sharedDigits(3),
  sharedPlaces(3),
  fish(3),
];

export interface Solved {
  /** If so, there is only this solution. */
  isSolved: boolean;
  /** How many steps it took besides the simple ones. */
  harderSteps: number;
}

export function solve(givens: readonly (number | null)[], isSimple = false): Solved {
  const { isSolved, used } = solveWith(startCandidates(grid, givens), isSimple ? simple : all);
  const harderSteps = used.slice(simple.length).reduce((sum, times) => sum + times, 0);
  return { isSolved, harderSteps };
}
