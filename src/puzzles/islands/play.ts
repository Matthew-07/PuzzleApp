import { edgeNeighbours, isConnected } from '../cells';
import type { FillMark } from '../filling';
import type { IslandsPuzzle } from './types';

/** Which areas have one island of the size they show. They could still be wrong. */
export function findFinished(
  { size, areas, numbers }: IslandsPuzzle,
  marks: readonly FillMark[],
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
export function ruledOutCells(puzzle: IslandsPuzzle, marks: readonly FillMark[]): Set<number> {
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
