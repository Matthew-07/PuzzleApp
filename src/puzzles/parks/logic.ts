import { findCounting, findLinked } from './counting';
import { touches } from './grid';
import {
  allows,
  blocks,
  commonCells,
  makeStep,
  obviousLimits,
  obviousWays,
  openCells,
  placePiece,
  ruleOut,
  startProgress,
  unfinishedGroups,
  waysFor,
  type Progress,
  type RuleSet,
} from './progress';
import { findSquares } from './squares';
import { findWhatIf } from './what-if';
import {
  techniques,
  type FoundStep,
  type ParksLogicResult,
  type ParksState,
  type ParksStep,
} from './types';

/**
 * The order in which steps are looked for, easiest first. Each level lists every step of
 * its kind. A technique can appear more than once with a limit on its effort, so that a
 * simple case of a harder technique comes before a demanding case of an easier one.
 */
export const levels: readonly ((progress: Progress) => FoundStep[])[] = [
  findNeighbours,
  findComplete,
  findFill,
  findConfinement,
  (progress) => findSqueeze(progress, 1),
  (progress) => findBlocking(progress, 2),
  (progress) => findSqueeze(progress, 2),
  (progress) => findBlocking(progress, 3),
  (progress) => findCounting(progress, 2),
  findSquares,
  (progress) => findCounting(progress, Infinity),
  (progress) => findWhatIf(progress, 2),
  findLinked,
  (progress) => findWhatIf(progress, Infinity),
];

/**
 * Solves as a person would, always taking the easiest step available. `isAllowed` can
 * end the attempt at the first step that is too hard, to save time.
 */
export function solveLogically(
  puzzle: RuleSet,
  isAllowed: (step: ParksStep) => boolean = () => true,
): ParksLogicResult {
  const progress = startProgress(puzzle);
  const steps: ParksStep[] = [];
  let hardest = -1;
  for (let step = findStep(progress); step; step = findStep(progress)) {
    if (!isAllowed(step)) break;
    applyStep(progress, step);
    steps.push(step);
    hardest = Math.max(hardest, techniques.indexOf(step.technique));
  }
  return { solved: isSolved(progress), steps, hardest: techniques[hardest] ?? null };
}

export function applyStep(progress: Progress, step: FoundStep): void {
  ruleOut(progress, step.eliminated);
  for (const cell of step.placed) placePiece(progress, cell);
}

/**
 * The easiest deduction available from the player's position, or null if there is none.
 * It trusts the player's marks, so look for mistakes first.
 */
export function nextStep(puzzle: RuleSet, state: ParksState): ParksStep | null {
  const progress = startProgress(puzzle);
  state.marks.forEach((mark, cell) => {
    if (mark === 'piece') placePiece(progress, cell);
    else if (mark === 'cross') ruleOut(progress, [cell]);
  });
  return findStep(progress);
}

/**
 * The least demanding step at the easiest level that has any. Deductions never undo each
 * other, so the order they are made in can't lead to a dead end, and one route is enough
 * to see how much choice a player has along the way.
 */
function findStep(progress: Progress): ParksStep | null {
  for (const find of levels) {
    const steps = find(progress);
    if (steps.length === 0) continue;
    // Between equals, take the one with fewer cells to look at.
    const easiest = steps.reduce((best, step) =>
      (step.effort - best.effort || step.evidence.length - best.evidence.length) < 0 ? step : best,
    );
    // Different reasons for the same conclusion count once.
    const outcomes = steps.map((step) =>
      [step.placed, step.eliminated].map((cells) => [...cells].sort((a, b) => a - b)).join('/'),
    );
    return { ...easiest, choices: new Set(outcomes).size };
  }
  return null;
}

function isSolved({ grid, pieces, needed }: Progress): boolean {
  return (
    needed.every((count) => count === 0) &&
    pieces.every((a) => pieces.every((b) => !touches(grid.size, a, b)))
  );
}

function findNeighbours(progress: Progress): FoundStep[] {
  return progress.pieces.flatMap((piece) => {
    const eliminated = progress.grid.neighbours[piece]!.filter((cell) => progress.open[cell]);
    if (eliminated.length === 0) return [];
    return [makeStep(progress, 'neighbours', { evidence: [piece], eliminated })];
  });
}

function findComplete(progress: Progress): FoundStep[] {
  return progress.needed.flatMap((count, group) => {
    const eliminated = count === 0 ? openCells(progress, group) : [];
    if (eliminated.length === 0) return [];
    const evidence = progress.pieces.filter((cell) =>
      progress.grid.groupsOf[cell]!.includes(group),
    );
    return [makeStep(progress, 'complete', { groups: [group], evidence, eliminated })];
  });
}

function findFill(progress: Progress): FoundStep[] {
  // Regions come last in the numbering but are the easiest to see.
  return unfinishedGroups(progress)
    .reverse()
    .flatMap((group) => {
      const cells = openCells(progress, group);
      if (cells.length !== progress.needed[group]) return [];
      return [makeStep(progress, 'fill', { groups: [group], evidence: cells, placed: cells })];
    });
}

/**
 * If every open cell of one group is also in another, and both need the same number of
 * pieces, then all the other's pieces are in the shared cells. This is the simplest case
 * of counting, common enough to look for by itself.
 */
function findConfinement(progress: Progress): FoundStep[] {
  const { grid, needed } = progress;
  // Regions come last in the numbering but are the easiest to see.
  return unfinishedGroups(progress)
    .reverse()
    .flatMap((group) => {
      const cells = openCells(progress, group);
      if (cells.length === 0) return [];
      return grid.groupsOf[cells[0]!]!.flatMap((other) => {
        if (other === group || needed[other] !== needed[group]) return [];
        if (!cells.every((cell) => grid.groupsOf[cell]!.includes(other))) return [];
        const eliminated = openCells(progress, other).filter((cell) => !cells.includes(cell));
        if (eliminated.length === 0) return [];
        const details = { groups: [group], within: [other], evidence: cells, eliminated };
        return [makeStep(progress, 'confinement', details)];
      });
    });
}

/** Cells that every way of finishing a group needs. With one piece per group, never. */
function findSqueeze(progress: Progress, maxEffort: number): FoundStep[] {
  return unfinishedGroups(progress).flatMap((group) => {
    const placed = commonCells(waysFor(progress, group));
    if (placed.length === 0) return [];
    const isObvious = commonCells(obviousWays(progress, group)).length === placed.length;
    const effort = isObvious ? 1 : 2;
    if (effort > maxEffort) return [];
    const evidence = openCells(progress, group);
    return [makeStep(progress, 'squeeze', { effort, groups: [group], evidence, placed })];
  });
}

/** Cells that would leave a group without room, split up by how easy that is to see. */
function findBlocking(progress: Progress, maxEffort: 2 | 3): FoundStep[] {
  return unfinishedGroups(progress).flatMap((group) => {
    if (waysFor(progress, group).length === 0) return [];
    const isObvious = maxEffort === 2;
    const ways = isObvious ? obviousWays(progress, group) : waysFor(progress, group);
    const limits = isObvious ? obviousLimits(progress, group) : progress.needed;
    const evidence = openCells(progress, group);
    const byEffort = new Map<number, number[]>();
    progress.open.forEach((open, cell) => {
      if (!open || !blocks(progress, cell, group, ways, limits)) return;
      const closesGroup = evidence.every(
        (other) => other === cell || !allows(progress, cell, [other], limits),
      );
      const effort = !isObvious ? 3 : closesGroup ? 1 : 2;
      byEffort.set(effort, [...(byEffort.get(effort) ?? []), cell]);
    });
    return [...byEffort].map(([effort, eliminated]) =>
      makeStep(progress, 'blocking', { effort, groups: [group], evidence, eliminated }),
    );
  });
}
