import { edgeNeighbours } from '../cells';

/** What the walls of a board mean for each cell. */
export interface Grid {
  size: number;
  isWall: readonly boolean[];
  /** For each open cell, the others that a bulb there lights. Empty for walls. */
  sees: readonly number[][];
  /** For each wall the open cells that share an edge with it, and for each open cell the walls. */
  beside: readonly number[][];
}

export function createGrid(size: number, isWall: readonly boolean[]): Grid {
  return {
    size,
    isWall,
    sees: isWall.map((wall, cell) => (wall ? [] : findSeen(size, isWall, cell))),
    beside: isWall.map((wall, cell) =>
      edgeNeighbours(size, cell).filter((next) => isWall[next] !== wall),
    ),
  };
}

export function gridOf({ size, walls }: { size: number; walls: readonly { cell: number }[] }): Grid {
  const isWall = new Array<boolean>(size * size).fill(false);
  for (const { cell } of walls) isWall[cell] = true;
  return createGrid(size, isWall);
}

/** Every open cell in the four directions, up to a wall or the edge. */
function findSeen(size: number, isWall: readonly boolean[], cell: number): number[] {
  const row = Math.floor(cell / size);
  const column = cell % size;
  const directions = [
    { step: 1, cells: size - 1 - column },
    { step: -1, cells: column },
    { step: size, cells: size - 1 - row },
    { step: -size, cells: row },
  ];
  return directions.flatMap(({ step, cells }) => {
    const line = Array.from({ length: cells }, (_, index) => cell + step * (index + 1));
    const wall = line.findIndex((each) => isWall[each]);
    return wall < 0 ? line : line.slice(0, wall);
  });
}
