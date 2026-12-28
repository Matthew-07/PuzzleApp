import { createGrid, describeGroup, touches, type Grid } from './grid';
import {
  techniques,
  type ParksLogicResult,
  type ParksPuzzle,
  type ParksState,
  type ParksStep,
  type Technique,
} from './types';

/** What has been worked out so far. A cell is open, holds a piece, or is ruled out. */
interface Progress {
  grid: Grid;
  open: boolean[];
  pieces: number[];
  /** Pieces each group still needs. */
  needed: number[];
}

type RuleSet = Pick<ParksPuzzle, 'size' | 'k' | 'regions'>;

/** Solves as a person would, always taking the easiest step available. */
export function solveLogically(puzzle: RuleSet): ParksLogicResult {
  const progress = startProgress(puzzle);
  const steps: ParksStep[] = [];
  let hardest = -1;
  for (let step = findStep(progress); step; step = findStep(progress)) {
    applyStep(progress, step);
    steps.push(step);
    hardest = Math.max(hardest, techniques.indexOf(step.technique));
  }
  return { solved: isSolved(progress), steps, hardest: techniques[hardest] ?? null };
}

/**
 * The easiest deduction available from the player's position, or null if there is none.
 * It trusts the player's marks, so look for mistakes first.
 */
export function nextStep(puzzle: RuleSet, state: ParksState): ParksStep | null {
  const progress = startProgress(puzzle);
  state.marks.forEach((mark, cell) => {
    if (mark === 'piece') place(progress, cell);
    else if (mark === 'cross') progress.open[cell] = false;
  });
  return findStep(progress);
}

function startProgress(puzzle: RuleSet): Progress {
  const grid = createGrid(puzzle);
  return {
    grid,
    open: new Array(grid.cellCount).fill(true),
    pieces: [],
    needed: new Array(grid.groupCells.length).fill(grid.k),
  };
}

function place({ grid, open, pieces, needed }: Progress, cell: number): void {
  open[cell] = false;
  pieces.push(cell);
  for (const group of grid.groupsOf[cell]!) needed[group]!--;
}

function applyStep(progress: Progress, step: ParksStep): void {
  for (const cell of step.eliminated) progress.open[cell] = false;
  for (const cell of step.placed) place(progress, cell);
}

function isSolved({ grid, pieces, needed }: Progress): boolean {
  return (
    needed.every((count) => count === 0) &&
    pieces.every((a) => pieces.every((b) => !touches(grid.size, a, b)))
  );
}

const finders: Record<Technique, (progress: Progress) => ParksStep | null> = {
  neighbours: findNeighbours,
  complete: findComplete,
  fill: findFill,
  confinement: findConfinement,
  blocking: findBlocking,
  sets: findSets,
};

function findStep(progress: Progress): ParksStep | null {
  for (const technique of techniques) {
    const step = finders[technique](progress);
    if (step) return step;
  }
  return null;
}

function openCells({ grid, open }: Progress, group: number): number[] {
  return grid.groupCells[group]!.filter((cell) => open[cell]);
}

function unfinishedGroups({ needed }: Progress): number[] {
  return needed.flatMap((count, group) => (count > 0 ? [group] : []));
}

function makeStep(
  { grid }: Progress,
  technique: Technique,
  details: { groups?: number[]; within?: number[] } & Partial<
    Pick<ParksStep, 'evidence' | 'placed' | 'eliminated'>
  >,
): ParksStep {
  const { groups = [], within = [], evidence = [], placed = [], eliminated = [] } = details;
  return {
    technique,
    groups: groups.map((group) => describeGroup(grid.size, group)),
    within: within.map((group) => describeGroup(grid.size, group)),
    evidence,
    placed,
    eliminated,
  };
}

function findNeighbours(progress: Progress): ParksStep | null {
  for (const piece of progress.pieces) {
    const eliminated = progress.grid.neighbours[piece]!.filter((cell) => progress.open[cell]);
    if (eliminated.length > 0) {
      return makeStep(progress, 'neighbours', { evidence: [piece], eliminated });
    }
  }
  return null;
}

function findComplete(progress: Progress): ParksStep | null {
  for (let group = 0; group < progress.needed.length; group++) {
    if (progress.needed[group] !== 0) continue;
    const eliminated = openCells(progress, group);
    if (eliminated.length > 0) {
      const evidence = progress.pieces.filter((cell) =>
        progress.grid.groupsOf[cell]!.includes(group),
      );
      return makeStep(progress, 'complete', { groups: [group], evidence, eliminated });
    }
  }
  return null;
}

function findFill(progress: Progress): ParksStep | null {
  for (const group of unfinishedGroups(progress)) {
    const cells = openCells(progress, group);
    if (cells.length === progress.needed[group]) {
      return makeStep(progress, 'fill', { groups: [group], evidence: cells, placed: cells });
    }
  }
  return null;
}

/**
 * If every open cell of one group is also in another, and both need the same number of
 * pieces, then all the other's pieces are in the shared cells.
 */
function findConfinement(progress: Progress): ParksStep | null {
  const { grid, needed } = progress;
  for (const group of unfinishedGroups(progress).reverse()) {
    const cells = openCells(progress, group);
    if (cells.length === 0) continue;
    for (const other of grid.groupsOf[cells[0]!]!) {
      if (other === group || needed[other] !== needed[group]) continue;
      if (!cells.every((cell) => grid.groupsOf[cell]!.includes(other))) continue;
      const eliminated = openCells(progress, other).filter((cell) => !cells.includes(cell));
      if (eliminated.length > 0) {
        return makeStep(progress, 'confinement', {
          groups: [group],
          within: [other],
          evidence: cells,
          eliminated,
        });
      }
    }
  }
  return null;
}

function findBlocking(progress: Progress): ParksStep | null {
  const { grid, open, needed } = progress;
  // Smaller groups are easier to check by eye, so try them first.
  const candidates = unfinishedGroups(progress)
    .map((group) => ({ group, cells: openCells(progress, group) }))
    .sort((a, b) => a.cells.length - b.cells.length);

  for (const { group, cells } of candidates) {
    const eliminated: number[] = [];
    for (let cell = 0; cell < grid.cellCount; cell++) {
      if (!open[cell]) continue;
      const groups = grid.groupsOf[cell]!;
      const stillNeeded = needed[group]! - (groups.includes(group) ? 1 : 0);
      const finished = groups.filter((id) => needed[id] === 1);
      const left = cells.filter(
        (other) =>
          other !== cell &&
          !touches(grid.size, cell, other) &&
          !finished.some((id) => grid.groupsOf[other]!.includes(id)),
      );
      if (!canFit(grid.size, left, stillNeeded)) eliminated.push(cell);
    }
    if (eliminated.length > 0) {
      return makeStep(progress, 'blocking', { groups: [group], evidence: cells, eliminated });
    }
  }
  return null;
}

/** Whether `count` of these cells can hold pieces without any two touching. */
function canFit(size: number, cells: number[], count: number): boolean {
  if (count === 0) return true;
  if (cells.length < count) return false;
  if (count === 1) return true;
  return cells.some((cell, index) =>
    canFit(
      size,
      cells.slice(index + 1).filter((other) => !touches(size, cell, other)),
      count - 1,
    ),
  );
}

/**
 * The same idea as confinement for several groups at once: if some regions lie inside a
 * set of rows and need as many pieces as those rows do, the rows have none to spare for
 * other regions. It works the same way for columns, and for lines inside regions.
 * Smaller sets are tried first.
 */
function findSets(progress: Progress): ParksStep | null {
  const { grid, needed } = progress;
  const { size } = grid;
  const rows = 0;
  const columns = 1;
  const regions = 2;
  const directions = [
    [regions, rows],
    [regions, columns],
    [rows, regions],
    [columns, regions],
  ].map(([innerKind, outerKind]) => {
    // Which outer groups each inner group's open cells fall in, as a bit mask.
    const inner: { group: number; mask: number }[] = [];
    let outerMask = 0;
    for (let index = 0; index < size; index++) {
      const outerGroup = outerKind! * size + index;
      if (needed[outerGroup]! > 0) outerMask |= 1 << index;
      const group = innerKind! * size + index;
      if (needed[group] === 0) continue;
      let mask = 0;
      for (const cell of openCells(progress, group)) {
        mask |= 1 << (grid.groupsOf[cell]![outerKind!]! % size);
      }
      inner.push({ group, mask });
    }
    return { inner, outerMask, outerStart: outerKind! * size };
  });

  for (const chosen of masksBySize(size)) {
    for (const { inner, outerMask, outerStart } of directions) {
      if ((chosen & outerMask) !== chosen) continue;
      let balance = 0;
      for (const { group, mask } of inner) {
        if ((mask & chosen) === mask) balance += needed[group]!;
      }
      if (balance === 0) continue;
      const within: number[] = [];
      for (let index = 0; index < size; index++) {
        if (chosen & (1 << index)) within.push(outerStart + index);
      }
      for (const group of within) balance -= needed[group]!;
      if (balance !== 0) continue;

      const groups = inner.filter(({ mask }) => (mask & chosen) === mask).map((i) => i.group);
      const evidence = groups.flatMap((group) => openCells(progress, group));
      const eliminated = within
        .flatMap((group) => openCells(progress, group))
        .filter((cell) => !evidence.includes(cell));
      if (eliminated.length > 0) {
        return makeStep(progress, 'sets', { groups, within, evidence, eliminated });
      }
    }
  }
  return null;
}

const masksCache = new Map<number, number[]>();

/** Every non-empty proper subset of `size` items as a bit mask, smallest subsets first. */
function masksBySize(size: number): number[] {
  const cached = masksCache.get(size);
  if (cached) return cached;
  const bySize: number[][] = Array.from({ length: size + 1 }, () => []);
  for (let mask = 1; mask < (1 << size) - 1; mask++) {
    let count = 0;
    for (let rest = mask; rest; rest &= rest - 1) count++;
    bySize[count]!.push(mask);
  }
  const masks = bySize.flat();
  masksCache.set(size, masks);
  return masks;
}
