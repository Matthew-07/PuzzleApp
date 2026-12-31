import type { Cage } from '../cages';
import type { NumberPuzzle } from '../numbers';

export interface CalcudokuPuzzle extends NumberPuzzle {
  /** In the order of their first cells. Digits can repeat in a cage, but not in a line. */
  cages: Cage[];
}
