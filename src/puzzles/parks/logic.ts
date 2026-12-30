import { findCounting, findLinked } from './counting';
import { touches } from './grid';
import {
  allows,
  blocks,
  commonCells,
  findWays,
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
  type ParksLogicResult,
  type ParksState,
  type Reach,
  type ParksStep,
} from './types';

type Level = (progress: Progress) => ParksStep[];

/** Steps that need no thought. */
const automaticLevels: readonly Level[] = [findNeighbours, findComplete, findFill];

/** Steps that come from looking at one group, easiest first. */
export const simpleLevels: readonly Level[] = [
  findConfinement,
  (progress) => findSqueeze(progress, 1),
  (progress) => findBlocking(progress, 2),
  (progress) => findSqueeze(progress, 2),
  (progress) => findBlocking(progress, 3),
];

/** Steps that combine several groups or try something out, easiest first. */
export const harderLevels: readonly Level[] = [
  (progress) => findCounting(progress, 2),
  findSquares,
  (progress) => findCounting(progress, Infinity),
  (progress) => findWhatIf(progress, 2),
  findLinked,
  (progress) => findWhatIf(progress, Infinity),
];

/**
 * The order in which steps are looked for, easiest first. Each level lists every step of
 * its kind. A technique can appear more than once with a limit on its effort, so that a
 * simple case of a harder technique comes before a demanding case of an easier one.
 */
export const levels: readonly Level[] = [...automaticLevels, ...simpleLevels, ...harderLevels];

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

export function applyStep(progress: Progress, step: ParksStep): void {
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
 * other, so the order they are made in can't lead to a dead end.
 */
function findStep(progress: Progress): ParksStep | null {
  for (const find of levels) {
    const steps = find(progress);
    if (steps.length === 0) continue;
    // Between equals, take the one with fewer cells to look at.
    const easiest = steps.reduce((best, step) =>
      (step.effort - best.effort || step.evidence.length - best.evidence.length) < 0 ? step : best,
    );
    return easiest;
  }
  return null;
}

export function isSolved({ grid, pieces, needed }: Progress): boolean {
  return (
    needed.every((count) => count === 0) &&
    pieces.every((a) => pieces.every((b) => !touches(grid.size, a, b)))
  );
}

function findNeighbours(progress: Progress): ParksStep[] {
  return progress.pieces.flatMap((piece) => {
    const eliminated = progress.grid.neighbours[piece]!.filter((cell) => progress.open[cell]);
    if (eliminated.length === 0) return [];
    return [makeStep(progress, 'neighbours', { evidence: [piece], eliminated })];
  });
}

function findComplete(progress: Progress): ParksStep[] {
  return progress.needed.flatMap((count, group) => {
    const eliminated = count === 0 ? openCells(progress, group) : [];
    if (eliminated.length === 0) return [];
    const evidence = progress.pieces.filter((cell) =>
      progress.grid.groupsOf[cell]!.includes(group),
    );
    return [makeStep(progress, 'complete', { groups: [group], evidence, eliminated })];
  });
}

function findFill(progress: Progress): ParksStep[] {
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
function findConfinement(progress: Progress): ParksStep[] {
  const { grid } = progress;
  // Regions come last in the numbering but are the easiest to see.
  return unfinishedGroups(progress)
    .reverse()
    .flatMap((group) => {
      const first = openCells(progress, group)[0];
      if (first === undefined) return [];
      return grid.groupsOf[first]!.flatMap((other) => confine(progress, group, other) ?? []);
    });
}

export function confine(progress: Progress, group: number, other: number): ParksStep | null {
  const { grid, needed } = progress;
  if (other === group || needed[group]! <= 0 || needed[other] !== needed[group]) return null;
  const cells = openCells(progress, group);
  if (!cells.every((cell) => grid.groupsOf[cell]!.includes(other))) return null;
  const eliminated = openCells(progress, other).filter((cell) => !cells.includes(cell));
  if (eliminated.length === 0) return null;
  const isWhole = grid.groupCells[group]!.every((cell) => grid.groupsOf[cell]!.includes(other));
  const details = { groups: [group], within: [other], isWhole, evidence: cells, eliminated };
  return makeStep(progress, 'confinement', details);
}

/** Cells that every way of finishing a group needs. With one piece per group, never. */
function findSqueeze(progress: Progress, maxEffort: number): ParksStep[] {
  return unfinishedGroups(progress).flatMap((group) => squeeze(progress, group, maxEffort) ?? []);
}

export function squeeze(progress: Progress, group: number, maxEffort: number): ParksStep | null {
  const placed = commonCells(waysFor(progress, group));
  if (placed.length === 0) return null;
  const isObvious = commonCells(obviousWays(progress, group)).length === placed.length;
  const effort = isObvious ? 1 : 2;
  if (effort > maxEffort) return null;
  const evidence = openCells(progress, group);
  return makeStep(progress, 'squeeze', { effort, groups: [group], evidence, placed });
}

/** Cells that would leave a group without room, split up by how easy that is to see. */
function findBlocking(progress: Progress, maxEffort: 2 | 3): ParksStep[] {
  // With one piece per group none is ever partly filled, so there is nothing to overlook.
  if (maxEffort === 3 && progress.grid.k === 1) return [];
  return unfinishedGroups(progress).flatMap((group) => block(progress, group, maxEffort));
}

export function block(progress: Progress, group: number, maxEffort: 2 | 3): ParksStep[] {
  if (waysFor(progress, group).length === 0) return [];
  const isObvious = maxEffort === 2;
  const ways = isObvious ? obviousWays(progress, group) : waysFor(progress, group);
  const limits = isObvious ? obviousLimits(progress, group) : progress.needed;
  // How it looks to someone who only sees what is too close together.
  const closeness = progress.needed.map((count, other) => (other === group ? count : Infinity));
  const closeWays = progress.grid.k > 1 ? findWays(progress, group, closeness) : [];
  const evidence = openCells(progress, group);
  const crossed = progress.grid.groupCells[group]!.filter(
    (cell) => !progress.open[cell] && !progress.pieces.includes(cell),
  );
  type Kind = Pick<ParksStep, 'effort' | 'reach' | 'isWhole' | 'usesRoom' | 'eliminated'>;
  const byKind = new Map<string, Kind>();
  progress.open.forEach((open, cell) => {
    if (!open || !blocks(progress, cell, group, ways, limits)) return;
    const closesGroup = evidence.every(
      (other) => other === cell || !allows(progress, cell, [other], limits),
    );
    const effort = !isObvious ? 3 : closesGroup ? 1 : 2;
    const reach = reachOf(progress, cell, evidence, limits);
    const isWhole = !crossed.some((other) => allows(progress, cell, [other], limits));
    const usesRoom = effort === 2 && !blocks(progress, cell, group, closeWays, closeness);
    const key = `${effort} ${reach} ${isWhole} ${usesRoom}`;
    const kind = byKind.get(key);
    if (kind) kind.eliminated.push(cell);
    else byKind.set(key, { effort, reach, isWhole, usesRoom, eliminated: [cell] });
  });
  return [...byKind.values()].map((kind) =>
    makeStep(progress, 'blocking', { ...kind, groups: [group], evidence }),
  );
}

/** What a player has to look at to see which of these cells a piece would rule out. */
function reachOf(
  progress: Progress,
  cell: number,
  others: readonly number[],
  limits: readonly number[],
): Reach {
  const { size } = progress.grid;
  const isInRow = (other: number) => Math.floor(cell / size) === Math.floor(other / size);
  const isInColumn = (other: number) => cell % size === other % size;
  const apart = others.filter(
    (other) =>
      other !== cell &&
      !touches(size, cell, other) &&
      !allows(progress, cell, [other], limits),
  );
  if (apart.length === 0) return 'touching';
  if (!apart.every((other) => isInRow(other) || isInColumn(other))) return 'region';
  return apart.every(isInRow) || apart.every(isInColumn) ? 'line' : 'lines';
}
