import { canZoom } from '../../../board/use-zoom';
import { clearAll, type FillMove, type FillState } from '../../filling';
import type { PuzzleModule } from '../../module';
import type { Variant } from '../../types';
import { lightUp } from '..';
import { describeState } from '../play';
import type { LightUpPuzzle } from '../types';
import { LightUpBoard } from './board';

export const lightUpModule: PuzzleModule<LightUpPuzzle, FillState, FillMove, Variant> = {
  logic: lightUp,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ size }) =>
    `Light every cell. Bulbs shine up to a wall, but never on each other. Numbers count the bulbs beside them.${canZoom(size) ? ' Pinch to zoom.' : ''}`,
  describeState,
  clearMove: clearAll,
  Board: LightUpBoard,
  spottedExample: 'A bulb there would leave the corner dark',
};
