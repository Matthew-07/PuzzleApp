import { createNumberGrid } from '../candidates';
import { findEqualDigits, numbers, type NumberState } from '../numbers';
import type { Mistake } from '../types';
import { findSightlines } from './clues';
import type { ClueMove, SkyscrapersMove, SkyscrapersPuzzle, SkyscrapersState } from './types';

export const initialState = (puzzle: SkyscrapersPuzzle): SkyscrapersState => ({
  ...numbers.initialState(puzzle),
  done: [],
});

/** Returns the same object if the move changes nothing, so undo can skip it. */
export function applyMove(
  puzzle: SkyscrapersPuzzle,
  state: SkyscrapersState,
  move: SkyscrapersMove,
): SkyscrapersState {
  if ('clue' in move) return markClue(state, move);
  const next = numbers.applyMove(puzzle, state, move);
  return 'clear' in move && state.done.length > 0 ? { ...next, done: [] } : next;
}

function markClue(state: SkyscrapersState, { clue, done }: ClueMove): SkyscrapersState {
  if (state.done.includes(clue) === done) return state;
  const others = state.done.filter((each) => each !== clue);
  return { ...state, done: done ? [...others, clue].sort((a, b) => a - b) : others };
}

/**
 * For each clue, whether it is right or wrong, or null as long as that isn't plain to see. It is
 * once the cells up to the tallest building are filled, because nothing behind that can be seen,
 * or once there are too many in sight already.
 */
export function judgeClues(
  { size, clues }: Pick<SkyscrapersPuzzle, 'size' | 'clues'>,
  { values }: Pick<NumberState, 'values'>,
): ('right' | 'wrong' | null)[] {
  return findSightlines(size).map((cells, index) => {
    const clue = clues[index]!;
    if (clue === null) return null;
    let seen = 0;
    let highest = 0;
    const passed = new Set<number>();
    for (const cell of cells) {
      const height = values[cell]!;
      // Two equal buildings are wrong whatever the clue, and pointed out themselves.
      if (height === null || passed.has(height)) return null;
      passed.add(height);
      if (height > highest) {
        highest = height;
        seen++;
      }
      if (seen > clue) return 'wrong';
      if (highest === size) return seen === clue ? 'right' : 'wrong';
    }
    return null;
  });
}

/** For a clue that is plainly wrong only the clue itself, as its cells are easy to find from there. */
export const findConflicts = (puzzle: SkyscrapersPuzzle, state: SkyscrapersState): Mistake[] => [
  ...findEqualDigits(state, createNumberGrid(puzzle.size).peers),
  ...judgeClues(puzzle, state).flatMap((verdict, clue) => (verdict === 'wrong' ? [{ clue }] : [])),
];

/** The clues to fade: those marked as used, and those that are plainly right. */
export const findUsedClues = (puzzle: SkyscrapersPuzzle, state: SkyscrapersState): Set<number> =>
  new Set([
    ...state.done,
    ...judgeClues(puzzle, state).flatMap((verdict, clue) => (verdict === 'right' ? [clue] : [])),
  ]);
