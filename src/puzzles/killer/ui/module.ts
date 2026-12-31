import type { PuzzleModule } from '../../module';
import { describeFull, findEraseMove } from '../../numbers';
import type { Variant } from '../../types';
import { killer } from '..';
import type { KillerMove, KillerPuzzle, KillerState } from '../types';
import { KillerBoard, KillerPad } from './board';

export const killerModule: PuzzleModule<KillerPuzzle, KillerState, KillerMove, Variant> = {
  logic: killer,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ size }) =>
    `Every row, column and box has 1 to ${size}. Cages add up to their number and never repeat one.`,
  describeState: describeFull,
  clearMove: () => ({ clear: true }),
  Board: KillerBoard,
  Pad: KillerPad,
  findEraseMove,
  spottedExample: 'The cages in the top row leave one cell, which has to be 7',
};
