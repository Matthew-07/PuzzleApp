import type { PuzzleModule } from '../../module';
import { parks } from '..';
import type { ParksMove, ParksPuzzle, ParksState, ParksStep, ParksVariant } from '../types';
import { ParksBoard } from './board';
import { createPages, type ParksPage } from './pages';
import { ParksStepView } from './step-view';

export const parksModule: PuzzleModule<
  ParksPuzzle,
  ParksState,
  ParksMove,
  ParksStep,
  ParksVariant,
  ParksPage
> = {
  logic: parks,
  describeVariant: ({ size, k }) => `${size}×${size}${k > 1 ? `, ${k} each` : ''}`,
  describeRule: ({ k }) => `${k} per row, column and region, none touching`,
  clearMove: ({ size }) => ({
    cells: Array.from({ length: size * size }, (_, cell) => cell),
    mark: 'empty',
  }),
  Board: ParksBoard,
  createPages,
  StepView: ParksStepView,
  movesBefore: ({ crosses, pieces }) => [
    { cells: crosses, mark: 'cross' },
    { cells: pieces, mark: 'piece' },
  ],
};
