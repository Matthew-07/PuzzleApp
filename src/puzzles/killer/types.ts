import type { NumberMove, NumberPuzzle, NumberState } from '../numbers';

export interface SumCage {
  /** In ascending order. */
  cells: number[];
  sum: number;
}

export interface KillerPuzzle extends NumberPuzzle {
  /** Every cell is in one of them. No digit is given. */
  cages: SumCage[];
}

export type KillerState = NumberState;
export type KillerMove = NumberMove;
