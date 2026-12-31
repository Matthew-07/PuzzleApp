export type { FillMove, FillState } from '../filling';

export interface LitsPuzzle {
  size: number;
  /** The area of each cell, counted from 0. */
  areas: number[];
  /** The cells of all pieces, in ascending order. */
  solution: number[];
}
