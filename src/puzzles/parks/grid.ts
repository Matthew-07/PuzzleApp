import type { Group, ParksPuzzle } from './types';

/**
 * Lookup tables for one puzzle. Rows, columns and regions are all "groups" with the
 * same rule, numbered together: rows, then columns, then regions.
 */
export interface Grid {
  size: number;
  k: number;
  cellCount: number;
  groupCells: number[][];
  /** The row, column and region of each cell. */
  groupsOf: [number, number, number][];
  neighbours: number[][];
}

export function createGrid(puzzle: Pick<ParksPuzzle, 'size' | 'k' | 'regions'>): Grid {
  const { size, k, regions } = puzzle;
  const cellCount = size * size;
  const groupCells: number[][] = Array.from({ length: size * 3 }, () => []);
  const groupsOf: [number, number, number][] = [];
  for (let cell = 0; cell < cellCount; cell++) {
    const groups: [number, number, number] = [
      Math.floor(cell / size),
      size + (cell % size),
      size * 2 + regions[cell]!,
    ];
    groupsOf.push(groups);
    for (const group of groups) groupCells[group]!.push(cell);
  }
  return { size, k, cellCount, groupCells, groupsOf, neighbours: touchingCells(size) };
}

const touchingBySize = new Map<number, number[][]>();

/** For each cell, the up to eight cells it touches. */
export function touchingCells(size: number): number[][] {
  const cached = touchingBySize.get(size);
  if (cached) return cached;
  const result: number[][] = [];
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const cells: number[] = [];
      for (let r = Math.max(0, row - 1); r <= Math.min(size - 1, row + 1); r++) {
        for (let c = Math.max(0, column - 1); c <= Math.min(size - 1, column + 1); c++) {
          if (r !== row || c !== column) cells.push(r * size + c);
        }
      }
      result.push(cells);
    }
  }
  touchingBySize.set(size, result);
  return result;
}

export function touches(size: number, a: number, b: number): boolean {
  return (
    a !== b &&
    Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1 &&
    Math.abs((a % size) - (b % size)) <= 1
  );
}

/** The up to four cells sharing an edge with this one, which is what connects regions. */
export function edgeNeighbours(size: number, cell: number): number[] {
  const column = cell % size;
  const result: number[] = [];
  if (cell >= size) result.push(cell - size);
  if (column > 0) result.push(cell - 1);
  if (column < size - 1) result.push(cell + 1);
  if (cell < size * (size - 1)) result.push(cell + size);
  return result;
}

export function describeGroup(size: number, group: number): Group {
  const kind = group < size ? 'row' : group < size * 2 ? 'column' : 'region';
  return { kind, index: group % size };
}
