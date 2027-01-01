import { edgeNeighbours } from '../cells';

/** Some cells of one area, as bits: the first cell of the area is the lowest. */
export type Cells = number;

/** Areas can't be larger, as there would be too many islands to go through. */
export const largestArea = 12;

/** What is needed again and again to solve a board, whatever its numbers are. */
export interface Layout {
  /** The area of each cell. */
  areaOf: readonly number[];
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
  return { areaOf: areas, cellsOf, besides, across, islands };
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

/** Everything worked out so far. */
interface Position {
  known: Known[];
  /** The islands that each area can still have. */
  possible: Cells[][];
  /** The size of each area's island, once it is certain. */
  settled: (number | null)[];
}

/**
 * Solves as much as possible by looking at one area at a time: which islands still fit the
 * cells known so far, and the sizes that areas beside it already have, and what do they all
 * have in common? Whatever this finds holds in every solution, so if no cell is left open
 * there is only one, and it takes no guessing. Returns null if the numbers contradict.
 */
export function solveByAreas(layout: Layout, numbers: readonly (number | null)[]): Known[] | null {
  const position = begin(layout, numbers);
  return follow(layout, position, layout.cellsOf.keys()) ? position.known : null;
}

/**
 * Goes further than `solveByAreas` by comparing two areas side by side, whenever single ones
 * don't lead on. If something in one area would leave the other without an island that fits,
 * it can't be. Also says how many times that was needed.
 */
export function solveByComparing(
  layout: Layout,
  numbers: readonly (number | null)[],
): { known: Known[]; comparisons: number } | null {
  const position = begin(layout, numbers);
  if (!follow(layout, position, layout.cellsOf.keys())) return null;
  const { known } = position;
  let comparisons = 0;
  let before: number;
  do {
    before = comparisons;
    for (const find of [shareSizes, compareCells, compareSizes]) {
      if (!known.includes(null)) break;
      const found = find(layout, position);
      if (found === null) return null;
      comparisons += found;
    }
  } while (comparisons > before && known.includes(null));
  return { known, comparisons };
}

function begin({ across, islands }: Layout, numbers: readonly (number | null)[]): Position {
  const possible = islands.map((all, area) =>
    numbers[area] === null ? all : all.filter((island) => countCells(island) === numbers[area]),
  );
  return { known: across.map(() => null), possible, settled: possible.map(commonSize) };
}

/**
 * Looks at these areas one at a time, and at those beside them for as long as that leads
 * anywhere, and changes the position. If `only` is given, no others are looked at. Returns
 * false if an area has no island left.
 */
function follow(
  { cellsOf, besides, across }: Layout,
  { known, possible, settled }: Position,
  start: Iterable<number>,
  only?: readonly number[],
): boolean {
  const waiting = new Set(start);
  for (const area of waiting) {
    waiting.delete(area);
    if (only && !only.includes(area)) continue;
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
    if (left.length === 0) return false;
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
        fill(across, known, cell);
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
  return true;
}

/** Fills a cell, which keeps the cells across the border from it empty. */
function fill(across: Layout['across'], known: Known[], cell: number): void {
  known[cell] = true;
  for (const next of across[cell]!) known[next] = false;
}

const copy = ({ known, possible, settled }: Position): Position => ({
  known: [...known],
  possible: [...possible],
  settled: [...settled],
});

/** Whether some area beside this one has no island left once `change` is made to it. */
function leavesNoRoom(
  layout: Layout,
  position: Position,
  area: number,
  change: (imagined: Position) => void,
): boolean {
  const imagined = copy(position);
  change(imagined);
  // What it means for its own area is the same whichever other one it is compared with.
  if (!follow(layout, imagined, [area], [area])) return true;
  return layout.besides[area]!.some(
    (other) => !follow(layout, copy(imagined), [other], [area, other]),
  );
}

/** Settles cells that can only be filled, or only be empty. Null if there is a contradiction. */
function compareCells(layout: Layout, position: Position): number | null {
  const { areaOf, across, besides } = layout;
  const { known } = position;
  let found = 0;
  for (const [cell, area] of areaOf.entries()) {
    for (const isFilled of [true, false]) {
      if (known[cell] !== null) break;
      const set = (to: Position, value: boolean) => {
        if (value) fill(across, to.known, cell);
        else to.known[cell] = false;
      };
      if (!leavesNoRoom(layout, position, area, (imagined) => set(imagined, isFilled))) continue;
      found++;
      set(position, !isFilled);
      if (!follow(layout, position, [area, ...besides[area]!])) return null;
    }
  }
  return found;
}

/** Leaves out sizes that an area can't have. Null if there is a contradiction. */
function compareSizes(layout: Layout, position: Position): number | null {
  const { possible, settled } = position;
  let found = 0;
  for (const area of possible.keys()) {
    for (const size of listSizes(possible[area]!)) {
      if (settled[area] !== null) break;
      const isPossible = !leavesNoRoom(layout, position, area, (imagined) => {
        imagined.possible[area] = possible[area]!.filter((island) => countCells(island) === size);
      });
      if (isPossible) continue;
      found++;
      possible[area] = possible[area]!.filter((island) => countCells(island) !== size);
      if (!follow(layout, position, [area])) return null;
    }
  }
  return found;
}

/**
 * If two areas side by side can only have the same two sizes, they take both of them from every
 * area beside them both. Null if there is a contradiction.
 */
function shareSizes(layout: Layout, position: Position): number | null {
  const { besides } = layout;
  const { possible, settled } = position;
  let found = 0;
  for (const [area, others] of besides.entries()) {
    for (const other of others) {
      if (other < area || settled[area] !== null || settled[other] !== null) continue;
      const shared = listSizes([...possible[area]!, ...possible[other]!]);
      if (shared.size !== 2) continue;
      for (const third of others) {
        if (!besides[other]!.includes(third)) continue;
        const left = possible[third]!.filter((island) => !shared.has(countCells(island)));
        if (left.length === possible[third]!.length) continue;
        found++;
        possible[third] = left;
        if (!follow(layout, position, [third])) return null;
      }
    }
  }
  return found;
}

const listSizes = (islands: readonly Cells[]): Set<number> => new Set(islands.map(countCells));

/** The size of the islands if they all have the same one, and otherwise null. */
function commonSize(islands: readonly Cells[]): number | null {
  if (islands.length === 0) return null;
  const size = countCells(islands[0]!);
  return islands.every((island) => countCells(island) === size) ? size : null;
}
