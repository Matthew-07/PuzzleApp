export interface IslandsPuzzle {
  size: number;
  /** The area of each cell, counted from 0. */
  areas: number[];
  /** The size of each area's island, or null if the player has to find out. */
  numbers: (number | null)[];
  /** The cells of all islands, in ascending order. */
  solution: number[];
}

export type Mark = 'empty' | 'cross' | 'filled';

export interface IslandsState {
  marks: Mark[];
}

/** Gives every listed cell the same mark, so one drag is one move. */
export interface IslandsMove {
  cells: number[];
  mark: Mark;
}
