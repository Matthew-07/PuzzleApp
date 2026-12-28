import { repeatCounts } from './counting';
import { groupNumber } from './grid';
import {
  applyStep,
  block,
  confine,
  isSolved,
  squeeze,
} from './logic';
import { copyProgress, settle, startProgress, type Progress, type RuleSet } from './progress';
import { findInLines } from './squares';
import { reaches, type ParksStep, type Technique } from './types';
import { whatIf } from './what-if';

/** Steps that need no thought. They are worked out afresh wherever they apply. */
const automatic = new Set<Technique>(['neighbours', 'complete', 'fill']);

export const isDeduction = ({ technique }: ParksStep) => !automatic.has(technique);

/**
 * Leaves out the deductions that a solution can do without, and returns the rest.
 *
 * The solver takes any step it can, so some of them lead nowhere, or only to marks that
 * come for free later. Going backwards, each deduction is dropped if those after it still
 * hold, without getting harder, and still solve the puzzle. By the time a step is tried,
 * any that only it supported have gone, so whole dead ends disappear.
 */
export function pruneSteps(puzzle: RuleSet, steps: readonly ParksStep[]): ParksStep[] {
  const start = startProgress(puzzle);
  settle(start);
  let current = steps.filter(isDeduction);
  // With fewer steps before it, a step can settle more cells itself, which can make
  // others redundant in turn.
  for (;;) {
    const shorter = pruneOnce(start, current);
    if (shorter.length === current.length) return shorter;
    current = shorter;
  }
}

function pruneOnce(start: Progress, deductions: ParksStep[]): ParksStep[] {
  /** The position before each deduction. */
  const before: Progress[] = [];
  let progress = start;
  for (const step of deductions) {
    before.push(progress);
    progress = copyProgress(progress);
    applyStep(progress, step);
    settle(progress);
  }
  if (!isSolved(progress)) return deductions;

  let kept: ParksStep[] = [];
  for (let index = deductions.length - 1; index >= 0; index--) {
    if (!solves(before[index]!, kept)) kept = [deductions[index]!, ...kept];
  }
  return refresh(copyProgress(start), kept);
}

/** Whether these steps, with nothing else but automatic ones, finish the puzzle. */
function solves(from: Progress, steps: readonly ParksStep[]): boolean {
  const progress = copyProgress(from);
  for (const step of steps) {
    if (isAlreadyKnown(progress, step)) continue;
    const found = repeat(progress, step);
    if (!found) return false;
    applyStep(progress, found);
    settle(progress);
  }
  return isSolved(progress);
}

function isAlreadyKnown(progress: Progress, step: ParksStep): boolean {
  return [...step.placed, ...step.eliminated].every((cell) => !progress.open[cell]);
}

/**
 * Makes the same deduction in a position where less may be known. Returns null if it no
 * longer holds, or is harder to see than it was.
 */
function repeat(progress: Progress, step: ParksStep): ParksStep | null {
  const { size } = progress.grid;
  const [group, second] = step.groups.map((each) => groupNumber(size, each));
  const isSame = (found: ParksStep) =>
    found.effort <= step.effort &&
    reaches.indexOf(found.reach!) <= reaches.indexOf(step.reach!) &&
    step.placed.every((cell) => !progress.open[cell] || found.placed.includes(cell)) &&
    step.eliminated.every((cell) => !progress.open[cell] || found.eliminated.includes(cell));
  return attempts().find(isSame) ?? null;

  function attempts(): ParksStep[] {
    const one = (found: ParksStep | null) => (found ? [found] : []);
    switch (step.technique) {
      case 'confinement':
        return one(confine(progress, group!, groupNumber(size, step.within[0]!)));
      case 'squeeze':
        return one(squeeze(progress, group!, step.effort));
      case 'blocking':
        if (progress.needed[group!]! <= 0) return [];
        return block(progress, group!, step.effort === 3 ? 3 : 2);
      case 'squares':
        return one(findInLines(progress, group!, second!));
      case 'counting':
      case 'linked':
        return one(repeatCounts(progress, step));
      case 'whatIf':
        return one(whatIf(progress, step.whatIf!.cell));
      default:
        return [];
    }
  }
}

/** Makes each step again in the position it now comes in, where it may do more. */
function refresh(progress: Progress, steps: readonly ParksStep[]): ParksStep[] {
  return steps.flatMap((step) => {
    if (isAlreadyKnown(progress, step)) return [];
    const found = repeat(progress, step)!;
    applyStep(progress, found);
    settle(progress);
    return [found];
  });
}
