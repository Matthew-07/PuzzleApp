import type { StepPage } from '../../module';
import type { Rated, Rating } from '../../types';
import { readBoard } from '../hint';
import { begin } from '../rate';
import { advance, listSizes, type IslandsStep, type Progress } from '../steps';
import type { IslandsMove, IslandsPuzzle, IslandsState } from '../types';
import { describeRating, nameStep } from './describe';

/** One picture of the solution: a step, and the position that it is taken in. */
export interface IslandsPage extends StepPage {
  step: IslandsStep;
  filled: number[];
  crossed: number[];
  /**
   * What is known about the size of each area's island, or nothing if it could still be any that
   * there is room for.
   */
  sizes: (readonly number[])[];
  /** What becomes obvious right after the step: islands that are the only ones left to fit. */
  following: IslandsStep[];
  /** Cells that can be crossed out after all that, without any thought. */
  consequences: number[];
}

export function createPages(
  puzzle: IslandsPuzzle,
  steps: readonly Rated<IslandsStep>[],
): IslandsPage[] {
  let progress = begin(puzzle);
  const sizes: (readonly number[])[] = puzzle.numbers.map((number) => (number === null ? [] : [number]));
  return steps.flatMap((step, index) => {
    if (step.isFollowing) return [];
    const following: IslandsStep[] = [];
    for (let next = index + 1; steps[next]?.isFollowing; next++) following.push(steps[next]!);
    const after = [step, ...following].reduce(advance, progress);
    const page = createPage(progress, after, sizes, step, following);
    for (const { area, sizes: left } of step.sizes) sizes[area] = left;
    noteSingles(after, sizes);
    progress = after;
    return [page];
  });
}

/** A step from what the player has on the board. */
export function createHintPage(
  puzzle: IslandsPuzzle,
  state: IslandsState,
  step: IslandsStep,
): IslandsPage {
  const progress = readBoard(puzzle, state);
  const sizes: (readonly number[])[] = puzzle.numbers.map((number, area) =>
    number === null ? state.sizes[area]! : [number],
  );
  noteSingles(progress, sizes);
  return createPage(progress, advance(progress, step), sizes, step);
}

/** Writes down the sizes that are certain. */
function noteSingles(progress: Progress, sizes: (readonly number[])[]): void {
  progress.sizes.forEach((left, area) => {
    const only = listSizes(left);
    if (only.length === 1) sizes[area] = only;
  });
}

function createPage(
  { known }: Progress,
  after: Progress,
  sizes: readonly (readonly number[])[],
  step: IslandsStep & { rating?: Rating },
  following: IslandsStep[] = [],
): IslandsPage {
  const found = new Set([step, ...following].flatMap(({ filled }) => filled).concat(step.crossed));
  const cellsThat = (isFilled: boolean) =>
    known.flatMap((each, cell) => (each === isFilled ? [cell] : []));
  return {
    title: nameStep(step),
    rating: step.rating ?? null,
    ratingText: step.rating ? describeRating(step.rating) : '',
    step,
    filled: cellsThat(true),
    crossed: cellsThat(false),
    sizes: [...sizes],
    following,
    consequences: known.flatMap((each, cell) =>
      each === null && after.known[cell] === false && !found.has(cell) ? [cell] : [],
    ),
  };
}

export function movesBefore({ filled, crossed, sizes }: IslandsPage): IslandsMove[] {
  return [
    { cells: crossed, mark: 'cross' },
    { cells: filled, mark: 'filled' },
    // Given numbers are written down as well, which changes nothing.
    ...sizes.flatMap((each, area) => (each.length > 0 ? [{ area, sizes: [...each] }] : [])),
  ];
}

export const movesFor = ({ step: { filled, crossed, sizes } }: IslandsPage): IslandsMove[] => [
  { cells: filled, mark: 'filled' },
  { cells: crossed, mark: 'cross' },
  ...sizes.map((each) => ({ area: each.area, sizes: [...each.sizes] })),
];
