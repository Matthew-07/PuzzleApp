export interface NonogramPuzzle {
  size: number;
  /** The lengths of the filled runs of each row and column, in order. Empty if it has none. */
  rows: number[][];
  columns: number[][];
  /** The filled cells, in ascending order. */
  solution: number[];
}

export type Mark = 'empty' | 'cross' | 'filled';

export interface NonogramState {
  marks: Mark[];
}

/** Gives every listed cell the same mark, so one drag is one move. */
export interface NonogramMove {
  cells: number[];
  mark: Mark;
}
