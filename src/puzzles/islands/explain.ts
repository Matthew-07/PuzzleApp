import type { Explanation, Rated } from '../types';
import { begin, findRoute, joinFits, pruneRoute, scoreRoute } from './rate';
import { expectWaits } from './routes';
import { findShortRoute } from './shorter';
import type { IslandsStep } from './steps';
import type { IslandsPuzzle } from './types';

/**
 * The route that always takes the easiest step, and a shorter one. Both without the steps that
 * they can do without.
 */
export function explain(puzzle: IslandsPuzzle): Required<Explanation<Rated<IslandsStep>>> {
  const start = begin(puzzle);
  const needed = pruneRoute(start, findRoute(start).steps);
  const easiest = joinFits(start, needed);
  const short = findShortRoute(start, needed);
  const pages = short.filter(({ isFollowing }) => !isFollowing).length;
  const shortest = pages < easiest.length ? short : easiest;
  return { shortest, easiest, score: scoreRoute(easiest) };
}

/**
 * Turns the long waits to expect into how hard such puzzles felt from 1 to 5 in recorded
 * solves, as the levels of Parks do. It goes up evenly for each doubling.
 */
export const score = (puzzle: IslandsPuzzle): number =>
  Math.max(0, 3.3 + 0.55 * Math.log2(expectWaits(puzzle)));
