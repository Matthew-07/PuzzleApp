import type { EdgeMove, EdgeState } from '../edges';

/**
 * The centre of a galaxy, in half cells from the top left corner of the board. An odd number is
 * the middle of a cell, and an even one is where two cells meet.
 */
export interface Dot {
  x: number;
  y: number;
}

export interface GalaxiesPuzzle {
  size: number;
  dots: Dot[];
  /** The borders between galaxies, without the outside of the board, in ascending order. */
  solution: number[];
}

/** Lines are borders, and crosses are edges where the cells on both sides belong together. */
export type GalaxiesState = EdgeState;
export type GalaxiesMove = EdgeMove;
