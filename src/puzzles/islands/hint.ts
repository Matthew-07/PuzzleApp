import { knownSizes } from './play';
import { difficultyOf, findOptions, findRoute, pruneRoute } from './rate';
import { finishing, isPartOf } from './shorter';
import { continueFrom, settle, type IslandsStep, type Progress } from './steps';
import type { IslandsPuzzle, IslandsState } from './types';

/** What the player's marks and sizes say, and what follows from them without thought. */
export function readBoard(puzzle: IslandsPuzzle, state: IslandsState): Progress {
  const progress = continueFrom(puzzle, state, knownSizes(puzzle, state));
  settle(progress);
  return progress;
}

/** The first step of the easiest way to finish from here. */
export function findHint(puzzle: IslandsPuzzle, state: IslandsState): IslandsStep | null {
  const progress = readBoard(puzzle, state);
  const route = findRoute(progress).steps;
  const first = pruneRoute(progress, route)[0];
  if (!first) return null;
  // Not just a part of what the neighbours tell about an area.
  const most = difficultyOf(progress, first) + finishing;
  const wholes = findOptions(progress).filter(
    ({ step, difficulty }) => isPartOf(first, step) && difficulty <= most,
  );
  return wholes.reduce<IslandsStep>((best, { step }) => (isPartOf(best, step) ? step : best), first);
}
