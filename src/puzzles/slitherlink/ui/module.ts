import { canZoomEdges } from '../../../board/use-edges';
import { clearEdges } from '../../edges';
import type { PuzzleModule } from '../../module';
import type { Variant } from '../../types';
import { slitherlink } from '..';
import { findEarlyLoops } from '../play';
import type { SlitherlinkMove, SlitherlinkPuzzle, SlitherlinkState } from '../types';
import { SlitherlinkBoard } from './board';

export const slitherlinkModule: PuzzleModule<
  SlitherlinkPuzzle,
  SlitherlinkState,
  SlitherlinkMove,
  Variant
> = {
  logic: slitherlink,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ size }) =>
    'Draw one closed loop. Numbers count the lines around them.' +
    (canZoomEdges(size) ? ' Pinch to zoom.' : ''),
  describeState: (puzzle, state) =>
    findEarlyLoops(puzzle, state).length > 0
      ? 'The loop is closed too early'
      : null,
  clearMove: clearEdges,
  Board: SlitherlinkBoard,
  spottedExample: 'The 3 in the corner needs both lines on the outside',
};
