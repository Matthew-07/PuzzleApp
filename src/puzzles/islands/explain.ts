import type { Explanation } from '../types';
import { begin, findRoute, joinFits, pruneRoute, scoreRoute } from './rate';
import { expectWaits } from './routes';
import type { IslandsStep } from './steps';
import type { IslandsPuzzle } from './types';

/** The route that always takes the easiest step, without those that it can do without. */
export function explain(puzzle: IslandsPuzzle): Explanation<IslandsStep> {
  const start = begin(puzzle);
  const easiest = joinFits(start, pruneRoute(start, findRoute(start).steps));
  return { easiest, score: scoreRoute(easiest) };
}

/**
 * Turns the long waits to expect into how hard such puzzles felt from 1 to 5 in recorded
 * solves, as the levels of Parks do. It goes up evenly for each doubling.
 */
export const score = (puzzle: IslandsPuzzle): number =>
  Math.max(0, 3.3 + 0.55 * Math.log2(expectWaits(puzzle)));
