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
  /** See `touchTable`. */
  touching: Uint8Array;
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
  return { size, k, cellCount, groupCells, groupsOf, neighbours: touchingCells(size), touching: touchTable(size) };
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

const touchTables = new Map<number, Uint8Array>();

/** A table with a 1 at `a * size * size + b` if the two cells touch. */
export function touchTable(size: number): Uint8Array {
  let table = touchTables.get(size);
  if (!table) {
    const cellCount = size * size;
    table = new Uint8Array(cellCount * cellCount);
    for (const [a, others] of touchingCells(size).entries()) {
      for (const b of others) table[a * cellCount + b] = 1;
    }
    touchTables.set(size, table);
  }
  return table;
}

export function touches(size: number, a: number, b: number): boolean {
  return touchTable(size)[a * size * size + b] === 1;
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

/** The number of a group, the reverse of `describeGroup`. */
export function groupNumber(size: number, { kind, index }: Group): number {
  return (kind === 'row' ? 0 : kind === 'column' ? size : size * 2) + index;
}

export function describeGroup(size: number, group: number): Group {
  const kind = group < size ? 'row' : group < size * 2 ? 'column' : 'region';
  return { kind, index: group % size };
}
