import type { StepPage } from '../../module';
import type { Rated } from '../../types';
import { begin } from '../rate';
import { advance, listSizes, type IslandsStep } from '../steps';
import type { IslandsMove, IslandsPuzzle } from '../types';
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
  /** Cells that can be crossed out right after the step, without any thought. */
  consequences: number[];
}

export function createPages(
  puzzle: IslandsPuzzle,
  steps: readonly Rated<IslandsStep>[],
): IslandsPage[] {
  let progress = begin(puzzle);
  const sizes: (readonly number[])[] = puzzle.numbers.map((number) => (number === null ? [] : [number]));
  return steps.map((step) => {
    const { known } = progress;
    const after = advance(progress, step);
    const found = new Set([...step.filled, ...step.crossed]);
    const cellsThat = (isFilled: boolean) =>
      known.flatMap((each, cell) => (each === isFilled ? [cell] : []));
    const page: IslandsPage = {
      title: nameStep(step),
      rating: step.rating,
      ratingText: describeRating(step.rating),
      step,
      filled: cellsThat(true),
      crossed: cellsThat(false),
      sizes: [...sizes],
      consequences: known.flatMap((each, cell) =>
        each === null && after.known[cell] === false && !found.has(cell) ? [cell] : [],
      ),
    };
    for (const { area, sizes: left } of step.sizes) sizes[area] = left;
    after.sizes.forEach((left, area) => {
      const only = listSizes(left);
      if (only.length === 1) sizes[area] = only;
    });
    progress = after;
    return page;
  });
}

export function movesBefore({ filled, crossed, sizes }: IslandsPage): IslandsMove[] {
  return [
    { cells: crossed, mark: 'cross' },
    { cells: filled, mark: 'filled' },
    // Given numbers are written down as well, which changes nothing.
    ...sizes.flatMap((each, area) => (each.length > 0 ? [{ area, sizes: [...each] }] : [])),
  ];
}
