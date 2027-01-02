import { canZoom } from '../../../board/use-zoom';
import { NumberIcon } from '../../../ui/icons';
import type { PuzzleModule } from '../../module';
import type { Variant } from '../../types';
import { islands } from '..';
import type { IslandsStep } from '../steps';
import type { IslandsMove, IslandsPuzzle, IslandsState } from '../types';
import { IslandsBoard } from './board';
import { askAbout, describeStep } from './describe';
import { createHintPage, createPages, movesBefore, movesFor, type IslandsPage } from './pages';
import { SizePanel } from './sizes';
import { IslandsStepView } from './step-view';

export const islandsModule: PuzzleModule<
  IslandsPuzzle,
  IslandsState,
  IslandsMove,
  Variant,
  IslandsStep,
  IslandsPage
> = {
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
  steps: {
    logic: islands,
    createPages,
    StepView: IslandsStepView,
    describePage: (_, page) => describeStep(page),
    difficultyText:
      'One more point takes about twice as long to find. The total is how many waits of over 40 ' +
      'seconds to expect this way, so easy steps hardly add to it. The puzzle’s difficulty is the ' +
      'average over many routes that people could take, on a scale from 1 to 5.',
    movesBefore,
    hint: { createPage: createHintPage, ask: askAbout, movesFor },
  },
};
