import type { PuzzleModule } from '../../module';
import { parks } from '..';
import type { ParksMove, ParksPuzzle, ParksState, ParksStep, ParksVariant } from '../types';
import { ParksBoard } from './board';
import { nameTechnique } from './describe';
import { ParksStepView } from './step-view';

const routine = new Set(['neighbours', 'complete', 'fill']);

export const parksModule: PuzzleModule<
  ParksPuzzle,
  ParksState,
  ParksMove,
  ParksStep,
  ParksVariant
> = {
  logic: parks,
  describeVariant: ({ size, k }) => `${size}×${size}${k > 1 ? `, ${k} each` : ''}`,
  describeRule: ({ k }) => `${k} per row, column and region, none touching`,
  clearMove: ({ size }) => ({
    cells: Array.from({ length: size * size }, (_, cell) => cell),
    mark: 'empty',
  }),
  Board: ParksBoard,
  isNotable: ({ technique }) => !routine.has(technique),
  nameTechnique,
  StepView: ParksStepView,
};
