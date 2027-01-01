import { toDifficulty } from '../score';
import type { Explanation } from '../types';
import { begin, findRoute, joinFits, pruneRoute, rateRoute, scoreRoute } from './rate';
import type { IslandsStep, Technique } from './steps';
import type { IslandsPuzzle } from './types';

/** The steps that take longest to find, by the pauses in recorded solves. */
const demanding = new Set<Technique>(['room', 'pair']);

const findNeeded = (puzzle: IslandsPuzzle): IslandsStep[] => {
  const start = begin(puzzle);
  return pruneRoute(start, findRoute(start).steps);
};

export const countDemanding = (puzzle: IslandsPuzzle): number =>
  findNeeded(puzzle).filter(({ technique }) => demanding.has(technique)).length;

/** The route that always takes the easiest step, without those that it can do without. */
export function explain(puzzle: IslandsPuzzle): Explanation<IslandsStep> {
  const start = begin(puzzle);
  const easiest = rateRoute(start, joinFits(start, findNeeded(puzzle)));
  return { easiest, score: scoreRoute(easiest) };
}

/** A first guess, from the easiest route only. */
export const score = (puzzle: IslandsPuzzle): number => toDifficulty(explain(puzzle).score.total);
