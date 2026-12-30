import { edgeNeighbours } from '../cells';

/** Some cells of one area, as bits: the first cell of the area is the lowest. */
type Cells = number;

/** Areas can't be larger, as there would be too many islands to go through. */
export const largestArea = 12;

/** What is needed again and again to solve a board, whatever its numbers are. */
export interface Layout {
  /** The cells of each area, in ascending order. */
  cellsOf: number[][];
  /** Which areas share a border with each area. */
  besides: number[][];
  /** For each cell, the cells next to it that are in other areas. */
  across: number[][];
  /** Every connected group of cells in each area. */
  islands: Cells[][];
}

/** Islands by the shape of the area, as the same shapes come back all the time. */
export type IslandCache = Map<string, Cells[]>;

export function createLayout(
  size: number,
  areas: readonly number[],
  cache: IslandCache = new Map(),
): Layout {
  const cellsOf: number[][] = Array.from({ length: Math.max(...areas) + 1 }, () => []);
  const placeOf = areas.map((area, cell) => cellsOf[area]!.push(cell) - 1);
  const across = areas.map((area, cell) =>
    edgeNeighbours(size, cell).filter((next) => areas[next] !== area),
  );
  const besides = cellsOf.map((cells) => [
    ...new Set(cells.flatMap((cell) => across[cell]!.map((next) => areas[next]!))),
  ]);
  const islands = cellsOf.map((cells, area) => {
    const links = cells.map((cell) =>
      edgeNeighbours(size, cell)
        .filter((next) => areas[next] === area)
        .reduce((bits, next) => bits | (1 << placeOf[next]!), 0),
    );
    const key = links.join();
    const known = cache.get(key) ?? findIslands(links);
    cache.set(key, known);
    return known;
  });
  return { cellsOf, besides, across, islands };
}

/** Every connected group of cells, given which cells each one is next to. */
function findIslands(links: readonly Cells[]): Cells[] {
  const found: Cells[] = [];
  for (let island = 1; island < 1 << links.length; island++) {
    let reached = island & -island;
    let next = reached;
    while (next) {
      const place = 31 - Math.clz32(next);
      next &= ~(1 << place);
      const more = links[place]! & island & ~reached;
      reached |= more;
      next |= more;
    }
    if (reached === island) found.push(island);
  }
  return found;
}

export function countCells(cells: Cells): number {
  let count = 0;
  for (let rest = cells; rest; rest &= rest - 1) count++;
  return count;
}

/** True for a cell of an island, false for one outside, and null if it isn't known. */
export type Known = boolean | null;

/**
 * Solves as much as possible by looking at one area at a time: which islands still fit the
 * cells known so far, and the sizes that areas beside it already have, and what do they all
 * have in common? Whatever this finds holds in every solution, so if no cell is left open
 * there is only one, and it takes no guessing. Returns null if the numbers contradict.
 */
export function solveByAreas(
  { cellsOf, besides, across, islands }: Layout,
  numbers: readonly (number | null)[],
): Known[] | null {
  const known: Known[] = across.map(() => null);
  const possible = islands.map((all, area) =>
    numbers[area] === null ? all : all.filter((island) => countCells(island) === numbers[area]),
  );
  /** The size of each area's island, once it is certain. */
  const settled = possible.map(commonSize);

  const waiting = new Set(cellsOf.keys());
  for (const area of waiting) {
    waiting.delete(area);
    const cells = cellsOf[area]!;
    let inside = 0;
    let outside = 0;
    cells.forEach((cell, place) => {
      if (known[cell] === true) inside |= 1 << place;
      if (known[cell] === false) outside |= 1 << place;
    });
    const taken = new Set(besides[area]!.map((other) => settled[other]));
    const left = possible[area]!.filter(
      (island) =>
        (island & inside) === inside && !(island & outside) && !taken.has(countCells(island)),
    );
    if (left.length === 0) return null;
    possible[area] = left;

    let always = -1;
    let ever = 0;
    for (const island of left) {
      always &= island;
      ever |= island;
    }
    let affectsOthers = false;
    cells.forEach((cell, place) => {
      if (known[cell] !== null) return;
      if ((always >> place) & 1) {
        known[cell] = true;
        for (const next of across[cell]!) known[next] = false;
        affectsOthers ||= across[cell]!.length > 0;
      } else if (!((ever >> place) & 1)) {
        known[cell] = false;
      }
    });
    if (settled[area] === null) {
      settled[area] = commonSize(left);
      affectsOthers ||= settled[area] !== null;
    }
    if (affectsOthers) for (const other of besides[area]!) waiting.add(other);
  }
  return known;
}

/** The size of the islands if they all have the same one, and otherwise null. */
function commonSize(islands: readonly Cells[]): number | null {
  if (islands.length === 0) return null;
  const size = countCells(islands[0]!);
  return islands.every((island) => countCells(island) === size) ? size : null;
}
