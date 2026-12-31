import type { PuzzleModule } from '../../module';
import { describeFull, findEraseMove, type NumberMove, type NumberState } from '../../numbers';
import type { Variant } from '../../types';
import { calcudoku } from '..';
import type { CalcudokuPuzzle } from '../types';
import { CalcudokuBoard, CalcudokuPad } from './board';

export const calcudokuModule: PuzzleModule<CalcudokuPuzzle, NumberState, NumberMove, Variant> = {
  logic: calcudoku,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ size }) =>
    `Rows and columns have 1 to ${size}. Digits in a cage make its number, and can repeat.`,
  describeState: describeFull,
  clearMove: () => ({ clear: true }),
  Board: CalcudokuBoard,
  Pad: CalcudokuPad,
  findEraseMove,
  spottedExample: 'The cage with 5× needs a 1 and a 5, so nothing else in that row has them',
};
