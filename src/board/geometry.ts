export interface Cell {
  row: number;
  column: number;
}

/** The cell under a point, given in board units where each cell is 1×1. */
export function cellAt(x: number, y: number, size: number): Cell | null {
  if (x < 0 || y < 0 || x >= size || y >= size) return null;
  return { row: Math.floor(y), column: Math.floor(x) };
}

/**
 * Every cell a straight drag passes through after `from`, up to and including
 * `to`. Pointer events can skip cells during a fast swipe.
 */
export function cellsBetween(from: Cell, to: Cell): Cell[] {
  const rows = to.row - from.row;
  const columns = to.column - from.column;
  const steps = Math.max(Math.abs(rows), Math.abs(columns));
  return Array.from({ length: steps }, (_, i) => ({
    row: from.row + Math.round((rows * (i + 1)) / steps),
    column: from.column + Math.round((columns * (i + 1)) / steps),
  }));
}
