import type { FillMark } from '../filling';
import { findClues, findRuns } from './lines';
import type { NonogramPuzzle } from './types';

/** Which rows and columns have exactly the runs of their clue. They could still be wrong. */
function findFinished({ size, rows, columns }: NonogramPuzzle, marks: readonly FillMark[]) {
  const now = findClues(marks.map((mark) => mark === 'filled'), size);
  const matches = (clue: number[], runs: number[]) => clue.join() === runs.join();
  return {
    rows: rows.map((clue, row) => matches(clue, now.rows[row]!)),
    columns: columns.map((clue, column) => matches(clue, now.columns[column]!)),
  };
}

/**
 * The empty cells of finished lines. For drawing automatic crosses, which are never stored,
 * so they vanish by themselves when a line is no longer finished.
 */
export function ruledOutCells(puzzle: NonogramPuzzle, marks: readonly FillMark[]): Set<number> {
  const { size } = puzzle;
  const { rows, columns } = findFinished(puzzle, marks);
  const cells = marks.flatMap((mark, cell) =>
    mark === 'empty' && (rows[Math.floor(cell / size)] || columns[cell % size]) ? [cell] : [],
  );
  return new Set(cells);
}

/**
 * Which numbers of each clue the player is done with. Automatic crosses have to be among
 * the marks to count.
 */
export function findSettled(
  puzzle: NonogramPuzzle,
  marks: readonly FillMark[],
): { rows: boolean[][]; columns: boolean[][] } {
  const { size } = puzzle;
  const finished = findFinished(puzzle, marks);
  const settle = (clue: number[], isFinished: boolean, line: FillMark[]) => {
    if (clue.length === 0) return [isFinished]; // For the 0 that is shown.
    return isFinished ? clue.map(() => true) : settleFromEdges(clue, line);
  };
  return {
    rows: puzzle.rows.map((clue, row) =>
      settle(clue, finished.rows[row]!, marks.slice(row * size, (row + 1) * size)),
    ),
    columns: puzzle.columns.map((clue, column) =>
      settle(clue, finished.columns[column]!, marks.filter((_, cell) => cell % size === column)),
    ),
  };
}

/** Counting from either edge, up to the first empty cell or the first run that doesn't match. */
function settleFromEdges(clue: readonly number[], line: readonly FillMark[]): boolean[] {
  const fromStart = countSettled(clue, line);
  // Without empty cells, the other edge would lead to the same runs again.
  const fromEnd = line.includes('empty') ? countSettled(clue.toReversed(), line.toReversed()) : 0;
  return clue.map((_, index) => index < fromStart || index >= clue.length - fromEnd);
}

function countSettled(clue: readonly number[], line: readonly FillMark[]): number {
  const open = line.indexOf('empty');
  const known = open < 0 ? line : line.slice(0, open);
  const runs = findRuns(known.map((mark) => mark === 'filled'));
  // The last run could still become longer.
  if (open >= 0 && known.at(-1) === 'filled') runs.pop();
  const wrong = runs.findIndex((run, index) => run !== clue[index]);
  return wrong < 0 ? runs.length : wrong;
}
