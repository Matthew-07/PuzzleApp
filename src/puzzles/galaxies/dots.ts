import { cellsOfEdge, countEdges, placeOfEdge } from '../edges';
import type { Dot } from './types';

/** The one, two or four cells that a dot is on. They always belong to its galaxy. */
export function cellsAtDot(size: number, { x, y }: Dot): number[] {
  const across = x % 2 === 1 ? [(x - 1) / 2] : [x / 2 - 1, x / 2];
  const down = y % 2 === 1 ? [(y - 1) / 2] : [y / 2 - 1, y / 2];
  return down.flatMap((row) => across.map((column) => row * size + column));
}

/** The cell that takes this one's place when the board is turned upside down around a dot. */
export function oppositeCell(size: number, { x, y }: Dot, cell: number): number | null {
  const column = x - 1 - (cell % size);
  const row = y - 1 - Math.floor(cell / size);
  const isOnBoard = column >= 0 && column < size && row >= 0 && row < size;
  return isOnBoard ? row * size + column : null;
}

/** The same for an edge. */
export function oppositeEdge(size: number, dot: Dot, edge: number): number | null {
  const { x, y, isAcross } = placeOfEdge(size, edge);
  const column = dot.x - x - (isAcross ? 1 : 0);
  const row = dot.y - y - (isAcross ? 0 : 1);
  const isOnBoard =
    column >= 0 && row >= 0 && column <= size - (isAcross ? 1 : 0) && row <= size - (isAcross ? 0 : 1);
  if (!isOnBoard) return null;
  return isAcross ? row * size + column : size * (size + 1) + row * (size + 1) + column;
}

/** The edges that can have a border: not on the outside of the board, nor through a dot. */
export function findOpenEdges(size: number, dots: readonly Dot[]): Set<number> {
  const inDots = dots.map((dot) => cellsAtDot(size, dot));
  const edges = Array.from({ length: countEdges(size) }, (_, edge) => edge);
  return new Set(
    edges.filter((edge) => {
      const [a, b] = cellsOfEdge(size, edge);
      if (a === null || b === null) return false;
      return !inDots.some((cells) => cells.includes(a) && cells.includes(b));
    }),
  );
}
