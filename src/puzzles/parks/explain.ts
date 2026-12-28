import { applyStep, harderLevels, simpleLevels, solveLogically } from './logic';
import { copyProgress, settle, startProgress, type Progress, type RuleSet } from './progress';
import { pruneSteps } from './prune';
import type { FoundStep, ParksStep, Technique } from './types';

const simple = new Set<Technique>(['confinement', 'squeeze', 'blocking']);

/**
 * A short solution to show to a person. `solveLogically` finds out what a puzzle needs at
 * least; this uses the same techniques, but prefers the steps that lead furthest.
 */
export function explain(puzzle: RuleSet): ParksStep[] {
  const needed = solveLogically(puzzle).steps.filter(({ technique }) => simple.has(technique));
  const maxEffort = Math.max(1, ...needed.map(({ effort }) => effort));
  return pruneSteps(puzzle, findDirectRoute(puzzle, maxEffort));
}

/**
 * Solves by always taking the step that settles the most cells for its effort. All simple
 * steps up to `maxEffort` are weighed against each other, because always starting with the
 * easiest kind gives many small steps. Harder ones are still only used when needed.
 */
function findDirectRoute(puzzle: RuleSet, maxEffort: number): ParksStep[] {
  const findSimple = (progress: Progress) => simpleLevels.flatMap((find) => find(progress));
  const levels = [
    (progress: Progress) => findSimple(progress).filter(({ effort }) => effort <= maxEffort),
    findSimple,
    ...harderLevels,
  ];
  const progress = startProgress(puzzle);
  settle(progress);
  const route: ParksStep[] = [];
  for (;;) {
    const step = levels.reduce<FoundStep | null>(
      (found, find) => found ?? mostRewarding(progress, find(progress)),
      null,
    );
    if (!step) return route;
    applyStep(progress, step);
    settle(progress);
    // Pruning counts the choices, once it is clear which steps remain.
    route.push({ ...step, choices: 1 });
  }
}

function mostRewarding(progress: Progress, steps: readonly FoundStep[]): FoundStep | null {
  let best: FoundStep | null = null;
  let bestReward = -1;
  for (const step of steps) {
    const reward = countSettled(progress, step) / step.effort;
    const isBetter = reward > bestReward || (reward === bestReward && step.effort < best!.effort);
    if (!isBetter) continue;
    best = step;
    bestReward = reward;
  }
  return best;
}

/** How many cells a step settles, including everything that follows without thought. */
function countSettled(progress: Progress, step: FoundStep): number {
  const after = copyProgress(progress);
  applyStep(after, step);
  settle(after);
  return progress.open.filter((open, cell) => open && !after.open[cell]).length;
}
