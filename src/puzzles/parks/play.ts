import { touchingCells } from './grid';
import type { Mistake } from '../types';
import type { Outline, OutlineMove, ParksMove, ParksPuzzle, ParksState } from './types';

/** How many colours outlines can have before they are used again. */
export const outlineColours = 6;

export function initialState(puzzle: ParksPuzzle): ParksState {
  return { marks: new Array(puzzle.size * puzzle.size).fill('empty'), outlines: [] };
}

/** Returns the same object if the move changes nothing, so undo can skip it. */
export function applyMove(puzzle: ParksPuzzle, state: ParksState, move: ParksMove): ParksState {
  if ('clear' in move) {
    const isEmpty = state.outlines.length === 0 && state.marks.every((mark) => mark === 'empty');
    return isEmpty ? state : initialState(puzzle);
  }
  if ('outline' in move) return applyOutline(state, move);
  if (move.cells.every((cell) => state.marks[cell] === move.mark)) return state;
  const marks = [...state.marks];
  for (const cell of move.cells) marks[cell] = move.mark;
  return { ...state, marks };
}

function applyOutline(state: ParksState, { outline: id, cells }: OutlineMove): ParksState {
  const { outlines } = state;
  const known = outlines.find((each) => each.id === id);
  if (!known && cells.length === 0) return state;
  if (known?.cells.length === cells.length && known.cells.every((cell) => cells.includes(cell))) {
    return state;
  }
  if (cells.length === 0) return { ...state, outlines: outlines.filter((each) => each !== known) };
  if (known) {
    return { ...state, outlines: outlines.map((each) => (each === known ? { ...each, cells } : each)) };
  }
  return { ...state, outlines: [...outlines, { id, cells, colour: pickColour(state) }] };
}

/** The colour that the fewest outlines in view have. */
function pickColour(state: ParksState): number {
  const uses = new Array<number>(outlineColours).fill(0);
  for (const { colour } of visibleOutlines(state)) uses[colour]!++;
  return uses.indexOf(Math.min(...uses));
}

/**
 * The outlines to show, with the cells that can still have the piece. Those that have their
 * piece are done. One without any cells left is shown whole, because something must be wrong.
 */
export function visibleOutlines(
  { marks, outlines }: ParksState,
  ruledOut: ReadonlySet<number> = new Set(),
): (Outline & { left: ReadonlySet<number> })[] {
  return outlines.flatMap((outline) => {
    if (outline.cells.some((cell) => marks[cell] === 'piece')) return [];
    const left = outline.cells.filter((cell) => marks[cell] === 'empty' && !ruledOut.has(cell));
    return [{ ...outline, left: new Set(left.length > 0 ? left : outline.cells) }];
  });
}

/** Crosses are the player's notes and don't matter here. */
export function isComplete(puzzle: ParksPuzzle, state: ParksState): boolean {
  const pieces = state.marks.filter((mark) => mark === 'piece').length;
  return (
    pieces === puzzle.solution.length &&
    puzzle.solution.every((cell) => state.marks[cell] === 'piece')
  );
}

/**
 * Pieces that aren't in the solution, crosses on cells that are, and outlines that don't have
 * exactly one piece.
 */
export function findMistakes(puzzle: ParksPuzzle, state: ParksState): Mistake[] {
  const solution = new Set(puzzle.solution);
  const marks = state.marks.flatMap((mark, cell) =>
    mark === (solution.has(cell) ? 'cross' : 'piece') ? [{ cell }] : [],
  );
  const outlines = visibleOutlines(state).filter(
    ({ cells }) => cells.filter((cell) => solution.has(cell)).length !== 1,
  );
  return [...marks, ...outlines.map(({ id }) => ({ note: id }))];
}

/**
 * Cells ruled out by the pieces placed so far: those touching a piece, and the rest of
 * any group that has all k. For drawing automatic crosses, which are never stored, so
 * they vanish by themselves when a piece is removed.
 */
export function ruledOutCells(puzzle: ParksPuzzle, state: Pick<ParksState, 'marks'>): number[] {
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

/** Outlines only help the player think, and never change what is known about a cell. */
export const isNote = (move: ParksMove) => 'outline' in move;
