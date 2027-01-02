import type { Variant } from '../../types';
import { canZoom } from '../../../board/use-zoom';
import { CrossIcon } from '../../../ui/icons';
import { clearAll, type FillMove, type FillState } from '../../filling';
import type { PuzzleModule } from '../../module';
import { nonograms } from '..';
import type { NonogramPuzzle } from '../types';
import type { NonogramStep } from '../steps';
import { NonogramBoard } from './board';
import { askAbout, describeStep } from './describe';
import { createHintPage, createPages, movesBefore, movesFor, type NonogramPage } from './pages';
import { NonogramStepView } from './step-view';

export const nonogramsModule: PuzzleModule<
  NonogramPuzzle,
  FillState,
  FillMove,
  Variant,
  NonogramStep,
  NonogramPage
> = {
  logic: nonograms,
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ size }) =>
    `Numbers are the lengths of the filled runs, in order.${canZoom(size) ? ' Pinch to zoom.' : ''}`,
  clearMove: clearAll,
  Board: NonogramBoard,
  tool: { label: 'Cross out', Icon: CrossIcon, hint: 'Tap once to cross out, twice to fill' },
  spottedExample: 'The 7 in row 3 has to cover the middle',
  steps: {
    logic: nonograms,
    createPages,
    StepView: NonogramStepView,
    describePage: describeStep,
    movesBefore,
    hint: { createPage: createHintPage, ask: askAbout, movesFor },
  },
};
