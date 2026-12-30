import type { Mistake } from '../types';
import { findClues } from './lines';
import type { NonogramMove, NonogramPuzzle, NonogramState } from './types';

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
export function findFinished(
  { size, rows, columns }: NonogramPuzzle,
  { marks }: NonogramState,
): { rows: boolean[]; columns: boolean[] } {
  const now = findClues(marks.map((mark) => mark === 'filled'), size);
  const matches = (clue: number[], runs: number[]) => clue.join() === runs.join();
  return {
    rows: rows.map((clue, row) => matches(clue, now.rows[row]!)),
    columns: columns.map((clue, column) => matches(clue, now.columns[column]!)),
  };
}
