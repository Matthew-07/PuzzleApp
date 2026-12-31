export interface Wall {
  cell: number;
  /** How many bulbs are directly beside it, or null if that isn't shown. */
  number: number | null;
}

export interface LightUpPuzzle {
  size: number;
  /** In ascending order of their cells. */
  walls: Wall[];
  /** The cells with a bulb, in ascending order. */
  solution: number[];
}
