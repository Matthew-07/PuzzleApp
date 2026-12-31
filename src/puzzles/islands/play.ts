import { edgeNeighbours, isConnected } from '../cells';
import { filling, type FillMark } from '../filling';
import type { Mistake } from '../types';
import type { IslandsMove, IslandsPuzzle, IslandsState } from './types';

export const initialState = (puzzle: IslandsPuzzle): IslandsState => ({
  ...filling.initialState(puzzle),
  sizes: puzzle.numbers.map(() => []),
});

/** Returns the same object if the move changes nothing, so undo can skip it. */
export function applyMove(
  puzzle: IslandsPuzzle,
  state: IslandsState,
  move: IslandsMove,
): IslandsState {
  if ('clear' in move) {
    const isEmpty =
      state.marks.every((mark) => mark === 'empty') && state.sizes.every(({ length }) => !length);
    return isEmpty ? state : initialState(puzzle);
  }
  if ('area' in move) {
    if (state.sizes[move.area]!.join() === move.sizes.join()) return state;
    return { ...state, sizes: state.sizes.with(move.area, move.sizes) };
  }
  const { marks } = filling.applyMove(puzzle, state, move);
  return marks === state.marks ? state : { ...state, marks };
}

/** Wrong marks, and areas whose sizes leave out the right one. */
export function findMistakes(puzzle: IslandsPuzzle, state: IslandsState): Mistake[] {
  const areas = state.sizes.flatMap((sizes, area) => {
    const size = puzzle.solution.filter((cell) => puzzle.areas[cell] === area).length;
    return sizes.length > 0 && !sizes.includes(size) ? [{ note: area }] : [];
  });
  return [...filling.findMistakes(puzzle, state), ...areas];
}

/** Sizes are the player's notes, and change nothing on the board by themselves. */
export const isNote = (move: IslandsMove) => 'area' in move;

/** The size of each area's island, as given or as the only one that the player wrote down. */
export const knownSizes = (
  { numbers }: IslandsPuzzle,
  { sizes }: Pick<IslandsState, 'sizes'>,
): (number | null)[] =>
  numbers.map((number, area) => number ?? (sizes[area]!.length === 1 ? sizes[area]![0]! : null));

/** Which areas have one island of the size they show. They could still be wrong. */
export function findFinished(
  { size, areas }: IslandsPuzzle,
  marks: readonly FillMark[],
  known: readonly (number | null)[],
): boolean[] {
  const islands: number[][] = known.map(() => []);
  marks.forEach((mark, cell) => {
    if (mark === 'filled') islands[areas[cell]!]!.push(cell);
  });
  return islands.map(
    (island, area) => island.length === known[area] && isConnected(size, island),
  );
}

/**
 * Empty cells that can't be part of an island: next to one in another area, left over in a
 * finished area, or cut off by crosses from what is filled in their own. For drawing automatic
 * crosses, which are never stored, so they vanish by themselves with their reason.
 */
export function ruledOutCells(
  puzzle: IslandsPuzzle,
  marks: readonly FillMark[],
  known: readonly (number | null)[],
): Set<number> {
  const { size, areas } = puzzle;
  const finished = findFinished(puzzle, marks, known);
  const isBesideIsland = (cell: number) =>
    edgeNeighbours(size, cell).some(
      (next) => areas[next] !== areas[cell] && marks[next] === 'filled',
    );
  const ruledOut = new Set(
    marks.flatMap((mark, cell) =>
      mark === 'empty' && (finished[areas[cell]!] || isBesideIsland(cell)) ? [cell] : [],
    ),
  );

  // Every cell that what is filled could still grow to.
  const filled = marks.flatMap((mark, cell) => (mark === 'filled' ? [cell] : []));
  const started = new Set(filled.map((cell) => areas[cell]!));
  const reached = new Set(filled);
  for (const cell of reached) {
    for (const next of edgeNeighbours(size, cell)) {
      const isOpen = marks[next] !== 'cross' && !ruledOut.has(next);
      if (areas[next] === areas[cell] && isOpen) reached.add(next);
    }
  }
  marks.forEach((mark, cell) => {
    if (mark === 'empty' && started.has(areas[cell]!) && !reached.has(cell)) ruledOut.add(cell);
  });
  return ruledOut;
}
