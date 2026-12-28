import { createGrid } from './grid';
import type { ParksPuzzle } from './types';

const OPEN = 0;
const PIECE = 1;
const EMPTY = 2;

/**
 * Finds up to `limit` solutions by trying everything, always working on the group with
 * the least freedom. It knows no human techniques, so it checks the logical solver
 * independently.
 */
export function findSolutions(
  puzzle: Pick<ParksPuzzle, 'size' | 'k' | 'regions'>,
  limit: number,
): number[][] {
  const grid = createGrid(puzzle);
  const groupCount = grid.groupCells.length;
  const cells = new Uint8Array(grid.cellCount);
  const open = grid.groupCells.map((group) => group.length);
  const needed: number[] = new Array(groupCount).fill(grid.k);
  const trail: number[] = [];
  const solutions: number[][] = [];

  /** False if some group no longer has enough open cells. */
  function clear(cell: number): boolean {
    if (cells[cell] !== OPEN) return true;
    cells[cell] = EMPTY;
    trail.push(cell);
    let possible = true;
    for (const group of grid.groupsOf[cell]!) {
      if (--open[group]! < needed[group]!) possible = false;
    }
    return possible;
  }

  function place(cell: number): boolean {
    cells[cell] = PIECE;
    trail.push(cell);
    for (const group of grid.groupsOf[cell]!) {
      open[group]!--;
      needed[group]!--;
    }
    for (const neighbour of grid.neighbours[cell]!) if (!clear(neighbour)) return false;
    for (const group of grid.groupsOf[cell]!) {
      if (needed[group] !== 0) continue;
      for (const other of grid.groupCells[group]!) if (!clear(other)) return false;
    }
    return true;
  }

  function undoTo(length: number): void {
    while (trail.length > length) {
      const cell = trail.pop()!;
      const wasPiece = cells[cell] === PIECE;
      cells[cell] = OPEN;
      for (const group of grid.groupsOf[cell]!) {
        open[group]!++;
        if (wasPiece) needed[group]!++;
      }
    }
  }

  function search(): void {
    let tightest = -1;
    let leastSlack = Infinity;
    for (let group = 0; group < groupCount; group++) {
      if (needed[group] === 0) continue;
      const slack = open[group]! - needed[group]!;
      if (slack < 0) return;
      if (slack < leastSlack) {
        leastSlack = slack;
        tightest = group;
      }
    }
    if (tightest === -1) {
      const solution: number[] = [];
      cells.forEach((value, cell) => value === PIECE && solution.push(cell));
      solutions.push(solution);
      return;
    }

    // Either this cell holds a piece or it doesn't, so no solution is found twice.
    const cell = grid.groupCells[tightest]!.find((candidate) => cells[candidate] === OPEN)!;
    const mark = trail.length;
    if (place(cell)) search();
    undoTo(mark);
    if (solutions.length >= limit) return;
    if (clear(cell)) search();
    undoTo(mark);
  }

  if (limit > 0) search();
  return solutions;
}

export function countSolutions(puzzle: ParksPuzzle, limit: number): number {
  return findSolutions(puzzle, limit).length;
}
