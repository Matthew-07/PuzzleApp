import { edgesAtPoint, edgesOfCell } from '../edges';
import type { FillMark } from '../filling';
import type { Mistake } from '../types';
import { findLayout } from './solve';
import type { SlitherlinkPuzzle, SlitherlinkState } from './types';

type Marks = readonly FillMark[];

const countLines = (marks: Marks, edges: readonly number[]): number =>
  edges.reduce((count, edge) => count + (marks[edge] === 'filled' ? 1 : 0), 0);

/**
 * Empty edges that can't have a line any more: around a number that has its lines, at a grid
 * point that has two, and where a line would come to a dead end. Such crosses lead to others.
 */
export function findRuledOut({ size, numbers }: SlitherlinkPuzzle, marks: Marks): Set<number> {
  const { cells, points } = findLayout(size);
  const ruledOut = new Set<number>();
  const isEmpty = (edge: number) => marks[edge] === 'empty' && !ruledOut.has(edge);
  const add = (edges: readonly number[]) => {
    for (const edge of edges) if (isEmpty(edge)) ruledOut.add(edge);
  };
  for (const [cell, edges] of cells.entries()) {
    const number = numbers[cell]!;
    if (number !== null && countLines(marks, edges) >= number) add(edges);
  }
  for (const edges of points) if (countLines(marks, edges) >= 2) add(edges);
  for (let count = -1; count !== ruledOut.size; ) {
    count = ruledOut.size;
    for (const edges of points) {
      if (countLines(marks, edges) === 0 && edges.filter(isEmpty).length === 1) add(edges);
    }
  }
  return ruledOut;
}

/**
 * Numbers that need no more attention. They have their lines, or for a 0, crosses all around.
 * Fading a 0 from the start would hide the best place to begin.
 */
export function isFinished(
  { size, numbers }: SlitherlinkPuzzle,
  marks: Marks,
  ruledOut: ReadonlySet<number>,
  cell: number,
): boolean {
  const edges = edgesOfCell(size, cell);
  if (countLines(marks, edges) !== numbers[cell]) return false;
  return numbers[cell]! > 0 || edges.every((edge) => marks[edge] === 'cross' || ruledOut.has(edge));
}

/** The lines of every closed loop, whether or not it is the right one. */
function findLoops(size: number, marks: Marks): number[][] {
  const { edgeCount, points, ends } = findLayout(size);
  const seen = new Set<number>();
  const loops: number[][] = [];
  for (let start = 0; start < edgeCount; start++) {
    if (marks[start] !== 'filled' || seen.has(start)) continue;
    const piece = new Set([start]);
    let isLoop = true;
    for (const edge of piece) {
      for (const point of ends[edge]!) {
        const lines = points[point]!.filter((other) => marks[other] === 'filled');
        if (lines.length !== 2) isLoop = false;
        for (const other of lines) piece.add(other);
      }
    }
    for (const edge of piece) seen.add(edge);
    if (isLoop) loops.push([...piece]);
  }
  return loops;
}

/**
 * Loops that are closed although something is missing, by the rules alone: another line, or
 * lines at a number.
 */
export function findEarlyLoops(
  { size, numbers }: SlitherlinkPuzzle,
  { marks }: SlitherlinkState,
): number[][] {
  const loops = findLoops(size, marks);
  const [loop] = loops;
  const lines = marks.filter((mark) => mark === 'filled').length;
  const isRight =
    loop?.length === lines &&
    numbers.every(
      (number, cell) => number === null || countLines(marks, edgesOfCell(size, cell)) === number,
    );
  return isRight ? [] : loops;
}

/** Numbers with too many lines, grid points where three meet, and loops closed too early. */
export function findConflicts(puzzle: SlitherlinkPuzzle, state: SlitherlinkState): Mistake[] {
  const { size, numbers } = puzzle;
  const { marks } = state;
  const lines = new Set(findEarlyLoops(puzzle, state).flat());
  for (let point = 0; point < (size + 1) ** 2; point++) {
    const edges = edgesAtPoint(size, point).filter((edge) => marks[edge] === 'filled');
    if (edges.length > 2) for (const edge of edges) lines.add(edge);
  }
  const clues = numbers.flatMap((number, cell) =>
    number !== null && countLines(marks, edgesOfCell(size, cell)) > number ? [{ clue: cell }] : [],
  );
  return [...clues, ...[...lines].sort((a, b) => a - b).map((edge) => ({ edge }))];
}

/** The cells inside the finished loop. */
export function findInside({ size, solution }: SlitherlinkPuzzle): number[] {
  const lines = new Set(solution);
  const inside: number[] = [];
  let isInside = false;
  for (let cell = 0; cell < size * size; cell++) {
    // Every line on the way from the left changes sides.
    const left = edgesOfCell(size, cell)[3];
    isInside = (cell % size > 0 && isInside) !== lines.has(left);
    if (isInside) inside.push(cell);
  }
  return inside;
}
