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

/**
 * What to show in each area: its number, or else the sizes that the player wrote down. Once
 * every cell of an area is filled or crossed out, that is the size of its island, unless it
 * is in pieces or the player ruled that size out.
 */
export function shownSizes(
  { size, areas, numbers }: IslandsPuzzle,
  marks: readonly FillMark[],
  sizes: IslandsState['sizes'],
  ruledOut: ReadonlySet<number>,
): (readonly number[])[] {
  const islands: number[][] = numbers.map(() => []);
  const isOpen = numbers.map(() => false);
  marks.forEach((mark, cell) => {
    if (mark === 'filled') islands[areas[cell]!]!.push(cell);
    else if (mark === 'empty' && !ruledOut.has(cell)) isOpen[areas[cell]!] = true;
  });
  return numbers.map((number, area) => {
    if (number !== null) return [number];
    const [island, noted] = [islands[area]!, sizes[area]!];
    const isSettled = !isOpen[area] && island.length > 0 && isConnected(size, island);
    const fits = noted.length === 0 || noted.includes(island.length);
    return isSettled && fits ? [island.length] : noted;
  });
}

/** The areas that share a border with this one. */
export function findNeighbours({ size, areas }: IslandsPuzzle, area: number): Set<number> {
  const across = areas.flatMap((each, cell) =>
    each === area ? edgeNeighbours(size, cell).map((next) => areas[next]!) : [],
  );
  return new Set(across.filter((other) => other !== area));
}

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
