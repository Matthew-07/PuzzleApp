import { capital } from '../../describe';
import type { FillMove, FillState } from '../../filling';
import type { StepPage } from '../../module';
import { advance, startProgress, type Line, type NonogramStep, type Progress } from '../steps';
import type { NonogramPuzzle } from '../types';
import { nameLines, nameStep } from './describe';

/** One picture of the solution: a step, and the position that it is taken in. */
export interface NonogramPage extends StepPage {
  step: NonogramStep;
  filled: number[];
  crossed: number[];
  /** Other lines that the step completes, if they had open cells left. */
  completed: Line[];
  /** Those open cells. */
  consequences: number[];
}

export function createPages(
  puzzle: NonogramPuzzle,
  steps: readonly NonogramStep[],
): NonogramPage[] {
  let progress = startProgress(puzzle);
  return steps.map((step) => {
    const page = createPage(progress, step);
    progress = advance(progress, step);
    return page;
  });
}

/** A step from what the player has on the board. */
export const createHintPage = (
  puzzle: NonogramPuzzle,
  state: FillState,
  step: NonogramStep,
): NonogramPage => createPage(startProgress(puzzle, state), step);

function createPage(progress: Progress, step: NonogramStep): NonogramPage {
  const { known, lines } = progress;
  const after = advance(progress, step).known;
  const found = new Set([...step.filled, ...step.crossed]);
  const cellsThat = (isFilled: boolean) =>
    known.flatMap((each, cell) => (each === isFilled ? [cell] : []));
  const consequences = known.flatMap((each, cell) =>
    each === null && after[cell] === false && !found.has(cell) ? [cell] : [],
  );
  const isCompleted = (cells: number[], clue: number[]) =>
    cells.some((cell) => consequences.includes(cell)) &&
    cells.filter((cell) => after[cell]).length === clue.reduce((sum, run) => sum + run, 0);
  return {
    title: nameStep(step),
    place: capital(nameLines(step.lines)),
    rating: null,
    ratingText: '',
    step,
    filled: cellsThat(true),
    crossed: cellsThat(false),
    completed: lines.flatMap(({ kind, index, clue, cells }) =>
      isCompleted(cells, clue) ? [{ kind, index }] : [],
    ),
    consequences,
  };
}

export const movesBefore = ({ filled, crossed }: NonogramPage): FillMove[] => [
  { cells: crossed, mark: 'cross' },
  { cells: filled, mark: 'filled' },
];

export const movesFor = ({ step: { filled, crossed } }: NonogramPage): FillMove[] => [
  { cells: filled, mark: 'filled' },
  { cells: crossed, mark: 'cross' },
];
