import { borderPath } from '../../../board/lines';
import { NumberBoard } from '../../../board/number-board';
import { NumberPad } from '../../../ui/number-pad';
import type { BoardProps, PadProps } from '../../module';
import { boxes, grid, size } from '../solve';
import type { SudokuMove, SudokuPuzzle, SudokuState } from '../types';

const boxOf = Array.from({ length: size * size }, (_, cell) =>
  boxes.findIndex((box) => box.includes(cell)),
);
const borders = borderPath(size, boxOf);

export const SudokuBoard = (props: BoardProps<SudokuPuzzle, SudokuState, SudokuMove>) => (
  <NumberBoard {...props} label={`Sudoku board, ${size} by ${size}`} peers={grid.peers} borders={borders} />
);

export const SudokuPad = (props: PadProps<SudokuPuzzle, SudokuState, SudokuMove>) => (
  <NumberPad {...props} peers={grid.peers} />
);
