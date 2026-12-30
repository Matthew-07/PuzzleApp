import type { Mistake } from '../types';
import { findClues, findRuns } from './lines';
import type { Mark, NonogramMove, NonogramPuzzle, NonogramState } from './types';

export function initialState({ size }: NonogramPuzzle): NonogramState {
  return { marks: new Array(size * size).fill('empty') };
}

/** Returns the same object if the move changes nothing, so undo can skip it. */
export function applyMove(
  _puzzle: NonogramPuzzle,
  state: NonogramState,
  move: NonogramMove,
): NonogramState {
  if (move.cells.every((cell) => state.marks[cell] === move.mark)) return state;
  const marks = [...state.marks];
  for (const cell of move.cells) marks[cell] = move.mark;
  return { marks };
}

/** Crosses are the player's notes and don't matter here. */
export function isComplete({ solution }: NonogramPuzzle, { marks }: NonogramState): boolean {
  const filled = marks.filter((mark) => mark === 'filled').length;
  return filled === solution.length && solution.every((cell) => marks[cell] === 'filled');
}

/** Filled cells that aren't in the solution, and crosses on cells that are. */
export function findMistakes(puzzle: NonogramPuzzle, state: NonogramState): Mistake[] {
  const solution = new Set(puzzle.solution);
  return state.marks.flatMap((mark, cell) =>
    mark === (solution.has(cell) ? 'cross' : 'filled') ? [{ cell }] : [],
  );
}

/** Which rows and columns have exactly the runs of their clue. They could still be wrong. */
function findFinished({ size, rows, columns }: NonogramPuzzle, marks: readonly Mark[]) {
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
export function ruledOutCells(puzzle: NonogramPuzzle, marks: readonly Mark[]): Set<number> {
  const { size } = puzzle;
  const { rows, columns } = findFinished(puzzle, marks);
  const cells = marks.flatMap((mark, cell) =>
    mark === 'empty' && (rows[Math.floor(cell / size)] || columns[cell % size]) ? [cell] : [],
  );
  return new Set(cells);
}

/**
 * Adds cells to a stroke, one by one, and leaves out those that it can't change: any that
 * differ from what it started on, and automatic crosses. Those can also come up on the way,
 * when the stroke finishes a line.
 */
export function extendStroke(
  puzzle: NonogramPuzzle,
  state: NonogramState,
  { cells, mark }: NonogramMove,
  passed: readonly number[],
  from: Mark,
  autoCross: boolean,
): NonogramMove {
  const painted = [...cells];
  for (const cell of passed) {
    if (state.marks[cell] !== from || painted.includes(cell)) continue;
    const { marks } = applyMove(puzzle, state, { cells: painted, mark });
    if (autoCross && from === 'empty' && ruledOutCells(puzzle, marks).has(cell)) continue;
    painted.push(cell);
  }
  return { cells: painted, mark };
}

/**
 * Which numbers of each clue the player is done with. Automatic crosses have to be among
 * the marks to count.
 */
export function findSettled(
  puzzle: NonogramPuzzle,
  marks: readonly Mark[],
): { rows: boolean[][]; columns: boolean[][] } {
  const { size } = puzzle;
  const finished = findFinished(puzzle, marks);
  const settle = (clue: number[], isFinished: boolean, line: Mark[]) => {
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
function settleFromEdges(clue: readonly number[], line: readonly Mark[]): boolean[] {
  const fromStart = countSettled(clue, line);
  // Without empty cells, the other edge would lead to the same runs again.
  const fromEnd = line.includes('empty') ? countSettled(clue.toReversed(), line.toReversed()) : 0;
  return clue.map((_, index) => index < fromStart || index >= clue.length - fromEnd);
}

function countSettled(clue: readonly number[], line: readonly Mark[]): number {
  const open = line.indexOf('empty');
  const known = open < 0 ? line : line.slice(0, open);
  const runs = findRuns(known.map((mark) => mark === 'filled'));
  // The last run could still become longer.
  if (open >= 0 && known.at(-1) === 'filled') runs.pop();
  const wrong = runs.findIndex((run, index) => run !== clue[index]);
  return wrong < 0 ? runs.length : wrong;
}
