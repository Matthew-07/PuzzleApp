import { cageDeductions, type Cage } from '../cages';
import {
  addPeers,
  countBits,
  createNumberGrid,
  findBoxes,
  groupDeductions,
  solveWith,
  startCandidates,
  type Candidates,
  type NumberGrid,
} from '../candidates';
import type { SumCage } from './types';

/** What is the same on all boards of one size. */
export interface Shape {
  grid: NumberGrid;
  boxes: number[][];
  /**
   * Rows, columns or boxes side by side, which have a known total. More than half of a board
   * isn't needed, as the rest of it says the same.
   */
  regions: { cells: ReadonlySet<number>; total: number }[];
  deductions: ReturnType<typeof groupDeductions>;
}

function createShape(size: number, boxRows: number, boxColumns: number): Shape {
  const boxes = findBoxes(size, boxRows, boxColumns);
  const grid = createNumberGrid(size, boxes);
  const most = Math.floor(size / 2);
  const groups: (readonly number[])[][] = [];
  for (const lines of [grid.rows, grid.columns]) {
    for (let count = 1; count <= most; count++) {
      for (let first = 0; first + count <= size; first++) {
        groups.push(lines.slice(first, first + count));
      }
    }
  }
  // Boxes from one side of the board to the other are rows or columns.
  const [across, down] = [size / boxColumns, size / boxRows];
  for (let height = 1; height < down; height++) {
    for (let width = 1; width < across; width++) {
      if (height * width > most) continue;
      for (let top = 0; top + height <= down; top++) {
        for (let left = 0; left + width <= across; left++) {
          groups.push(
            boxes.filter((_, box) => {
              const [row, column] = [Math.floor(box / across), box % across];
              return row >= top && row < top + height && column >= left && column < left + width;
            }),
          );
        }
      }
    }
  }
  const regions = groups.map((region) => ({
    cells: new Set(region.flat()),
    total: (region.length * size * (size + 1)) / 2,
  }));
  return { grid, boxes, regions, deductions: groupDeductions(grid) };
}

const shapes = new Map([
  [6, createShape(6, 2, 3)],
  [9, createShape(9, 3, 3)],
]);

export function shapeOf(size: number): Shape {
  const shape = shapes.get(size);
  if (!shape) throw new Error(`No killer sudoku of ${size}×${size}`);
  return shape;
}

/** More cells than this left over from a region say too little. */
const mostLeftOver = 2;

/**
 * Cells whose sum follows from the total of a region: those that are left of it after taking
 * away the cages inside, or those outside of it that belong to cages reaching in.
 */
export function findLeftOver(size: number, cages: readonly SumCage[]): Cage[] {
  const found = new Map<string, Cage>();
  const add = (cells: number[], target: number) => {
    if (cells.length === 0 || cells.length > mostLeftOver) return;
    cells.sort((a, b) => a - b);
    found.set(cells.join(), { cells, operation: '+', target });
  };
  for (const { cells: region, total } of shapeOf(size).regions) {
    const [inside, outside]: [number[], number[]] = [[], []];
    let sumInside = 0;
    let sumReaching = 0;
    for (const { cells, sum } of cages) {
      const within = cells.filter((cell) => region.has(cell));
      if (within.length === 0) continue;
      sumReaching += sum;
      if (within.length === cells.length) sumInside += sum;
      else {
        inside.push(...within);
        outside.push(...cells.filter((cell) => !region.has(cell)));
      }
    }
    add(inside, total - sumInside);
    add(outside, sumReaching - total);
  }
  // Those that are a cage already say nothing new.
  for (const { cells } of cages) found.delete(cells.join());
  return [...found.values()];
}

export interface Solved {
  /** If so, there is only this solution. */
  isSolved: boolean;
  candidates: Candidates;
  /** How many digits are left too many, over all cells. */
  open: number;
}

/** Goes as far as possible with steps that a person could take, from easy to hard. */
export function solve(size: number, cages: readonly SumCage[]): Solved {
  const { grid, deductions } = shapeOf(size);
  const { known, onlyPlace, overlap, sharedDigits, sharedPlaces, fish } = deductions;
  const peers = addPeers(
    grid.peers,
    cages.map(({ cells }) => cells),
  );
  const deduce = (from: readonly Cage[]) => cageDeductions(size, from, peers);
  const { fit, needed } = deduce(
    cages.map(({ cells, sum }) => ({ cells, operation: '+', target: sum })),
  );
  const leftOver = findLeftOver(size, cages);
  const candidates = startCandidates(grid);
  const { isSolved } = solveWith(candidates, [
    known,
    onlyPlace,
    fit,
    deduce(leftOver.filter(({ cells }) => cells.length === 1)).fit,
    needed,
    overlap,
    deduce(leftOver.filter(({ cells }) => cells.length > 1)).fit,
    sharedDigits(2),
    sharedPlaces(2),
    sharedDigits(3),
    sharedPlaces(3),
    fish(2),
  ]);
  const open = candidates.reduce((sum, digits) => sum + countBits(digits) - 1, 0);
  return { isSolved, candidates, open };
}
