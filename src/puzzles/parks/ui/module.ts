import { OutlineIcon } from '../../../ui/icons';
import type { PuzzleModule } from '../../module';
import { parks } from '..';
import type { ParksMove, ParksPuzzle, ParksState, ParksStep, ParksVariant } from '../types';
import { ParksBoard } from './board';
import { askAbout } from './describe';
import { createHintPage, createPages, movesFor, type ParksPage } from './pages';
import { describePage, ParksStepView } from './step-view';

export const parksModule: PuzzleModule<
  ParksPuzzle,
  ParksState,
  ParksMove,
  ParksVariant,
  ParksStep,
  ParksPage
> = {
  logic: parks,
  modes: {
    legend: 'Trees per row',
    options: [
      { value: 'k1', label: 'One', description: 'one per row' },
      { value: 'k2', label: 'Two', description: 'two per row' },
    ],
  },
  describeVariant: ({ size }) => `${size}×${size}`,
  describeRule: ({ k }) => `${k} per row, column and region, none touching`,
  clearMove: () => ({ clear: true }),
  Board: ParksBoard,
  tool: {
    label: 'Outline',
    removeLabel: 'Remove outline',
    Icon: OutlineIcon,
    hint: 'Outline cells that hold exactly one tree',
  },
  spottedExample: 'Three regions fill columns 7 to 9',
  steps: {
    logic: parks,
    createPages,
    StepView: ParksStepView,
    describePage: (_, page, picture) => describePage(page, picture),
    difficultyText:
      'Each raises the total to at least its own points, and then a little further. ' +
      'The puzzle’s difficulty is the average total over many routes that people could take, ' +
      'on a scale from 0 to about 10.',
    movesBefore: ({ crosses, pieces }) => [
      { cells: crosses, mark: 'cross' },
      { cells: pieces, mark: 'piece' },
    ],
    hint: {
      createPage: createHintPage,
      ask: (_, { step }) => ({
        question: askAbout(step!),
        cells: step!.whatIf ? [step!.whatIf.cell] : step!.evidence,
      }),
      movesFor,
    },
  },
  hasSamples: true,
};
