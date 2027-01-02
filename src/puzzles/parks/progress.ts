import type { Spread } from './counting';
import { createGrid, describeGroup, type Grid } from './grid';
import type { ParksStep, Group, ParksPuzzle, Technique } from './types';

export type RuleSet = Pick<ParksPuzzle, 'size' | 'k' | 'regions'>;

/** One way for a group to take all the pieces it still needs: the cells to put them in. */
export type Way = readonly number[];

/** What has been worked out so far. A cell is open, holds a piece, or is ruled out. */
export interface Progress {
  grid: Grid;
  open: boolean[];
  pieces: number[];
  /** Pieces each group still needs. */
  needed: number[];
  /** Filled in by `waysFor`, and forgotten whenever something changes. */
  ways: Map<number, Way[]>;
  /** Kept by `counting.ts` to avoid repeating work. */
  spreads: Map<string, Spread>;
}

export function startProgress(puzzle: RuleSet): Progress {
  const grid = createGrid(puzzle);
  return {
    grid,
    open: new Array(grid.cellCount).fill(true),
    pieces: [],
    needed: new Array(grid.groupCells.length).fill(grid.k),
    ways: new Map(),
    spreads: new Map(),
  };
}

export function placePiece(progress: Progress, cell: number): void {
  progress.open[cell] = false;
  progress.pieces.push(cell);
  for (const group of progress.grid.groupsOf[cell]!) progress.needed[group]!--;
  progress.ways.clear();
}

export function ruleOut(progress: Progress, cells: readonly number[]): void {
  for (const cell of cells) progress.open[cell] = false;
  progress.ways.clear();
}

export function openCells({ grid, open }: Progress, group: number): number[] {
  return grid.groupCells[group]!.filter((cell) => open[cell]);
}

export function unfinishedGroups({ needed }: Progress): number[] {
  return needed.flatMap((count, group) => (count > 0 ? [group] : []));
}

/**
 * Every way for a group to take the pieces it still needs, with none touching and no
 * other group getting too many. "Has no room" always means that this list is empty.
 */
export function waysFor(progress: Progress, group: number): Way[] {
  let ways = progress.ways.get(group);
  if (!ways) {
    ways = findWays(progress, group, progress.needed);
    progress.ways.set(group, ways);
  }
  return ways;
}

export function findWays(progress: Progress, group: number, limits: readonly number[]): Way[] {
  const cells = openCells(progress, group);
  const ways: Way[] = [];
  function extend(way: Way, from: number, left: number): void {
    if (left === 0) {
      ways.push(way);
      return;
    }
    for (let index = from; index <= cells.length - left; index++) {
      const cell = cells[index]!;
      if (allows(progress, cell, way, limits)) extend([...way, cell], index + 1, left - 1);
    }
  }
  extend([], 0, progress.needed[group]!);
  return ways;
}

/**
 * The ways a group would seem to have to someone who overlooks that other groups are
 * partly filled. If a conclusion follows from these, it is easier to see.
 */
export function obviousWays(progress: Progress, group: number): Way[] {
  const { needed, grid } = progress;
  if (!needed.some((count, other) => isPartlyFilled(grid, count) && other !== group)) {
    return waysFor(progress, group);
  }
  return findWays(progress, group, obviousLimits(progress, group));
}

function isPartlyFilled({ k }: Grid, needed: number): boolean {
  return needed > 0 && needed < k;
}

/** Pieces each group can still take, ignoring that groups other than this are part full. */
export function obviousLimits({ needed, grid }: Progress, group: number): number[] {
  return needed.map((count, other) =>
    other !== group && isPartlyFilled(grid, count) ? Infinity : count,
  );
}

/** Whether a piece in this cell can go together with pieces in these other cells. */
export function allows(
  { grid }: Progress,
  cell: number,
  others: Way,
  limits: readonly number[],
): boolean {
  // This runs millions of times per puzzle, hence the plain loops.
  const row = cell * grid.cellCount;
  for (const other of others) if (grid.touching[row + other] === 1) return false;
  if (others.length === 0) return true;
  const groups = grid.groupsOf[cell]!;
  for (let kind = 0; kind < 3; kind++) {
    const group = groups[kind]!;
    const limit = limits[group]!;
    // There is nothing to count if there is room for all of them.
    if (others.length < limit) continue;
    let count = 1;
    for (const other of others) if (grid.groupsOf[other]![kind] === group) count++;
    if (count > limit) return false;
  }
  return true;
}

/** Whether a piece in this cell would leave the group unable to follow any of these ways. */
export function blocks(
  progress: Progress,
  cell: number,
  group: number,
  ways: readonly Way[],
  limits: readonly number[] = progress.needed,
): boolean {
  if (progress.grid.groupsOf[cell]!.includes(group)) return !ways.some((way) => way.includes(cell));
  return !ways.some((way) => allows(progress, cell, way, limits));
}

/** The cells used by every one of these ways. */
export function commonCells(ways: readonly Way[]): number[] {
  return ways[0]?.filter((cell) => ways.every((way) => way.includes(cell))) ?? [];
}

/** Fills in the parts of a step that a technique has no use for. */
export function makeStep(
  { grid }: Progress,
  technique: Technique,
  details: { groups?: number[]; within?: number[] } & Partial<
    Omit<ParksStep, 'technique' | 'groups' | 'within'>
  >,
): ParksStep {
  const { groups = [], within = [], ...rest } = details;
  return {
    technique,
    effort: 1,
    groups: groups.map((group) => describeGroup(grid.size, group)),
    within: within.map((group) => describeGroup(grid.size, group)),
    evidence: [],
    counts: [],
    containment: null,
    squares: [],
    whatIf: null,
    reach: null,
    isWhole: false,
    usesRoom: false,
    placed: [],
    eliminated: [],
    ...rest,
  };
}

/** A group whose open cells are exactly as many as the pieces it needs. */
export interface Placement {
  group: Group;
  cells: number[];
}

/** Rules out what follows directly from the pieces placed. */
export function tidyUp(progress: Progress): void {
  for (const piece of progress.pieces) ruleOut(progress, progress.grid.neighbours[piece]!);
  progress.needed.forEach((count, group) => {
    if (count === 0) ruleOut(progress, openCells(progress, group));
  });
}

/** Every piece that can be placed right now. Each cell is listed under one group only. */
export function findPlacements(progress: Progress): Placement[] {
  const { grid, needed } = progress;
  const placements: Placement[] = [];
  const covered = new Set<number>();
  // Regions come last in the numbering but are the easiest to see.
  for (let group = needed.length - 1; group >= 0; group--) {
    const cells = openCells(progress, group);
    if (needed[group]! <= 0 || cells.length !== needed[group]) continue;
    if (cells.every((cell) => covered.has(cell))) continue;
    placements.push({ group: describeGroup(grid.size, group), cells });
    for (const cell of cells) covered.add(cell);
  }
  return placements;
}

export function placeRound(progress: Progress, round: readonly Placement[]): void {
  // With several pieces per group, two groups can need the same cell.
  for (const cell of new Set(round.flatMap(({ cells }) => cells))) placePiece(progress, cell);
  tidyUp(progress);
}

/** Does everything that needs no thought: tidying up and filling in forced cells. */
export function settle(progress: Progress): void {
  tidyUp(progress);
  for (;;) {
    const round = findPlacements(progress);
    if (round.length === 0) return;
    placeRound(progress, round);
  }
}

/** Before the first step that takes any thought. */
export function begin(puzzle: RuleSet): Progress {
  const progress = startProgress(puzzle);
  settle(progress);
  return progress;
}

export function copyProgress(progress: Progress): Progress {
  return {
    ...progress,
    open: [...progress.open],
    pieces: [...progress.pieces],
    needed: [...progress.needed],
    ways: new Map(progress.ways),
  };
}
