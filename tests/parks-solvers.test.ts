import { beforeAll, describe, expect, it } from 'vitest';
import { countSolutions, findSolutions } from '../src/puzzles/parks/exhaustive';
import { placePieces } from '../src/puzzles/parks/generate';
import { solveLogically } from '../src/puzzles/parks/logic';
import { growRegions } from '../src/puzzles/parks/regions';
import { techniques, type Group, type ParksPuzzle } from '../src/puzzles/parks/types';
import { createRng, type Rng } from '../src/puzzles/random';

/** Lists every arrangement obeying the row, column and touching rules, ignoring regions. */
function allArrangements(size: number, k: number): number[][] {
  const found: number[][] = [];
  function extend(pieces: number[], from: number): void {
    if (pieces.length === size * k) {
      found.push(pieces);
      return;
    }
    const row = Math.floor(pieces.length / k);
    for (let cell = Math.max(from, row * size); cell < (row + 1) * size; cell++) {
      const column = cell % size;
      if (pieces.filter((piece) => piece % size === column).length === k) continue;
      const touching = pieces.some(
        (piece) =>
          Math.abs(Math.floor(piece / size) - row) <= 1 && Math.abs((piece % size) - column) <= 1,
      );
      if (!touching) extend([...pieces, cell], cell + 1);
    }
  }
  extend([], 0);
  return found;
}

/** The naive solver: keep the arrangements with k pieces in every region. */
function bruteForce({ size, k, regions }: ParksPuzzle, arrangements: number[][]): number[][] {
  return arrangements.filter((pieces) => {
    const counts = new Array(size).fill(0);
    for (const piece of pieces) counts[regions[piece]!]++;
    return counts.every((count) => count === k);
  });
}

/**
 * A board with at least one solution, often several. With k > 1 the regions grow from
 * pieces that are close but not joined, so they aren't connected. Neither solver minds.
 */
function randomBoard(size: number, k: number, rng: Rng): ParksPuzzle {
  const solution = placePieces(size, k, rng);
  const seeds = Array.from({ length: size }, (_, id) => solution.slice(id * k, (id + 1) * k));
  return { size, k, solution, regions: growRegions(size, seeds, rng) };
}

function isIn({ size, regions }: ParksPuzzle, cell: number, { kind, index }: Group): boolean {
  if (kind === 'row') return Math.floor(cell / size) === index;
  return (kind === 'column' ? cell % size : regions[cell]) === index;
}

const inOrder = (solutions: number[][]) => solutions.map((cells) => cells.join()).sort();

/** With one piece per group, no way of filling one leaves anything to squeeze or link. */
const onePiece = ['squeeze', 'linked'];

describe.each([
  { size: 5, k: 1, boards: 200, unused: onePiece },
  { size: 6, k: 1, boards: 200, unused: onePiece },
  { size: 7, k: 1, boards: 200, unused: onePiece },
  { size: 8, k: 2, boards: 200, unused: ['linked'] },
  { size: 9, k: 2, boards: 60, unused: [] },
])('$size×$size with $k per group', ({ size, k, boards, unused }) => {
  let cases: { board: ParksPuzzle; expected: number[][] }[];

  beforeAll(() => {
    const arrangements = allArrangements(size, k);
    cases = Array.from({ length: boards }, (_, index) => {
      const board = randomBoard(size, k, createRng(`solvers/${size}/${k}/${index}`));
      return { board, expected: bruteForce(board, arrangements) };
    });
  });

  it('finds the same solutions as brute force', () => {
    for (const { board, expected } of cases) {
      expect(inOrder(findSolutions(board, Infinity))).toEqual(inOrder(expected));
    }
  });

  it('stops counting at the limit', () => {
    for (const { board, expected } of cases) {
      expect(countSolutions(board, 2)).toBe(Math.min(2, expected.length));
    }
  });

  it('only makes deductions that hold in every solution', () => {
    const used = new Set<string>();
    for (const { board, expected } of cases) {
      const { solved, steps } = solveLogically(board);
      const placed = new Set<number>();
      for (const step of steps) {
        for (const solution of expected) {
          expect(step.placed.every((cell) => solution.includes(cell))).toBe(true);
          expect(step.eliminated.some((cell) => solution.includes(cell))).toBe(false);
          for (const { within, total, known, concluded } of step.counts) {
            const inside = (cell: number) => within.some((group) => isIn(board, cell, group));
            const left = solution.filter((cell) => !placed.has(cell) && inside(cell));
            expect(left).toHaveLength(total);
            for (const { group, min, max } of [...known, ...concluded]) {
              const count = left.filter((cell) => isIn(board, cell, group)).length;
              expect(count).toBeGreaterThanOrEqual(min);
              expect(count).toBeLessThanOrEqual(max);
            }
          }
        }
        for (const cell of step.placed) placed.add(cell);
      }
      if (solved) expect(expected).toHaveLength(1);
      for (const { technique } of steps) used.add(technique);
    }
    const expected = techniques.filter((technique) => !unused.includes(technique));
    expect([...used].sort(), 'the boards exercise every technique').toEqual([...expected].sort());
  });
});

describe('impossible boards', () => {
  it('have no solutions and are not reported as solved', () => {
    // Regions 0 and 1 are the top row, which has room for only one piece.
    const regions = [0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3];
    const board = { size: 4, k: 1, regions, solution: [] };
    expect(countSolutions(board, 2)).toBe(0);
    expect(solveLogically(board).solved).toBe(false);
  });
});
