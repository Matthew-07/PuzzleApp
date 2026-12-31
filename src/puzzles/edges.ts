/**
 * For puzzles where the player draws lines on the edges of cells and crosses out others: how
 * edges are numbered, their marks and moves, and what a tap or stroke does to them.
 *
 * The edges between rows come first, row by row and including the outside of the board, and then
 * those between columns, also row by row. Grid points are the corners of cells, numbered row by
 * row too. Saved games contain these numbers, so they can't change.
 */
import {
  extendStroke,
  filling,
  startStroke,
  type FillMark,
  type FillRules,
  type FillState,
} from './filling';
import type { Mistake } from './types';

/** One per edge. Filled means that there is a line, so that the rules for filling apply here. */
export type EdgeState = FillState;

/** Gives every listed edge the same mark, so one drag is one move. */
export interface EdgeMove {
  edges: number[];
  mark: FillMark;
}

interface EdgePuzzle {
  size: number;
  /** The edges with a line, in ascending order. */
  solution: number[];
}

export const countEdges = (size: number): number => 2 * size * (size + 1);

/** Where an edge starts, as a column and row of grid points. It goes right or down from there. */
export function placeOfEdge(size: number, edge: number): { x: number; y: number; isAcross: boolean } {
  const across = size * (size + 1);
  return edge < across
    ? { x: edge % size, y: Math.floor(edge / size), isAcross: true }
    : {
        x: (edge - across) % (size + 1),
        y: Math.floor((edge - across) / (size + 1)),
        isAcross: false,
      };
}

/** The edges above, to the right, below and to the left. */
export function edgesOfCell(size: number, cell: number): [number, number, number, number] {
  const row = Math.floor(cell / size);
  const left = size * (size + 1) + cell + row;
  return [cell, left + 1, cell + size, left];
}

/** The cells above and below an edge, or to its left and right. Null is outside the board. */
export function cellsOfEdge(size: number, edge: number): [number | null, number | null] {
  const { x, y, isAcross } = placeOfEdge(size, edge);
  const cell = y * size + x;
  return isAcross
    ? [y > 0 ? cell - size : null, y < size ? cell : null]
    : [x > 0 ? cell - 1 : null, x < size ? cell : null];
}

/** The grid points at its ends. */
export function pointsOfEdge(size: number, edge: number): [number, number] {
  const { x, y, isAcross } = placeOfEdge(size, edge);
  const point = y * (size + 1) + x;
  return [point, point + (isAcross ? 1 : size + 1)];
}

/** The two to four edges that meet at a grid point. */
export function edgesAtPoint(size: number, point: number): number[] {
  const across = size * (size + 1);
  const x = point % (size + 1);
  const y = Math.floor(point / (size + 1));
  const result: number[] = [];
  if (y > 0) result.push(across + point - size - 1);
  if (x < size) result.push(y * size + x);
  if (y < size) result.push(across + point);
  if (x > 0) result.push(y * size + x - 1);
  return result;
}

/** The edge between two grid points next to each other. */
export function edgeBetween(size: number, point: number, next: number): number {
  const first = Math.min(point, next);
  const isAcross = Math.abs(point - next) === 1;
  return isAcross ? first - Math.floor(first / (size + 1)) : size * (size + 1) + first;
}

/** The parts of `PuzzleLogic` that are the same for all of these puzzles. */
export const drawing = {
  initialState: ({ size }: EdgePuzzle): EdgeState => ({
    marks: new Array<FillMark>(countEdges(size)).fill('empty'),
  }),

  applyMove: (puzzle: EdgePuzzle, state: EdgeState, { edges, mark }: EdgeMove): EdgeState =>
    filling.applyMove(puzzle, state, { cells: edges, mark }),

  /** Crosses are the player's notes and don't matter here. */
  isComplete: filling.isComplete,

  /** Lines that aren't in the solution, and crosses where there is one. */
  findMistakes({ solution }: EdgePuzzle, { marks }: EdgeState): Mistake[] {
    const lines = new Set(solution);
    return marks.flatMap((mark, edge) =>
      mark === (lines.has(edge) ? 'cross' : 'filled') ? [{ edge }] : [],
    );
  },

  isNote: () => false,
};

export const clearEdges = ({ size }: EdgePuzzle): EdgeMove => ({
  edges: Array.from({ length: countEdges(size) }, (_, edge) => edge),
  mark: 'empty',
});

/**
 * What a stroke along these edges does. The first gets the mark that a tap would give it, and the
 * others get the same one, as when filling cells.
 */
export function markAlong(
  marks: readonly FillMark[],
  [first, ...others]: readonly number[],
  rules: FillRules,
): EdgeMove {
  if (first === undefined) return { edges: [], mark: 'empty' };
  const move = extendStroke(marks, startStroke(marks, first, rules), first, others, rules);
  return { edges: move.cells, mark: move.mark };
}
