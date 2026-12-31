import { canZoom } from '../../../board/use-zoom';
import { clearAll, type FillMove, type FillState } from '../../filling';
import type { PuzzleModule } from '../../module';
import type { Variant } from '../../types';
import { lits } from '..';
import type { LitsPuzzle } from '../types';
import { LitsBoard } from './board';

export const litsModule: PuzzleModule<LitsPuzzle, FillState, FillMove, Variant> = {
  logic: lits,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ size }) =>
    'One L, I, T or S in each area, all connected. Equal ones never touch. No full 2×2 squares.' +
    (canZoom(size) ? ' Pinch to zoom.' : ''),
  clearMove: clearAll,
  Board: LitsBoard,
  spottedExample: 'Only an I fits in the area at the top',
};
