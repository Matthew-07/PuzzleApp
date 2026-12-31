import { kinds, type KindName } from './kinds';

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Kept free in the first cell of every area, for its number. */
const label = { width: 0.44, height: 0.5 };
/** The shape of the grass at the outer corners of an island, see `land.tsx`. */
const corner = 0.37;

/** The room that something takes. */
export function boxOf({ kind, x, y }: { kind: KindName; x: number; y: number }): Box {
  const { left, top, right, bottom } = kinds[kind].box;
  return { left: x + left, top: y + top, right: x + right, bottom: y + bottom };
}

/** Whether two boxes have less than this space between them. */
export const overlaps = (a: Box, b: Box, space: number): boolean =>
  a.left - space < b.right &&
  b.left < a.right + space &&
  a.top - space < b.bottom &&
  b.top < a.bottom + space;

export interface Ground {
  /** Whether something is on the grass, far enough from the shore, and clear of the number. */
  holds(thing: { kind: KindName; x: number; y: number }): boolean;
}

/** What an island of these cells has room for. The number of its area is in `labelled`. */
export function createGround(size: number, labelled: number, cells: ReadonlySet<number>): Ground {
  const isInside = (row: number, column: number) =>
    row >= 0 && row < size && column >= 0 && column < size && cells.has(row * size + column);
  const [labelX, labelY] = [labelled % size, Math.floor(labelled / size)];
  const reserved = { left: labelX, top: labelY, right: labelX + label.width, bottom: labelY + label.height };

  /** How far a point is from the nearest cell outside, or 0 if it is outside itself. */
  function inland(x: number, y: number): number {
    const [row, column] = [Math.floor(y), Math.floor(x)];
    if (!isInside(row, column)) return 0;
    let nearest = 1;
    for (let r = row - 1; r <= row + 1; r++) {
      for (let c = column - 1; c <= column + 1; c++) {
        if (isInside(r, c)) continue;
        // Not in a straight line, because inner corners of the shore are square.
        nearest = Math.min(nearest, Math.max(c - x, x - c - 1, r - y, y - r - 1));
      }
    }
    // Outer corners are round.
    const across = x - column < 0.5 ? column - 1 : column + 1;
    const along = y - row < 0.5 ? row - 1 : row + 1;
    if (isInside(row, across) || isInside(along, column)) return nearest;
    const dx = corner - Math.min(x - column, column + 1 - x);
    const dy = corner - Math.min(y - row, row + 1 - y);
    return dx > 0 && dy > 0 ? Math.min(nearest, corner - Math.hypot(dx, dy)) : nearest;
  }

  return {
    holds(item) {
      const kind = kinds[item.kind];
      const { left, top, right, bottom } = boxOf(item);
      if (overlaps({ left, top, right, bottom }, reserved, 0)) return false;
      const across = [0, 1, 2, 3].map((part) => left + ((right - left) * part) / 3);
      const reaches = (y: number, distance: number) => across.every((x) => inland(x, y) >= distance);
      return (
        reaches(bottom, kind.inland) &&
        reaches(bottom - kind.depth / 2, kind.inland) &&
        reaches(bottom - kind.depth, kind.inland) &&
        // What is tall may come closer to the shore, but not stick out over the beach.
        reaches((top + bottom - kind.depth) / 2, 0.17) &&
        reaches(top + 0.03, 0.17)
      );
    },
  };
}
