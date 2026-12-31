import { describe, expect, it } from 'vitest';
import { createNumberGrid, findBoxes } from '../src/puzzles/candidates';
import {
  describeFull,
  findEqualDigits,
  findEraseMove,
  findFinishedDigits,
  findShownNotes,
  isKeyIdle,
  numbers,
  pressKey,
  tapCell,
  type Entry,
  type EntryContext,
  type NumberKey,
  type NumberMove,
  type NumberPuzzle,
  type NumberState,
} from '../src/puzzles/numbers';

const { peers } = createNumberGrid(4, findBoxes(4, 2, 2));
const solution = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];
/** The first cell is given. */
const puzzle: NumberPuzzle = { size: 4, solution, givens: solution.map((digit, cell) => (cell === 0 ? digit : null)) };

const play = (...moves: NumberMove[]) =>
  moves.reduce((state, move) => numbers.applyMove(puzzle, state, move), numbers.initialState(puzzle));
const contextOf = (state: NumberState, autoCross = false): EntryContext => ({ puzzle, state, peers, autoCross });
const digit = (value: number): NumberKey => ({ digit: value, isNote: false });
const note = (value: number): NumberKey => ({ digit: value, isNote: true });

describe('moves', () => {
  it('starts with what is given', () => {
    expect(play().values).toEqual(puzzle.givens);
    const { givens: _, ...without } = puzzle;
    expect(numbers.initialState(without).values).toEqual(new Array(16).fill(null));
  });

  it('writes and erases digits and notes, and keeps notes under a digit', () => {
    const state = play({ cell: 1, notes: [2, 3] }, { cell: 1, value: 2 });
    expect([state.values[1], state.notes[1]]).toEqual([2, [2, 3]]);
    const erased = numbers.applyMove(puzzle, state, { cell: 1, value: null });
    expect([erased.values[1], erased.notes[1]]).toEqual([null, [2, 3]]);
  });

  it('never changes a given digit', () => {
    const state = play();
    expect(numbers.applyMove(puzzle, state, { cell: 0, value: 3 })).toBe(state);
    expect(numbers.applyMove(puzzle, state, { cell: 0, notes: [3] })).toBe(state);
    expect(play({ cell: 1, value: 2 }, { cell: 2, notes: [3] }, { clear: true })).toEqual(state);
  });

  it('returns the same state if nothing changes', () => {
    const state = play({ cell: 1, value: 2 }, { cell: 2, notes: [3, 4] });
    const same = (from: NumberState, move: NumberMove) => expect(numbers.applyMove(puzzle, from, move)).toBe(from);
    same(state, { cell: 1, value: 2 });
    same(state, { cell: 2, notes: [3, 4] });
    same(state, { cell: 3, value: null });
    same(play(), { clear: true });
  });

  it('keeps what a puzzle adds to the state', () => {
    const state = { ...play(), done: [3] };
    expect(numbers.applyMove(puzzle, state, { cell: 1, value: 2 }).done).toEqual([3]);
    expect(numbers.applyMove(puzzle, { ...state, notes: play({ cell: 1, notes: [1] }).notes }, { clear: true }).done).toEqual([3]);
  });

  it('tells notes from digits', () => {
    expect([{ cell: 1, notes: [] }, { cell: 1, value: null }, { clear: true } as const].map(numbers.isNote)).toEqual([true, false, false]);
  });
});

describe('what is wrong', () => {
  const solved = play(...solution.map((value, cell) => ({ cell, value })));

  it('finds wrong digits, but nothing wrong with notes', () => {
    expect(numbers.findMistakes(puzzle, play({ cell: 1, value: 3 }, { cell: 2, notes: [1] }))).toEqual([{ cell: 1 }]);
    expect(numbers.findMistakes(puzzle, solved)).toEqual([]);
  });

  it('knows when it is complete, and says so if it is only full', () => {
    expect(numbers.isComplete(puzzle, solved)).toBe(true);
    expect(describeFull(puzzle, solved)).toBeNull();
    const wrong = numbers.applyMove(puzzle, solved, { cell: 5, value: 1 });
    expect(numbers.isComplete(puzzle, wrong)).toBe(false);
    expect(describeFull(puzzle, wrong)).toContain('something is wrong');
    expect(describeFull(puzzle, play({ cell: 1, value: 3 }))).toBeNull();
  });

  it('finds equal digits in a row, column or box, also with a given one', () => {
    const cellsOf = (state: NumberState) => findEqualDigits(state, peers).flatMap((each) => ('cell' in each ? [each.cell] : []));
    expect(cellsOf(play({ cell: 3, value: 1 }))).toEqual([0, 3]);
    expect(cellsOf(play({ cell: 12, value: 1 }))).toEqual([0, 12]);
    expect(cellsOf(play({ cell: 5, value: 1 }))).toEqual([0, 5]);
    expect(cellsOf(play({ cell: 10, value: 1 }, { cell: 1, notes: [1] }))).toEqual([]);
    expect(cellsOf(solved)).toEqual([]);
  });

  it('knows which digits are all there', () => {
    expect(findFinishedDigits(puzzle, solved)).toEqual(new Set([1, 2, 3, 4]));
    expect(findFinishedDigits(puzzle, play({ cell: 6, value: 1 }, { cell: 9, value: 1 }))).toEqual(new Set());
    expect(findFinishedDigits(puzzle, play({ cell: 6, value: 1 }, { cell: 9, value: 1 }, { cell: 14, value: 1 }))).toEqual(new Set([1]));
  });
});

describe('touches', () => {
  /** With an own 2 beside the given 1. */
  const state = play({ cell: 1, value: 2 }, { cell: 2, notes: [3] });
  const context = contextOf(state);

  it('selects cells and lets them go', () => {
    expect(tapCell(context, null, 5)).toEqual({ entry: { cell: 5 }, move: null });
    expect(tapCell(context, { cell: 5 }, 6)).toEqual({ entry: { cell: 6 }, move: null });
    expect(tapCell(context, { cell: 5 }, 5)).toEqual({ entry: null, move: null });
  });

  it('picks up digits and notes and lets them go', () => {
    expect(pressKey(context, null, digit(3))).toEqual({ entry: digit(3), move: null });
    expect(pressKey(context, digit(3), digit(4))).toEqual({ entry: digit(4), move: null });
    expect(pressKey(context, digit(3), note(3))).toEqual({ entry: note(3), move: null });
    expect(pressKey(context, note(3), note(3))).toEqual({ entry: null, move: null });
  });

  it('writes in the selected cell, which stays selected', () => {
    const press = (cell: number, key: NumberKey) => {
      const { entry, move } = pressKey(context, { cell }, key);
      if (move) expect(entry).toEqual({ cell });
      return move ?? entry;
    };
    expect(press(5, digit(3))).toEqual({ cell: 5, value: 3 });
    expect(press(5, note(3))).toEqual({ cell: 5, notes: [3] });
    expect(press(2, note(1))).toEqual({ cell: 2, notes: [1, 3] });
    expect(press(2, note(3))).toEqual({ cell: 2, notes: [] });
    // An own digit is replaced or erased.
    expect(press(1, digit(4))).toEqual({ cell: 1, value: 4 });
    expect(press(1, digit(2))).toEqual({ cell: 1, value: null });
    // Nothing can be written there, so the key is picked up.
    expect(press(1, note(4))).toEqual(note(4));
    expect(press(0, digit(4))).toEqual(digit(4));
    expect(press(0, note(4))).toEqual(note(4));
  });

  it('writes what is picked up in every cell that is tapped', () => {
    const tap = (entry: Entry, cell: number) => {
      const result = tapCell(context, entry, cell);
      if (result.move) expect(result.entry).toEqual(entry);
      return result.move ?? result.entry;
    };
    expect(tap(digit(3), 5)).toEqual({ cell: 5, value: 3 });
    expect(tap(note(4), 2)).toEqual({ cell: 2, notes: [3, 4] });
    expect(tap(digit(2), 1)).toEqual({ cell: 1, value: null });
    // Filled with something else, or given.
    expect(tap(digit(3), 1)).toEqual({ cell: 1 });
    expect(tap(note(2), 1)).toEqual({ cell: 1 });
    expect(tap(digit(1), 0)).toEqual({ cell: 0 });
  });

  it('erases the digit first, then the notes', () => {
    const under = numbers.applyMove(puzzle, state, { cell: 2, value: 3 });
    expect(findEraseMove(puzzle, under, { cell: 2 })).toEqual({ cell: 2, value: null });
    expect(findEraseMove(puzzle, state, { cell: 2 })).toEqual({ cell: 2, notes: [] });
    for (const entry of [{ cell: 0 }, { cell: 5 }, digit(2), null]) {
      expect(findEraseMove(puzzle, state, entry)).toBeNull();
    }
  });
});

describe('notes that a digit rules out', () => {
  const state = play({ cell: 2, notes: [1, 3] }, { cell: 1, notes: [2, 4] }, { cell: 1, value: 2 });

  it('leaves them out only with automatic crosses, and never those under a digit', () => {
    expect(findShownNotes(contextOf(state)).slice(0, 4)).toEqual([[], [], [1, 3], []]);
    expect(findShownNotes(contextOf(state, true)).slice(0, 4)).toEqual([[], [], [3], []]);
    expect(state.notes[2]).toEqual([1, 3]);
  });

  it('can’t be written then, but a digit always can', () => {
    const [free, helped] = [contextOf(state), contextOf(state, true)];
    expect(pressKey(free, { cell: 3 }, note(1)).move).toEqual({ cell: 3, notes: [1] });
    expect(pressKey(helped, { cell: 3 }, note(1))).toEqual({ entry: { cell: 3 }, move: null });
    expect(tapCell(helped, note(1), 3)).toEqual({ entry: note(1), move: null });
    expect(pressKey(helped, { cell: 3 }, digit(1)).move).toEqual({ cell: 3, value: 1 });
    expect(isKeyIdle(helped, { cell: 3 }, note(1))).toBe(true);
    expect(isKeyIdle(helped, { cell: 3 }, digit(1))).toBe(false);
    expect(isKeyIdle(helped, { cell: 3 }, note(3))).toBe(false);
    expect(isKeyIdle(helped, null, note(1))).toBe(false);
    expect(isKeyIdle(free, { cell: 3 }, note(1))).toBe(false);
  });
});
