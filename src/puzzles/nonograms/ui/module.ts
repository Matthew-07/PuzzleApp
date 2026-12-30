import type { Variant } from '../../types';
import { CrossIcon } from '../../../ui/icons';
import type { PuzzleModule } from '../../module';
import { nonograms } from '..';
import type { NonogramMove, NonogramPuzzle, NonogramState } from '../types';
import { canZoom, NonogramBoard } from './board';

export const nonogramsModule: PuzzleModule<NonogramPuzzle, NonogramState, NonogramMove, Variant> = {
  logic: nonograms,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ size }) =>
    `Numbers are the lengths of the filled runs, in order.${canZoom(size) ? ' Pinch to zoom.' : ''}`,
  clearMove: ({ size }) => ({
    cells: Array.from({ length: size * size }, (_, cell) => cell),
    mark: 'empty',
  }),
  Board: NonogramBoard,
  tool: { label: 'Cross out', Icon: CrossIcon, hint: 'Cross out cells that stay blank' },
  spottedExample: 'The 7 in row 3 has to cover the middle',
};
