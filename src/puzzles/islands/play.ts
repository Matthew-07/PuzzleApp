import { edgeNeighbours, isConnected } from '../cells';
import type { Mistake } from '../types';
import type { IslandsMove, IslandsPuzzle, IslandsState, Mark } from './types';

export function initialState({ size }: IslandsPuzzle): IslandsState {
  return { marks: new Array(size * size).fill('empty') };
}

/** Returns the same object if the move changes nothing, so undo can skip it. */
export function applyMove(
  _puzzle: IslandsPuzzle,
  state: IslandsState,
  move: IslandsMove,
): IslandsState {
  if (move.cells.every((cell) => state.marks[cell] === move.mark)) return state;
  const marks = [...state.marks];
  for (const cell of move.cells) marks[cell] = move.mark;
  return { marks };
}

/** Crosses are the player's notes and don't matter here. */
export function isComplete({ solution }: IslandsPuzzle, { marks }: IslandsState): boolean {
  const filled = marks.filter((mark) => mark === 'filled').length;
  return filled === solution.length && solution.every((cell) => marks[cell] === 'filled');
}

/** Filled cells that aren't in the solution, and crosses on cells that are. */
export function findMistakes(puzzle: IslandsPuzzle, state: IslandsState): Mistake[] {
  const solution = new Set(puzzle.solution);
  return state.marks.flatMap((mark, cell) =>
    mark === (solution.has(cell) ? 'cross' : 'filled') ? [{ cell }] : [],
  );
}

/** Which areas have one island of the size they show. They could still be wrong. */
export function findFinished(
  { size, areas, numbers }: IslandsPuzzle,
  marks: readonly Mark[],
): boolean[] {
  const islands: number[][] = numbers.map(() => []);
  marks.forEach((mark, cell) => {
    if (mark === 'filled') islands[areas[cell]!]!.push(cell);
  });
  return islands.map(
    (island, area) => island.length === numbers[area] && isConnected(size, island),
  );
}

/**
 * Empty cells next to an island in another area, and those left in finished areas. For drawing
 * automatic crosses, which are never stored, so they vanish by themselves with their reason.
 */
export function ruledOutCells(puzzle: IslandsPuzzle, marks: readonly Mark[]): Set<number> {
  const { size, areas } = puzzle;
  const finished = findFinished(puzzle, marks);
  const isBesideIsland = (cell: number) =>
    edgeNeighbours(size, cell).some(
      (next) => areas[next] !== areas[cell] && marks[next] === 'filled',
    );
  const cells = marks.flatMap((mark, cell) =>
    mark === 'empty' && (finished[areas[cell]!] || isBesideIsland(cell)) ? [cell] : [],
  );
  return new Set(cells);
}

/**
 * Adds cells to a stroke, one by one, and leaves out those that it can't change: any that
 * differ from what it started on, and automatic crosses, also when they come up on the way.
 * One that fills stays in the area it started in, as islands never go across a border.
 */
export function extendStroke(
  puzzle: IslandsPuzzle,
  state: IslandsState,
  { cells, mark }: IslandsMove,
  passed: readonly number[],
  start: number,
  autoCross: boolean,
): IslandsMove {
  const from = state.marks[start]!;
  const painted = [...cells];
  for (const cell of passed) {
    if (state.marks[cell] !== from || painted.includes(cell)) continue;
    if (mark === 'filled' && puzzle.areas[cell] !== puzzle.areas[start]) continue;
    const { marks } = applyMove(puzzle, state, { cells: painted, mark });
    if (autoCross && from === 'empty' && ruledOutCells(puzzle, marks).has(cell)) continue;
    painted.push(cell);
  }
  return { cells: painted, mark };
}
