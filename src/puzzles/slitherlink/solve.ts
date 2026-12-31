import { cellsOfEdge, countEdges, edgesAtPoint, edgesOfCell, pointsOfEdge } from '../edges';

/** What is known about an edge. */
export const open = -1;
export const none = 0;
export const line = 1;

/** Two neighbouring edges of a cell, and the grid point where they meet. */
interface Corner {
  edges: [number, number];
  /** The corner with the other two edges of the cell. */
  opposite: number;
  /** The other edges at the grid point. */
  others: number[];
  /** The corner that those form, if there are two. */
  across: number | null;
}

/** What stays the same for every board of one size. */
export interface Layout {
  size: number;
  edgeCount: number;
  cells: number[][];
  points: number[][];
  ends: [number, number][];
  corners: Corner[];
}

const layouts = new Map<number, Layout>();

export function findLayout(size: number): Layout {
  const layout = layouts.get(size) ?? createLayout(size);
  layouts.set(size, layout);
  return layout;
}

function createLayout(size: number): Layout {
  const edges = Array.from({ length: countEdges(size) }, (_, edge) => edge);
  const cells = Array.from({ length: size * size }, (_, cell) => edgesOfCell(size, cell));
  const points = Array.from({ length: (size + 1) ** 2 }, (_, point) => edgesAtPoint(size, point));
  const pairs = cells.flatMap((around) =>
    around.map((edge, side): [number, number] => [edge, around[(side + 1) % 4]!]),
  );
  const corners = pairs.map(([a, b], corner): Corner => {
    const point = pointsOfEdge(size, a).find((each) => pointsOfEdge(size, b).includes(each))!;
    const others = points[point]!.filter((edge) => edge !== a && edge !== b);
    const across = pairs.findIndex((pair) => pair.every((edge) => others.includes(edge)));
    return {
      edges: [a, b],
      opposite: corner - (corner % 4) + ((corner + 2) % 4),
      others,
      across: others.length === 2 && across >= 0 ? across : null,
    };
  });
  const ends = edges.map((edge) => pointsOfEdge(size, edge));
  return { size, edgeCount: edges.length, cells, points, ends, corners };
}

/**
 * Finds the loop as far as possible without guessing: `open`, `none` or `line` for every edge.
 * Everything it finds holds in every solution, so if nothing stays open there is only one.
 * Null if there is none. Without corners it only uses the simplest rules.
 */
export function solve(
  size: number,
  numbers: readonly (number | null)[],
  withCorners = true,
): Int8Array | null {
  const layout = findLayout(size);
  const edges = new Int8Array(layout.edgeCount).fill(open);
  /** For each corner, which numbers of lines its two edges can have: bit 0, 1 and 2. */
  const possible = new Uint8Array(layout.corners.length).fill(0b111);
  for (;;) {
    // The simplest rule that gives something new comes first.
    const result =
      count(layout, numbers, edges) ||
      keepOneLoop(layout, numbers, edges) ||
      (withCorners && compareCorners(layout, numbers, edges, possible));
    if (result === 'impossible') return null;
    if (!result) return edges;
  }
}

/** Whether a rule found something new, or that there is no solution. */
type Result = boolean | 'impossible';

/** Numbers have that many lines around them, and grid points have two or none. */
function count({ cells, points }: Layout, numbers: readonly (number | null)[], edges: Int8Array): Result {
  let isNew = false;
  const settle = (group: readonly number[], mark: number) => {
    for (const edge of group) if (edges[edge] === open) edges[edge] = mark;
    isNew = true;
  };
  for (const [cell, around] of cells.entries()) {
    const number = numbers[cell]!;
    if (number === null) continue;
    const [lines, left] = tally(around, edges);
    if (lines > number || lines + left < number) return 'impossible';
    if (left === 0) continue;
    if (lines === number) settle(around, none);
    else if (lines + left === number) settle(around, line);
  }
  for (const around of points) {
    const [lines, left] = tally(around, edges);
    if (lines > 2 || (lines === 1 && left === 0)) return 'impossible';
    if (left === 0) continue;
    if (lines === 2 || (lines === 0 && left === 1)) settle(around, none);
    else if (lines === 1 && left === 1) settle(around, line);
  }
  return isNew;
}

/** How many of some edges have a line, and how many are open. */
function tally(group: readonly number[], edges: Int8Array): [lines: number, left: number] {
  let [lines, left] = [0, 0];
  for (const edge of group) {
    if (edges[edge] === line) lines++;
    else if (edges[edge] === open) left++;
  }
  return [lines, left];
}

/** An edge that would close a loop is out, unless the puzzle is finished with it. */
function keepOneLoop(
  { cells, points, ends }: Layout,
  numbers: readonly (number | null)[],
  edges: Int8Array,
): Result {
  /** Leads from every grid point to one that stands for the whole line it is on. */
  const parents = points.map((_, point) => point);
  const find = (point: number): number => {
    while (parents[point] !== point) point = parents[point]!;
    return point;
  };
  let [lines, loops] = [0, 0];
  for (const [edge, [from, to]] of ends.entries()) {
    if (edges[edge] !== line) continue;
    const [a, b] = [find(from), find(to)];
    lines++;
    if (a === b) loops++;
    else parents[a] = b;
  }
  const drawn = points.filter((around) => around.some((edge) => edges[edge] === line)).length;
  const isOnePiece = drawn - lines + loops === 1;
  /** Whether everything is right, with one more line if it is given. */
  const fits = (closing = -1) =>
    isOnePiece &&
    cells.every((around, cell) => {
      const number = numbers[cell]!;
      const added = around.includes(closing) ? 1 : 0;
      return number === null || tally(around, edges)[0] + added === number;
    });

  if (loops > 0) {
    if (!fits()) return 'impossible';
    const isNew = edges.includes(open);
    edges.forEach((mark, edge) => {
      if (mark === open) edges[edge] = none;
    });
    return isNew;
  }
  let isNew = false;
  for (const [edge, [from, to]] of ends.entries()) {
    if (edges[edge] !== open || find(from) !== find(to) || fits(edge)) continue;
    edges[edge] = none;
    isNew = true;
  }
  return isNew;
}

/**
 * Works out how many lines the two edges at each corner of a cell can have together. That
 * depends on the number, on the other edges at the same grid point, and so on the next cell
 * diagonally. It covers a 3 in the corner of the board, and 2s in a diagonal row between 3s.
 */
function compareCorners(
  { corners }: Layout,
  numbers: readonly (number | null)[],
  edges: Int8Array,
  possible: Uint8Array,
): Result {
  let isNew = false;
  for (const [index, { edges: [a, b], opposite, others, across }] of corners.entries()) {
    const [lines, left] = tally([a, b], edges);
    const [otherLines, otherLeft] = tally(others, edges);
    const number = numbers[index >> 2]!;
    let sums = 0;
    for (let sum = lines; sum <= lines + left; sum++) {
      if (!((possible[index]! >> sum) & 1)) continue;
      if (number !== null) {
        const rest = number - sum;
        if (rest < 0 || rest > 2 || !((possible[opposite]! >> rest) & 1)) continue;
      }
      // Two lines at the grid point, or none.
      const canBe = (other: number) =>
        other >= otherLines &&
        other <= otherLines + otherLeft &&
        (across === null || ((possible[across]! >> other) & 1) === 1);
      if (canBe(2 - sum) || (sum === 0 && canBe(0))) sums |= 1 << sum;
    }
    if (sums === 0) return 'impossible';
    if (sums !== possible[index]) {
      possible[index] = sums;
      isNew = true;
    }
    if (left === 0) continue;
    if (sums === 1 << lines || sums === 1 << (lines + left)) {
      const mark = sums === 1 << lines ? none : line;
      if (edges[a] === open) edges[a] = mark;
      if (edges[b] === open) edges[b] = mark;
      isNew = true;
    }
  }
  return isNew;
}

/** The lines around some cells, where they meet the others or the outside of the board. */
export function linesAround(size: number, isInside: (cell: number) => boolean): number[] {
  const lines: number[] = [];
  for (let edge = 0; edge < countEdges(size); edge++) {
    const [a, b] = cellsOfEdge(size, edge).map((cell) => cell !== null && isInside(cell));
    if (a !== b) lines.push(edge);
  }
  return lines;
}
