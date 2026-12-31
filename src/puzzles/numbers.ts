/**
 * For puzzles where every cell gets a digit: the player's digits and notes, and what a touch
 * on the board or on a number key does to them.
 */
import type { Mistake } from './types';

export interface NumberPuzzle {
  /** Cells in a row, and the highest digit. From 4 to 9. */
  size: number;
  /** The digit of each cell. */
  solution: number[];
  /** Digits that are there from the start and can't be changed, if there are any. */
  givens?: (number | null)[];
}

/** Puzzles can add to this. Moves leave the rest as it is. */
export interface NumberState {
  /** The digit in each cell, also those that are given. */
  values: (number | null)[];
  /** In ascending order. Those under a digit are kept, so that erasing it brings them back. */
  notes: number[][];
}

/** Writes a digit, or erases it. */
export interface ValueMove {
  cell: number;
  value: number | null;
}

/** Writes down notes in a cell, instead of any from before. */
export interface NotesMove {
  cell: number;
  notes: number[];
}

/** Empties the board, except for what is given. */
export interface ClearMove {
  clear: true;
}

export type NumberMove = ValueMove | NotesMove | ClearMove;

/** For each cell, those that can't have the same digit. */
export type Peers = readonly (readonly number[])[];

const isGiven = ({ givens }: NumberPuzzle, cell: number) => (givens?.[cell] ?? null) !== null;

/** A copy of a list with one item changed. */
const replaceAt = <T>(items: readonly T[], index: number, item: T): T[] =>
  items.map((each, at) => (at === index ? item : each));

function initialState({ size, givens }: NumberPuzzle): NumberState {
  return {
    values: givens ? [...givens] : new Array<null>(size * size).fill(null),
    notes: Array.from({ length: size * size }, () => []),
  };
}

function applyMove<State extends NumberState>(puzzle: NumberPuzzle, state: State, move: NumberMove): State {
  const { values, notes } = state;
  if ('clear' in move) {
    const isEmpty =
      values.every((value, cell) => value === null || isGiven(puzzle, cell)) &&
      notes.every(({ length }) => length === 0);
    return isEmpty ? state : { ...state, ...initialState(puzzle) };
  }
  const { cell } = move;
  if (isGiven(puzzle, cell)) return state;
  if ('value' in move) {
    if (values[cell] === move.value) return state;
    return { ...state, values: replaceAt(values, cell, move.value) };
  }
  if (move.notes.join() === notes[cell]!.join()) return state;
  return { ...state, notes: replaceAt(notes, cell, move.notes) };
}

/** The parts of `PuzzleLogic` that are the same for all of these puzzles. */
export const numbers = {
  initialState,
  applyMove,

  isComplete: ({ solution }: NumberPuzzle, { values }: NumberState): boolean =>
    solution.every((digit, cell) => values[cell] === digit),

  /** Digits only. Notes can be about one of several cells, so none of them is plainly wrong. */
  findMistakes: ({ solution }: NumberPuzzle, { values }: NumberState): Mistake[] =>
    values.flatMap((value, cell) => (value !== null && value !== solution[cell] ? [{ cell }] : [])),

  isNote: (move: NumberMove): boolean => 'notes' in move,
};

/** For `findConflicts`: every cell that has the same digit as one of its peers. */
export function findEqualDigits({ values }: NumberState, peers: Peers): Mistake[] {
  return values.flatMap((value, cell) =>
    value !== null && peers[cell]!.some((peer) => values[peer] === value) ? [{ cell }] : [],
  );
}

/** For `describeState`: what to say about a full board that isn't solved, or null. */
export function describeFull(puzzle: NumberPuzzle, state: NumberState): string | null {
  const isWrong = !state.values.includes(null) && !numbers.isComplete(puzzle, state);
  return isWrong ? 'Every cell is filled, but something is wrong.' : null;
}

/** The digits that are on the board as often as they can be, right or wrong. */
export function findFinishedDigits({ size }: NumberPuzzle, { values }: NumberState): Set<number> {
  const digits = Array.from({ length: size }, (_, index) => index + 1);
  return new Set(
    digits.filter((digit) => values.filter((value) => value === digit).length >= size),
  );
}

/** What the next touch is about: a cell that waits for a digit, or a digit that waits for cells. */
export type Entry = { cell: number } | NumberKey;

export interface NumberKey {
  digit: number;
  isNote: boolean;
}

export interface EntryContext {
  puzzle: NumberPuzzle;
  state: NumberState;
  peers: Peers;
  /** Whether notes that a digit rules out are left out. The player can't write those then. */
  autoCross: boolean;
}

export interface EntryResult {
  entry: Entry | null;
  move: NumberMove | null;
}

/** Whether a digit is in sight of a cell, so that a note of it there says nothing. */
const isRuledOut = ({ state, peers, autoCross }: Omit<EntryContext, 'puzzle'>, cell: number, digit: number) =>
  autoCross && peers[cell]!.some((peer) => state.values[peer] === digit);

/**
 * The notes to draw in each cell. Those that a digit rules out stay in the state, so they come
 * back by themselves if that digit goes.
 */
export function findShownNotes(context: Omit<EntryContext, 'puzzle'>): number[][] {
  const { values, notes } = context.state;
  return notes.map((digits, cell) =>
    values[cell] === null ? digits.filter((digit) => !isRuledOut(context, cell, digit)) : [],
  );
}

/** Whether a number key would do nothing now. */
export const isKeyIdle = (context: EntryContext, entry: Entry | null, { digit, isNote }: NumberKey) =>
  isNote &&
  entry !== null &&
  'cell' in entry &&
  context.state.values[entry.cell] === null &&
  isRuledOut(context, entry.cell, digit);

/** Writes a digit or note in a cell without a given digit, or takes it away if it is there. */
function write(context: EntryContext, cell: number, { digit, isNote }: NumberKey): NumberMove | null {
  const { values, notes } = context.state;
  if (!isNote) return { cell, value: values[cell] === digit ? null : digit };
  if (isRuledOut(context, cell, digit)) return null;
  const before = notes[cell]!;
  return {
    cell,
    notes: before.includes(digit)
      ? before.filter((each) => each !== digit)
      : [...before, digit].sort((a, b) => a - b),
  };
}

export function tapCell(context: EntryContext, entry: Entry | null, cell: number): EntryResult {
  if (entry === null) return { entry: { cell }, move: null };
  if ('cell' in entry) return { entry: entry.cell === cell ? null : { cell }, move: null };
  const value = context.state.values[cell]!;
  const isOwnSame = value === entry.digit && !entry.isNote && !isGiven(context.puzzle, cell);
  if (value === null || isOwnSame) return { entry, move: write(context, cell, entry) };
  // Writing over another digit is more likely to be a slip.
  return { entry: { cell }, move: null };
}

export function pressKey(context: EntryContext, entry: Entry | null, key: NumberKey): EntryResult {
  if (entry && 'cell' in entry) {
    const { cell } = entry;
    const canWrite =
      context.state.values[cell] === null || (!key.isNote && !isGiven(context.puzzle, cell));
    if (canWrite) return { entry, move: write(context, cell, key) };
  } else if (entry?.digit === key.digit && entry.isNote === key.isNote) {
    return { entry: null, move: null };
  }
  return { entry: key, move: null };
}

/** Erases the digit of the selected cell, or else its notes. Null if there is nothing to erase. */
export function findEraseMove(
  puzzle: NumberPuzzle,
  { values, notes }: NumberState,
  entry: Entry | null,
): NumberMove | null {
  if (!entry || !('cell' in entry) || isGiven(puzzle, entry.cell)) return null;
  const { cell } = entry;
  if (values[cell] !== null) return { cell, value: null };
  return notes[cell]!.length > 0 ? { cell, notes: [] } : null;
}
