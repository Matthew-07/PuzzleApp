import type { Explanation } from '../types';
import { settle, startProgress, type Progress, type RuleSet } from './progress';
import { pruneSteps } from './prune';
import { sum } from '../score';
import {
  advance,
  findEasiestRoute,
  findOptions,
  findSimple,
  rateRoute,
  rateStep,
  scoreRoute,
} from './score';
import type { ParksStep } from './types';

/** How much harder than necessary a step may be, if that makes the solution shorter. */
const tolerance = 0.5;

export function explain(puzzle: RuleSet): Required<Explanation<ParksStep>> {
  const easiest = rateRoute(puzzle, pruneSteps(puzzle, findEasiestRoute(puzzle)));
  const hardest = Math.max(0, ...easiest.map(({ rating }) => sum(rating.parts)));
  const acceptable = hardest + tolerance;
  const direct = findDirectRoute(puzzle, acceptable);
  return {
    shortest: rateRoute(puzzle, pruneSteps(puzzle, direct, acceptable)),
    easiest,
    score: scoreRoute(easiest),
  };
}

/**
 * Solves by always taking the step that settles the most cells for its difficulty. Steps
 * that combine groups are only used when looking at one group gives nothing.
 */
function findDirectRoute(puzzle: RuleSet, maxDifficulty: number): ParksStep[] {
  const route: ParksStep[] = [];
  let progress = startProgress(puzzle);
  settle(progress);
  for (;;) {
    const step =
      mostRewarding(progress, findSimple(progress), maxDifficulty) ??
      mostRewarding(progress, findOptions(progress, tolerance).map((option) => option.step));
    if (!step) return route;
    route.push(step);
    progress = advance(progress, step);
  }
}

function mostRewarding(
  progress: Progress,
  steps: readonly ParksStep[],
  maxDifficulty = Infinity,
): ParksStep | null {
  const count = ({ open }: Progress) => open.filter(Boolean).length;
  let best: { step: ParksStep; reward: number; difficulty: number } | null = null;
  for (const step of steps) {
    const difficulty = sum(rateStep(progress, step));
    if (difficulty > maxDifficulty) continue;
    const reward = (count(progress) - count(advance(progress, step))) / difficulty;
    const isBetter =
      !best || reward > best.reward || (reward === best.reward && difficulty < best.difficulty);
    if (isBetter) best = { step, reward, difficulty };
  }
  return best?.step ?? null;
}
