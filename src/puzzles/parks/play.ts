import { touchingCells } from './grid';
import type { ParksMove, ParksPuzzle, ParksState } from './types';

export function initialState(puzzle: ParksPuzzle): ParksState {
  return { marks: new Array(puzzle.size * puzzle.size).fill('empty') };
}

/** Returns the same object if the move changes nothing, so undo can skip it. */
export function applyMove(_puzzle: ParksPuzzle, state: ParksState, move: ParksMove): ParksState {
  if (move.cells.every((cell) => state.marks[cell] === move.mark)) return state;
  const marks = [...state.marks];
  for (const cell of move.cells) marks[cell] = move.mark;
  return { marks };
}

/** Crosses are the player's notes and don't matter here. */
export function isComplete(puzzle: ParksPuzzle, state: ParksState): boolean {
  const pieces = state.marks.filter((mark) => mark === 'piece').length;
  return (
    pieces === puzzle.solution.length &&
    puzzle.solution.every((cell) => state.marks[cell] === 'piece')
  );
}

/** Pieces that aren't in the solution, and crosses on cells that are. */
export function findMistakes(puzzle: ParksPuzzle, state: ParksState): number[] {
  const solution = new Set(puzzle.solution);
  return state.marks.flatMap((mark, cell) =>
    mark === (solution.has(cell) ? 'cross' : 'piece') ? [cell] : [],
  );
}

/**
 * Cells ruled out by the pieces placed so far: those touching a piece, and the rest of
 * any group that has all k. For drawing automatic crosses, which are never stored, so
 * they vanish by themselves when a piece is removed.
 */
export function ruledOutCells(puzzle: ParksPuzzle, state: ParksState): number[] {
  const { size, k, regions } = puzzle;
  const rows: number[] = new Array(size).fill(0);
  const columns: number[] = new Array(size).fill(0);
  const inRegion: number[] = new Array(size).fill(0);
  const touched = new Set<number>();
  state.marks.forEach((mark, cell) => {
    if (mark !== 'piece') return;
    rows[Math.floor(cell / size)]!++;
    columns[cell % size]!++;
    inRegion[regions[cell]!]!++;
    for (const next of touchingCells(size)[cell]!) touched.add(next);
  });
  return state.marks.flatMap((mark, cell) => {
    const ruledOut =
      touched.has(cell) ||
      rows[Math.floor(cell / size)]! >= k ||
      columns[cell % size]! >= k ||
      inRegion[regions[cell]!]! >= k;
    return ruledOut && mark !== 'piece' ? [cell] : [];
  });
}
