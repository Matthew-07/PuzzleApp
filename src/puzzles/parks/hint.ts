import { findFill } from './logic';
import { placePiece, ruleOut, startProgress, tidyUp, type Progress, type RuleSet } from './progress';
import { pruneSteps } from './prune';
import { findEasiestRoute } from './score';
import type { ParksState, ParksStep } from './types';

/** What the player's marks say, and the cells that their trees rule out. */
export function readBoard(puzzle: RuleSet, { marks }: Pick<ParksState, 'marks'>): Progress {
  const progress = startProgress(puzzle);
  marks.forEach((mark, cell) => {
    if (mark === 'piece') placePiece(progress, cell);
    else if (mark === 'cross') ruleOut(progress, [cell]);
  });
  tidyUp(progress);
  return progress;
}

/** A piece that can be placed, or else the first step of the easiest way to finish from here. */
export function findHint(puzzle: RuleSet, state: Pick<ParksState, 'marks'>): ParksStep | null {
  const progress = readBoard(puzzle, state);
  return (
    findFill(progress)[0] ?? pruneSteps(progress, findEasiestRoute(progress))[0] ?? null
  );
}
