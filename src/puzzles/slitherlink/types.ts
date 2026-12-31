import type { EdgeMove, EdgeState } from '../edges';

export interface SlitherlinkPuzzle {
  size: number;
  /** For each cell, how many of its edges are part of the loop, or null if it isn't given. */
  numbers: (number | null)[];
  /** The edges of the loop, in ascending order. */
  solution: number[];
}

export type SlitherlinkState = EdgeState;
export type SlitherlinkMove = EdgeMove;
