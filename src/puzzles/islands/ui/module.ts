import { canZoom } from '../../../board/use-zoom';
import { NumberIcon } from '../../../ui/icons';
import type { PuzzleModule } from '../../module';
import type { Variant } from '../../types';
import { islands } from '..';
import type { IslandsMove, IslandsPuzzle, IslandsState } from '../types';
import { IslandsBoard } from './board';
import { SizePanel } from './sizes';

export const islandsModule: PuzzleModule<IslandsPuzzle, IslandsState, IslandsMove, Variant> = {
  logic: islands,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ size }) =>
    'One island in each area, as large as its number. Neighbours differ in size and never touch.' +
    (canZoom(size) ? ' Pinch to zoom.' : ''),
  clearMove: () => ({ clear: true }),
  Board: IslandsBoard,
  tool: { label: 'Sizes', Icon: NumberIcon, hint: 'Tap an area to write down its size' },
  Panel: SizePanel,
  spottedExample: 'The 5 at the top has to cover the middle of its area',
};
