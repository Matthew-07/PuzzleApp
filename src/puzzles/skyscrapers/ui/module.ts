import type { PuzzleModule } from '../../module';
import { describeFull, findEraseMove } from '../../numbers';
import type { Variant } from '../../types';
import { skyscrapers } from '..';
import type { SkyscrapersMove, SkyscrapersPuzzle, SkyscrapersState } from '../types';
import { SkyscrapersBoard, SkyscrapersPad } from './board';

export const skyscrapersModule: PuzzleModule<
  SkyscrapersPuzzle,
  SkyscrapersState,
  SkyscrapersMove,
  Variant
> = {
  logic: skyscrapers,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ size }) =>
    `Rows and columns have 1 to ${size}. Clues count the buildings not hidden by taller ones.`,
  describeState: describeFull,
  clearMove: () => ({ clear: true }),
  Board: SkyscrapersBoard,
  Pad: SkyscrapersPad,
  findEraseMove,
  spottedExample: 'Only one building can be seen from the left of the top row, so it starts with the tallest',
};
