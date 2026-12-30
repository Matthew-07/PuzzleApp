/** Helpers for square grids, whose cells are numbered row by row. */

/** The up to four cells sharing an edge with this one. */
export function edgeNeighbours(size: number, cell: number): number[] {
  const column = cell % size;
  const result: number[] = [];
  if (cell >= size) result.push(cell - size);
  if (column > 0) result.push(cell - 1);
  if (column < size - 1) result.push(cell + 1);
  if (cell < size * (size - 1)) result.push(cell + size);
  return result;
}

/** Whether the cells are all in one piece, going from edge to edge. True if there are none. */
export function isConnected(size: number, cells: readonly number[]): boolean {
  const rest = new Set(cells);
  const reached = new Set(cells.slice(0, 1));
  for (const cell of reached) {
    for (const next of edgeNeighbours(size, cell)) if (rest.has(next)) reached.add(next);
  }
  return reached.size === rest.size;
}
