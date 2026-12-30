import { CrossIcon } from '../../../ui/icons';
import { clearAll, type FillMove, type FillState } from '../../filling';
import type { PuzzleModule } from '../../module';
import type { Variant } from '../../types';
import { islands } from '..';
import type { IslandsPuzzle } from '../types';
import { IslandsBoard } from './board';

export const islandsModule: PuzzleModule<IslandsPuzzle, FillState, FillMove, Variant> = {
  logic: islands,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: () =>
    'One island in each area, as large as its number. Neighbours differ in size and never touch.',
  clearMove: clearAll,
  Board: IslandsBoard,
  tool: { label: 'Cross out', Icon: CrossIcon, hint: 'Tap once to cross out, twice to fill' },
  spottedExample: 'The 5 at the top has to cover the middle of its area',
};
