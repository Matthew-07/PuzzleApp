// These two will come from ../numbers, once that is merged.
export interface NumberPuzzle {
  /** Cells in a row, and the highest number. */
  size: number;
  /** The number of each cell. */
  solution: number[];
}

export interface NumberState {
  values: (number | null)[];
  notes: number[][];
}

/** The height of the building in each cell is its number. */
export interface SkyscrapersPuzzle extends NumberPuzzle {
  /**
   * How many buildings can be seen from outside the board, or null where that isn't told:
   * from the left and the right of each row, then from the top and the bottom of each column.
   */
  clues: (number | null)[];
}

export interface SkyscrapersState extends NumberState {
  /** The clues that the player marked as used, in ascending order. */
  done: number[];
}

/** Marks a clue as used, or takes that back. */
export interface ClueMove {
  clue: number;
  done: boolean;
}
