import type { PuzzleModule } from '../../module';
import { describeFull, findEraseMove } from '../../numbers';
import type { Variant } from '../../types';
import { sudoku } from '..';
import type { SudokuMove, SudokuPuzzle, SudokuState } from '../types';
import { SudokuBoard, SudokuPad } from './board';

export const sudokuModule: PuzzleModule<SudokuPuzzle, SudokuState, SudokuMove, Variant> = {
  logic: sudoku,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ size }) => `Every row, column and box has the numbers 1 to ${size}.`,
  describeState: describeFull,
  clearMove: () => ({ clear: true }),
  Board: SudokuBoard,
  Pad: SudokuPad,
  findEraseMove,
  spottedExample: 'In the box at the top left, 5 only fits in one cell',
};
