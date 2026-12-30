import { CrossIcon } from '../../../ui/icons';
import type { PuzzleModule } from '../../module';
import type { Variant } from '../../types';
import { islands } from '..';
import type { IslandsMove, IslandsPuzzle, IslandsState } from '../types';
import { IslandsBoard } from './board';

export const islandsModule: PuzzleModule<IslandsPuzzle, IslandsState, IslandsMove, Variant> = {
  logic: islands,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: () =>
    'One island in each area, as large as its number. Neighbours differ in size and never touch.',
  clearMove: ({ size }) => ({
    cells: Array.from({ length: size * size }, (_, cell) => cell),
    mark: 'empty',
  }),
  Board: IslandsBoard,
  tool: { label: 'Cross out', Icon: CrossIcon, hint: 'Cross out cells that stay water' },
  spottedExample: 'The 5 at the top has to cover the middle of its area',
};
