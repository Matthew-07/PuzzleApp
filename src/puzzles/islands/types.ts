import type { FillMove, FillState } from '../filling';

export interface IslandsPuzzle {
  size: number;
  /** The area of each cell, counted from 0. */
  areas: number[];
  /** The size of each area's island, or null if the player has to find out. */
  numbers: (number | null)[];
  /** The cells of all islands, in ascending order. */
  solution: number[];
}

export interface IslandsState extends FillState {
  /** The sizes that the player thinks each area's island can have, in ascending order. */
  sizes: number[][];
}

/** Writes down which sizes an area's island can have, instead of any from before. */
export interface SizeMove {
  area: number;
  sizes: number[];
}

/** Empties the board. */
export interface ClearMove {
  clear: true;
}

export type IslandsMove = FillMove | SizeMove | ClearMove;
