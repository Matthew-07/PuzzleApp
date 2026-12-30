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

/**
 * How far below its middle the baseline of a number is, as a part of the text size. Don't
 * use `dominant-baseline` on boards: Safari rounds it to whole units, which are cells here.
 */
export const toBaseline = 0.36;

/** The part of a board in view: how many times larger it is, and its top left corner in cells. */
export interface View {
  scale: number;
  x: number;
  y: number;
}

export const wholeBoard: View = { scale: 1, x: 0, y: 0 };
const maxScale = 3;

/** The middle of two fingers and how far apart they are, in cells as large as on a whole board. */
export interface Grip {
  x: number;
  y: number;
  distance: number;
}

/** Keeps the place between the fingers between them, without going past the edges. */
export function pinch(view: View, from: Grip, to: Grip, size: number): View {
  const clamp = (value: number, low: number, high: number) =>
    Math.max(low, Math.min(high, value));
  const scale = clamp((view.scale * to.distance) / from.distance, 1, maxScale);
  const furthest = size - size / scale;
  return {
    scale,
    x: clamp(view.x + from.x / view.scale - to.x / scale, 0, furthest),
    y: clamp(view.y + from.y / view.scale - to.y / scale, 0, furthest),
  };
}
