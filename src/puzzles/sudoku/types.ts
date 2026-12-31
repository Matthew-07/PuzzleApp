import type { NumberMove, NumberPuzzle, NumberState } from '../numbers';

export interface SudokuPuzzle extends NumberPuzzle {
  /** The digits that are there from the start, and null for the cells to fill in. */
  givens: (number | null)[];
}

export type SudokuState = NumberState;
export type SudokuMove = NumberMove;
