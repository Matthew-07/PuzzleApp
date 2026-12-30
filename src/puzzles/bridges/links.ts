import type { Layout, Link } from './types';

/** Two islands never have more bridges between them. */
export const mostBridges = 2;

export const directions = ['right', 'down', 'left', 'up'] as const;

export type Direction = (typeof directions)[number];

/** The cells from this one to the edge of the board, without the cell itself. */
export function cellsTowards(size: number, from: number, direction: Direction): number[] {
  const row = Math.floor(from / size);
  const column = from % size;
  const { count, step } = {
    right: { count: size - 1 - column, step: 1 },
    down: { count: size - 1 - row, step: size },
    left: { count: column, step: -1 },
    up: { count: row, step: -size },
  }[direction];
  return Array.from({ length: count }, (_, index) => from + step * (index + 1));
}

export const isHorizontal = (size: number, { from, to }: Link): boolean => to - from < size;

/** Links each island to the nearest one to the right and the nearest one below. */
export function findLinks(size: number, islands: readonly number[]): Link[] {
  const all = new Set(islands);
  return islands.flatMap((from) =>
    (['right', 'down'] as const).flatMap((direction) => {
      const to = cellsTowards(size, from, direction).find((cell) => all.has(cell));
      return to === undefined ? [] : [{ from, to }];
    }),
  );
}

/** The number of the link that leaves an island in this direction, if there is one. */
export function findLinkTowards(
  { size, links }: Layout,
  island: number,
  direction: Direction,
): number | null {
  const index = links.findIndex((link) => {
    const start = direction === 'right' || direction === 'down' ? link.from : link.to;
    const isAcross = direction === 'right' || direction === 'left';
    return start === island && isHorizontal(size, link) === isAcross;
  });
  return index < 0 ? null : index;
}

/** Whether two links cross, so that only one of them can have bridges. */
export function areCrossing(size: number, a: Link, b: Link): boolean {
  if (isHorizontal(size, a) === isHorizontal(size, b)) return false;
  const [across, down] = isHorizontal(size, a) ? [a, b] : [b, a];
  const column = down.from % size;
  const row = Math.floor(across.from / size);
  return (
    across.from % size < column &&
    column < across.to % size &&
    Math.floor(down.from / size) < row &&
    row < Math.floor(down.to / size)
  );
}

/** For each link, the numbers of those that cross it. */
export function findCrossings(size: number, links: readonly Link[]): number[][] {
  return links.map((link) =>
    links.flatMap((other, index) => (areCrossing(size, link, other) ? [index] : [])),
  );
}

/** How many bridges end at an island. */
export function countBridges(
  links: readonly Link[],
  bridges: readonly number[],
  island: number,
): number {
  return links.reduce(
    (sum, { from, to }, link) => (from === island || to === island ? sum + bridges[link]! : sum),
    0,
  );
}
