export interface NonogramPuzzle {
  size: number;
  /** The lengths of the filled runs of each row and column, in order. Empty if it has none. */
  rows: number[][];
  columns: number[][];
  /** The filled cells, in ascending order. */
  solution: number[];
}
