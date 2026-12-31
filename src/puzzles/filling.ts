/**
 * For puzzles where the player fills cells and crosses out others: their marks and moves,
 * and what a tap or stroke does to them.
 */
import type { Mistake } from './types';

export type FillMark = 'empty' | 'cross' | 'filled';

export interface FillState {
  marks: FillMark[];
}

/** Gives every listed cell the same mark, so one drag is one move. */
export interface FillMove {
  cells: number[];
  mark: FillMark;
}

interface FillPuzzle {
  size: number;
  /** The filled cells, in ascending order. */
  solution: number[];
}

/** The parts of `PuzzleLogic` that are the same for all of these puzzles. */
export const filling = {
  initialState: ({ size }: FillPuzzle): FillState => ({
    marks: new Array<FillMark>(size * size).fill('empty'),
  }),

  applyMove(_puzzle: FillPuzzle, state: FillState, { cells, mark }: FillMove): FillState {
    return cells.every((cell) => state.marks[cell] === mark)
      ? state
      : { marks: paint(state.marks, cells, mark) };
  },

  /** Crosses are the player's notes and don't matter here. */
  isComplete({ solution }: FillPuzzle, { marks }: FillState): boolean {
    const filled = marks.filter((mark) => mark === 'filled').length;
    return filled === solution.length && solution.every((cell) => marks[cell] === 'filled');
  },

  /** Filled cells that aren't in the solution, and crosses on cells that are. */
  findMistakes(puzzle: FillPuzzle, { marks }: FillState): Mistake[] {
    const solution = new Set(puzzle.solution);
    return marks.flatMap((mark, cell) =>
      mark === (solution.has(cell) ? 'cross' : 'filled') ? [{ cell }] : [],
    );
  },

  isNote: () => false,
};

export const clearAll = ({ size }: FillPuzzle): FillMove => ({
  cells: Array.from({ length: size * size }, (_, cell) => cell),
  mark: 'empty',
});

export function paint(marks: readonly FillMark[], cells: readonly number[], mark: FillMark): FillMark[] {
  const painted = [...marks];
  for (const cell of cells) painted[cell] = mark;
  return painted;
}

/** What the player's touches depend on, besides the marks. */
export interface FillRules {
  /** Empty cells with an automatic cross. The player can't change those. */
  ruledOut(marks: readonly FillMark[]): ReadonlySet<number>;
  /** Whether a stroke that started in one cell may fill another. */
  canReach?(start: number, cell: number): boolean;
  /** Whether the first tap on an empty cell crosses it out instead of filling it. */
  crossesFirst: boolean;
  /** Cells are filled one at a time: a stroke that would fill several crosses them out instead. */
  fillsOne?: boolean;
}

/** The mark that a tap leaves: filled, then a cross, then empty again. Null for no change. */
export function markAfterTap(
  marks: readonly FillMark[],
  cell: number,
  { ruledOut, crossesFirst }: FillRules,
): FillMark | null {
  const [first, second]: FillMark[] = crossesFirst ? ['cross', 'filled'] : ['filled', 'cross'];
  const mark = marks[cell]!;
  if (mark === 'empty') return ruledOut(marks).has(cell) ? null : first!;
  if (mark === second) return 'empty';
  // The player's own cross may be hiding an automatic one, which can't be filled.
  return second === 'filled' && ruledOut(paint(marks, [cell], 'empty')).has(cell)
    ? 'empty'
    : second!;
}

/**
 * Starts a stroke, which does the same as a tap to its first cell and then spreads that mark.
 * On an automatic cross it leaves the cell alone and spreads crosses.
 */
export function startStroke(
  marks: readonly FillMark[],
  start: number,
  rules: FillRules,
): FillMove {
  const mark = markAfterTap(marks, start, rules);
  return mark === null ? { cells: [], mark: 'cross' } : { cells: [start], mark };
}

/**
 * Adds cells to a stroke, one by one. It draws on empty cells only, and never on automatic
 * crosses, also when they come up on the way because of what it has drawn so far. One that
 * empties cells only does so for the kind of mark that it started on.
 */
export function extendStroke(
  marks: readonly FillMark[],
  stroke: FillMove,
  start: number,
  passed: readonly number[],
  { ruledOut, canReach, fillsOne }: FillRules,
): FillMove {
  const { cells } = stroke;
  const mark = fillsOne && stroke.mark === 'filled' ? 'cross' : stroke.mark;
  const longer = [...cells];
  const from = mark === 'empty' ? marks[start] : 'empty';
  for (const cell of passed) {
    if (marks[cell] !== from || longer.includes(cell)) continue;
    if (mark === 'filled' && canReach && !canReach(start, cell)) continue;
    if (mark !== 'empty' && ruledOut(paint(marks, longer, mark)).has(cell)) continue;
    longer.push(cell);
  }
  // Slipping onto a cell that can't be marked is still a tap.
  return longer.length === cells.length ? stroke : { cells: longer, mark };
}
